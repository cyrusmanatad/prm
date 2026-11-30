<?php

namespace App\Http\Controllers;

use App\Services\MediaKitImages;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Media kit portfolio images (D48 part 2): owner management and the public stream for published kits. */
class MediaKitImageController extends Controller
{
    public function store(Request $request, MediaKitImages $images): mixed
    {
        $d = $request->validate(['file' => ['required', 'file', 'max:'.MediaKitImages::MAX_UPLOAD_KILOBYTES, 'mimetypes:image/jpeg,image/png'],
            'alt' => ['required', 'string', 'max:160'], 'caption' => ['nullable', 'string', 'max:200']]);
        $id = $images->upload((int) $request->user()->id, $request->session()->get('active_org_id'), $request->file('file'), trim($d['alt']), trim($d['caption'] ?? ''));

        return $request->expectsJson() && ! $request->header('X-Inertia') ? response()->json(['id' => $id], 201) : $this->completed($request, ['message' => 'Image added'], '/partner/media-kit');
    }

    public function update(Request $request, MediaKitImages $images, string $record): mixed
    {
        $d = $request->validate(['alt' => ['required', 'string', 'max:160'], 'caption' => ['nullable', 'string', 'max:200'],
            'position' => ['nullable', 'integer', 'min:0', 'max:'.(MediaKitImages::MAX_IMAGES - 1)], 'version' => ['required', 'integer', 'min:1', 'max:2147483646']]);
        $images->update((int) $request->user()->id, $request->session()->get('active_org_id'), $record, (int) $d['version'], trim($d['alt']), trim($d['caption'] ?? ''),
            isset($d['position']) ? (int) $d['position'] : null);

        return $this->completed($request, ['message' => 'Image saved'], '/partner/media-kit');
    }

    public function destroy(Request $request, MediaKitImages $images, string $record): mixed
    {
        $d = $request->validate(['version' => ['required', 'integer', 'min:1', 'max:2147483646']]);
        $images->remove((int) $request->user()->id, $request->session()->get('active_org_id'), $record, (int) $d['version']);

        return $this->completed($request, ['message' => 'Image removed'], '/partner/media-kit');
    }

    public function show(Request $request, MediaKitImages $images, string $record): mixed
    {
        return $this->image($images->owner($request->session()->get('active_org_id'), $record), 'private, max-age=300');
    }

    public function public(MediaKitImages $images, string $record, string $image): mixed
    {
        abort_if(DB::selectOne("SELECT app_public_link_suspended('kit',?) AS suspended", [$record])->suspended, 404);

        return $this->image($images->public($record, $image), 'public, max-age=300');
    }

    /** Images are served inline with their stored type only; nothing else is executable or sniffed. */
    private function image(array $file, string $cache): mixed
    {
        return response($file['bytes'], 200, ['Content-Type' => $file['mime'], 'Content-Length' => (string) strlen($file['bytes']),
            'Content-Disposition' => 'inline', 'X-Content-Type-Options' => 'nosniff', 'Content-Security-Policy' => "default-src 'none'; sandbox",
            'Cache-Control' => $cache, 'ETag' => '"'.$file['checksum'].'"', 'Cross-Origin-Resource-Policy' => 'same-origin']);
    }
}
