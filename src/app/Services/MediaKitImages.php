<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Media kit portfolio images (D48 part 2). Every upload is decoded and re-encoded before it is stored, so only
 * fresh pixel data is kept: metadata such as location and camera details, and anything appended to the file, are
 * dropped. Files stay in private storage and are streamed through the application.
 */
class MediaKitImages
{
    public const MAX_IMAGES = 12;

    public const MAX_UPLOAD_KILOBYTES = 5120;

    /** Larger sources are rejected before decoding to bound memory. */
    public const MAX_SOURCE_EDGE = 6000;

    /** Stored images are at most this many pixels on their longest edge. */
    public const MAX_EDGE = 1600;

    public function __construct(private Pipeline $pipeline, private UploadScanner $scanner, private Audit $audit) {}

    /** The workspace's images in display order, for the editor. */
    public function list(string $org): array
    {
        return DB::table('media_kit_images')->where('org_id', $org)->orderBy('position')->orderBy('created_at')->orderBy('id')
            ->get(['id', 'alt', 'caption', 'width', 'height', 'scan_state', 'version'])
            ->map(fn ($row) => ['id' => $row->id, 'alt' => $row->alt, 'caption' => $row->caption, 'width' => (int) $row->width, 'height' => (int) $row->height,
                'scan_state' => $row->scan_state, 'available' => UploadSafety::permits($row->scan_state), 'version' => (int) $row->version,
                'url' => '/media-kit/images/'.$row->id])->all();
    }

    public function upload(int $actor, string $org, UploadedFile $file, string $alt, string $caption): string
    {
        abort_unless(config('uploads.enabled'), 403, 'Uploads are disabled.');
        abort_unless($this->pipeline->canWrite($actor, $org), 403);
        abort_unless(function_exists('imagecreatefromstring'), 503, 'Image processing is unavailable.');
        DB::table('organizations')->where('id', $org)->lockForUpdate()->first();
        $kit = DB::table('media_kits')->where('org_id', $org)->lockForUpdate()->first(['id']);
        if (! $kit) {
            throw ValidationException::withMessages(['file' => 'Save the media kit once before adding images.']);
        }
        $count = DB::table('media_kit_images')->where('org_id', $org)->count();
        if ($count >= self::MAX_IMAGES) {
            throw ValidationException::withMessages(['file' => 'Up to 12 images. Remove one before adding another.']);
        }
        $image = self::reencode((string) $file->get());
        $id = (string) Str::uuid();
        $key = 'media-kit/'.$org.'/'.$id;
        abort_unless(Storage::disk('onboarding')->put($key, $image['bytes']), 503);
        try {
            DB::table('media_kit_images')->insert(['id' => $id, 'org_id' => $org, 'kit_id' => $kit->id, 'object_key' => $key,
                'checksum' => hash('sha256', $image['bytes']), 'size' => strlen($image['bytes']), 'mime' => $image['mime'],
                'width' => $image['width'], 'height' => $image['height'], 'alt' => $alt, 'caption' => $caption, 'position' => $count,
                'scan_state' => UploadSafety::unscannedAllowed() ? 'unscanned' : 'pending']);
        } catch (Throwable $e) {
            Storage::disk('onboarding')->delete($key);
            throw $e;
        }
        if (! UploadSafety::unscannedAllowed()) {
            $this->scan($org, $id);
        }
        $this->audit->record($actor, $org, 'media_kit.image_added', $id);

        return $id;
    }

    /**
     * Decodes a JPEG or PNG and returns freshly encoded bytes no larger than MAX_EDGE on the longest side, with JPEG
     * orientation applied to the pixels.
     *
     * @return array{bytes: string, mime: string, width: int, height: int}
     */
    public static function reencode(string $source): array
    {
        $info = @getimagesizefromstring($source);
        $type = $info[2] ?? null;
        if (! in_array($type, [IMAGETYPE_JPEG, IMAGETYPE_PNG], true)) {
            throw ValidationException::withMessages(['file' => 'Use a JPEG or PNG image.']);
        }
        [$width, $height] = $info;
        if ($width < 1 || $height < 1 || $width > self::MAX_SOURCE_EDGE || $height > self::MAX_SOURCE_EDGE) {
            throw ValidationException::withMessages(['file' => 'Use an image no larger than 6000 × 6000 pixels.']);
        }
        $image = @imagecreatefromstring($source);
        if ($image === false) {
            throw ValidationException::withMessages(['file' => 'This image could not be read. Export it again as JPEG or PNG.']);
        }
        try {
            if ($type === IMAGETYPE_JPEG) {
                $image = self::orient($image, self::jpegOrientation($source));
            }
            $width = imagesx($image);
            $height = imagesy($image);
            $scale = min(1, self::MAX_EDGE / max($width, $height));
            $targetWidth = max(1, (int) round($width * $scale));
            $targetHeight = max(1, (int) round($height * $scale));
            $canvas = imagecreatetruecolor($targetWidth, $targetHeight);
            if ($type === IMAGETYPE_PNG) {
                imagealphablending($canvas, false);
                imagesavealpha($canvas, true);
                imagefill($canvas, 0, 0, imagecolorallocatealpha($canvas, 0, 0, 0, 127));
            }
            imagecopyresampled($canvas, $image, 0, 0, 0, 0, $targetWidth, $targetHeight, $width, $height);
            ob_start();
            $type === IMAGETYPE_PNG ? imagepng($canvas, null, 6) : imagejpeg($canvas, null, 82);
            $bytes = (string) ob_get_clean();
            imagedestroy($canvas);
        } finally {
            imagedestroy($image);
        }

        return ['bytes' => $bytes, 'mime' => $type === IMAGETYPE_PNG ? 'image/png' : 'image/jpeg', 'width' => $targetWidth, 'height' => $targetHeight];
    }

    /** The EXIF orientation (1–8) of a JPEG, read without the exif extension; 1 when absent or unreadable. */
    public static function jpegOrientation(string $bytes): int
    {
        $offset = 2;
        $length = strlen($bytes);
        while ($offset + 4 <= $length && $bytes[$offset] === "\xFF") {
            $marker = ord($bytes[$offset + 1]);
            $size = unpack('n', substr($bytes, $offset + 2, 2))[1];
            if ($marker === 0xE1 && substr($bytes, $offset + 4, 6) === "Exif\0\0") {
                $tiff = substr($bytes, $offset + 10, $size - 8);
                $little = substr($tiff, 0, 2) === 'II';
                $short = fn (int $at) => strlen($tiff) >= $at + 2 ? unpack($little ? 'v' : 'n', substr($tiff, $at, 2))[1] : 0;
                $long = fn (int $at) => strlen($tiff) >= $at + 4 ? unpack($little ? 'V' : 'N', substr($tiff, $at, 4))[1] : 0;
                $ifd = $long(4);
                $entries = $short($ifd);
                for ($i = 0; $i < min($entries, 64); $i++) {
                    $entry = $ifd + 2 + $i * 12;
                    if ($short($entry) === 0x0112) {
                        $value = $short($entry + 8);

                        return $value >= 1 && $value <= 8 ? $value : 1;
                    }
                }

                return 1;
            }
            if ($marker === 0xDA || $size < 2) {
                break;
            }
            $offset += 2 + $size;
        }

        return 1;
    }

    private static function orient(\GdImage $image, int $orientation): \GdImage
    {
        $flip = in_array($orientation, [2, 4, 5, 7], true);
        $angle = match ($orientation) {
            3, 4 => 180,
            5, 6 => 270,
            7, 8 => 90,
            default => 0,
        };
        if ($angle) {
            $rotated = imagerotate($image, $angle, 0);
            if ($rotated !== false) {
                imagedestroy($image);
                $image = $rotated;
            }
        }
        if ($flip) {
            imageflip($image, IMG_FLIP_HORIZONTAL);
        }

        return $image;
    }

    public function scan(string $org, string $id): string
    {
        $row = $this->row($org, $id);
        $bytes = Storage::disk('onboarding')->get($row->object_key);
        $state = hash_equals($row->checksum, hash('sha256', (string) $bytes)) ? $this->scanner->scan((string) $bytes) : 'rejected';
        DB::table('media_kit_images')->where('org_id', $org)->where('id', $id)->update(['scan_state' => $state]);

        return $state;
    }

    /** Alt text, caption and optionally a new position (0-based); other images shift to keep the order compact. */
    public function update(int $actor, string $org, string $id, int $version, string $alt, string $caption, ?int $position): void
    {
        abort_unless($this->pipeline->canWrite($actor, $org), 403);
        DB::table('organizations')->where('id', $org)->lockForUpdate()->first();
        $row = $this->row($org, $id);
        if ((int) $row->version !== $version) {
            throw ValidationException::withMessages(['version' => 'This image changed. Reload before saving again.'])->status(409);
        }
        DB::table('media_kit_images')->where('org_id', $org)->where('id', $id)->update(['alt' => $alt, 'caption' => $caption, 'version' => $version + 1]);
        if ($position !== null) {
            $ids = DB::table('media_kit_images')->where('org_id', $org)->where('id', '<>', $id)->orderBy('position')->orderBy('created_at')->orderBy('id')->pluck('id')->all();
            array_splice($ids, max(0, min($position, count($ids))), 0, [$id]);
            foreach ($ids as $index => $each) {
                DB::table('media_kit_images')->where('org_id', $org)->where('id', $each)->update(['position' => $index]);
            }
        }
        $this->audit->record($actor, $org, 'media_kit.image_updated', $id);
    }

    public function remove(int $actor, string $org, string $id, int $version): void
    {
        abort_unless($this->pipeline->canWrite($actor, $org), 403);
        DB::table('organizations')->where('id', $org)->lockForUpdate()->first();
        $row = $this->row($org, $id);
        if ((int) $row->version !== $version) {
            throw ValidationException::withMessages(['version' => 'This image changed. Reload before removing it.'])->status(409);
        }
        DB::table('media_kit_images')->where('org_id', $org)->where('id', $id)->delete();
        foreach (DB::table('media_kit_images')->where('org_id', $org)->orderBy('position')->orderBy('created_at')->orderBy('id')->pluck('id') as $index => $each) {
            DB::table('media_kit_images')->where('org_id', $org)->where('id', $each)->update(['position' => $index]);
        }
        $this->audit->record($actor, $org, 'media_kit.image_removed', $id);
        DB::afterCommit(fn () => Storage::disk('onboarding')->delete($row->object_key));
    }

    /** Bytes for a workspace member's preview. A pending image is scanned again first, as onboarding owners' files are. */
    public function owner(string $org, string $id): array
    {
        $row = $this->row($org, $id);
        if ($row->scan_state === 'pending') {
            $row->scan_state = $this->scan($org, $id);
        }

        return $this->bytes($row);
    }

    /** Bytes for a visitor of a published kit; anything else answers exactly like a missing image. */
    public function public(string $kit, string $image): array
    {
        $row = DB::selectOne('SELECT * FROM app_public_kit_image(?::uuid,?::uuid)', [$kit, $image]);
        abort_unless($row, 404);

        return $this->bytes($row, 404);
    }

    /** Images of a published kit that visitors may see, in order. */
    public function publicList(string $kit): array
    {
        return collect(DB::select('SELECT * FROM app_public_kit_images(?::uuid)', [$kit]))
            ->filter(fn ($row) => UploadSafety::permits($row->scan_state))
            ->map(fn ($row) => ['id' => $row->id, 'alt' => $row->alt, 'caption' => $row->caption, 'width' => (int) $row->width, 'height' => (int) $row->height])
            ->values()->all();
    }

    private function bytes(object $row, int $denied = 403): array
    {
        abort_unless(UploadSafety::permits($row->scan_state), $denied);
        $bytes = (string) Storage::disk('onboarding')->get($row->object_key);
        abort_unless(hash_equals(trim($row->checksum), hash('sha256', $bytes)), $denied);

        return ['bytes' => $bytes, 'mime' => $row->mime, 'checksum' => trim($row->checksum)];
    }

    private function row(string $org, string $id): object
    {
        $row = DB::table('media_kit_images')->where('org_id', $org)->where('id', $id)->first();
        abort_unless($row, 404);

        return $row;
    }
}
