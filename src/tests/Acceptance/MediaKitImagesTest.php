<?php

namespace Tests\Acceptance;

use App\Models\User;
use App\Services\MediaKitImages;
use App\Services\Workspaces;
use App\Tenancy\TenantContext;
use Illuminate\Database\QueryException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/** Media kit portfolio images (D48 part 2), against real PostgreSQL RLS, ClamAV and the runtime role. */
class MediaKitImagesTest extends AcceptanceCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['uploads.enabled' => true, 'staging.enabled' => false, 'uploads.staging_unscanned' => false]);
    }

    /** A JPEG with an EXIF block (orientation 6 and a marker standing in for GPS data) and bytes appended after it. */
    private function photo(int $width = 300, int $height = 200): string
    {
        $image = imagecreatetruecolor($width, $height);
        imagefill($image, 0, 0, imagecolorallocate($image, 200, 60, 90));
        ob_start();
        imagejpeg($image, null, 90);
        $jpeg = (string) ob_get_clean();
        $tiff = 'MM'.pack('n', 42).pack('N', 8).pack('n', 1).pack('nnNnn', 0x0112, 3, 1, 6, 0).pack('N', 0).'SECRET-GPS-48.8584N';
        $app1 = "\xFF\xE1".pack('n', strlen($tiff) + 8)."Exif\0\0".$tiff;

        return "\xFF\xD8".$app1.substr($jpeg, 2).'<script>alert("appended")</script>';
    }

    private function kit(): array
    {
        $u = User::factory()->create();
        $org = app(Workspaces::class)->create($u->id, 'Portfolio studio');
        $this->actingAs($u)->withSession(['active_org_id' => $org]);
        $this->putJson('/media-kit', ['title' => 'Maya Santos', 'published' => true, 'consent' => true, 'template' => 'classic',
            'sections' => ['portfolio' => ['visible' => true]], 'version' => 0])->assertOk();

        return [$u, $org, $this->control->table('media_kits')->where('org_id', $org)->value('id')];
    }

    public function test_uploads_are_reencoded_oriented_scanned_and_served_only_for_a_published_kit(): void
    {
        [, $org, $kit] = $this->kit();
        $id = $this->post('/media-kit/images', ['file' => UploadedFile::fake()->createWithContent('shoot.jpg', $this->photo()), 'alt' => 'Coffee flat lay', 'caption' => 'Harbor Coffee, 2026'],
            ['Accept' => 'application/json'])->assertCreated()->json('id');
        $row = $this->control->table('media_kit_images')->where('id', $id)->first();
        $this->assertSame('clean', $row->scan_state);
        // Orientation 6 is applied to the pixels, so the stored image is portrait.
        $this->assertSame([200, 300], [(int) $row->width, (int) $row->height]);
        $stored = Storage::disk('onboarding')->get($row->object_key);
        $this->assertStringNotContainsString('SECRET-GPS', $stored);
        $this->assertStringNotContainsString('appended', $stored);
        $this->assertStringNotContainsString('Exif', $stored);
        $this->assertSame($row->checksum, hash('sha256', $stored));
        $this->assertStringStartsWith('media-kit/'.$org.'/', $row->object_key);

        $this->getJson('/public-presence')->assertJsonPath('images.0.alt', 'Coffee flat lay')->assertJsonPath('images.0.available', true)
            ->assertJsonPath('images.0.url', '/media-kit/images/'.$id);
        $this->get('/media-kit/images/'.$id)->assertOk()->assertHeader('Content-Type', 'image/jpeg');

        $page = $this->get('/kits/'.$kit)->assertOk()->assertSee('src="/kits/'.$kit.'/images/'.$id.'"', false)->assertSee('alt="Coffee flat lay"', false)->assertSee('Harbor Coffee, 2026');
        $this->assertStringContainsString('mk-portfolio', $page->getContent());
        $public = $this->get('/kits/'.$kit.'/images/'.$id)->assertOk()->assertHeader('Content-Type', 'image/jpeg')
            ->assertHeader('X-Content-Type-Options', 'nosniff')->assertHeader('ETag', '"'.$row->checksum.'"');
        $this->assertStringContainsString("default-src 'none'", $public->headers->get('Content-Security-Policy'));
        $this->assertSame($stored, $public->getContent());

        // Hidden section: the page leaves the gallery out. Unpublished kit: images answer like missing ones.
        $this->putJson('/media-kit', ['title' => 'Maya Santos', 'published' => true, 'consent' => true, 'sections' => ['portfolio' => ['visible' => false]], 'version' => 1])->assertOk();
        $this->assertStringNotContainsString('mk-portfolio', $this->get('/kits/'.$kit)->getContent());
        $this->putJson('/media-kit', ['title' => 'Maya Santos', 'published' => false, 'version' => 2])->assertOk();
        $this->get('/kits/'.$kit.'/images/'.$id)->assertNotFound();
        $this->get('/kits/'.$kit.'/images/'.Str::uuid())->assertNotFound();
    }

    public function test_unsupported_oversized_and_excess_uploads_are_rejected(): void
    {
        $this->kit();
        $this->post('/media-kit/images', ['file' => UploadedFile::fake()->createWithContent('notes.txt', 'not an image'), 'alt' => 'x'], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors(['file']);
        $this->post('/media-kit/images', ['file' => UploadedFile::fake()->createWithContent('shoot.jpg', $this->photo()), 'alt' => ''], ['Accept' => 'application/json'])
            ->assertJsonValidationErrors(['alt']);
        $wide = imagecreatetruecolor(6001, 2);
        ob_start();
        imagepng($wide);
        $this->post('/media-kit/images', ['file' => UploadedFile::fake()->createWithContent('wide.png', (string) ob_get_clean()), 'alt' => 'Too wide'], ['Accept' => 'application/json'])
            ->assertJsonValidationErrors(['file']);
        $this->post('/media-kit/images', ['file' => UploadedFile::fake()->createWithContent('fake.jpg', "\xFF\xD8\xFF\xE0broken"), 'alt' => 'Broken'], ['Accept' => 'application/json'])
            ->assertJsonValidationErrors(['file']);
        for ($i = 0; $i < MediaKitImages::MAX_IMAGES; $i++) {
            $this->post('/media-kit/images', ['file' => UploadedFile::fake()->createWithContent('p.jpg', $this->photo(40, 40)), 'alt' => 'Shot '.$i], ['Accept' => 'application/json'])->assertCreated();
        }
        $this->post('/media-kit/images', ['file' => UploadedFile::fake()->createWithContent('p.jpg', $this->photo(40, 40)), 'alt' => 'One too many'], ['Accept' => 'application/json'])
            ->assertJsonValidationErrors(['file'])->assertJsonPath('errors.file.0', 'Up to 12 images. Remove one before adding another.');
    }

    public function test_staging_shows_reencoded_unscanned_images_only_while_both_staging_flags_are_on(): void
    {
        [, , $kit] = $this->kit();
        config(['staging.enabled' => true, 'uploads.staging_unscanned' => true]);
        $id = $this->post('/media-kit/images', ['file' => UploadedFile::fake()->createWithContent('shoot.png', $this->png()), 'alt' => 'Studio shot'], ['Accept' => 'application/json'])->assertCreated()->json('id');
        $this->assertSame('unscanned', $this->control->table('media_kit_images')->where('id', $id)->value('scan_state'));
        $this->get('/kits/'.$kit.'/images/'.$id)->assertOk()->assertHeader('Content-Type', 'image/png');
        config(['uploads.staging_unscanned' => false]);
        $this->get('/kits/'.$kit.'/images/'.$id)->assertNotFound();
        $this->assertStringNotContainsString('/images/'.$id, $this->get('/kits/'.$kit)->getContent());
    }

    public function test_reorder_edit_remove_versions_and_database_guards(): void
    {
        [, $org] = $this->kit();
        $ids = [];
        foreach (['First', 'Second', 'Third'] as $alt) {
            $ids[] = $this->post('/media-kit/images', ['file' => UploadedFile::fake()->createWithContent('p.jpg', $this->photo(40, 40)), 'alt' => $alt], ['Accept' => 'application/json'])->json('id');
        }
        $this->patchJson('/media-kit/images/'.$ids[2], ['alt' => 'Third, now first', 'caption' => 'Cover', 'position' => 0, 'version' => 1])->assertOk();
        $this->assertSame([$ids[2], $ids[0], $ids[1]], $this->control->table('media_kit_images')->where('org_id', $org)->orderBy('position')->pluck('id')->all());
        $this->patchJson('/media-kit/images/'.$ids[2], ['alt' => 'Stale', 'version' => 1])->assertStatus(409);
        $key = $this->control->table('media_kit_images')->where('id', $ids[0])->value('object_key');
        $this->deleteJson('/media-kit/images/'.$ids[0], ['version' => 1])->assertOk();
        $this->assertFalse(Storage::disk('onboarding')->exists($key));
        $this->assertSame([0, 1], $this->control->table('media_kit_images')->where('org_id', $org)->orderBy('position')->pluck('position')->map(fn ($p) => (int) $p)->all());

        // The runtime role cannot point an image at another file, overwrite a final scan result or read another workspace's images.
        $u = User::factory()->create();
        $foreign = app(Workspaces::class)->create($u->id, 'Foreign');
        $foreignKit = (string) Str::uuid();
        $this->control->table('media_kits')->insert(['id' => $foreignKit, 'org_id' => $foreign, 'title' => 'Foreign']);
        $this->control->table('media_kit_images')->insert(['id' => (string) Str::uuid(), 'org_id' => $foreign, 'kit_id' => $foreignKit, 'object_key' => 'media-kit/'.$foreign.'/x',
            'checksum' => str_repeat('a', 64), 'size' => 1, 'mime' => 'image/png', 'width' => 1, 'height' => 1, 'alt' => 'private', 'position' => 0]);
        $owner = $this->control->table('memberships')->where('org_id', $org)->value('user_id');
        app(TenantContext::class)->run((int) $owner, $org, function () use ($ids): void {
            $this->assertSame(0, DB::table('media_kit_images')->where('alt', 'private')->count());
            try {
                DB::transaction(fn () => DB::table('media_kit_images')->where('id', $ids[1])->update(['object_key' => 'media-kit/elsewhere']));
                $this->fail('object key changed');
            } catch (QueryException $e) {
                $this->assertStringContainsString('cannot be changed after upload', $e->getMessage());
            }
            try {
                DB::transaction(fn () => DB::table('media_kit_images')->where('id', $ids[1])->update(['scan_state' => 'rejected']));
                $this->fail('scan result overwritten');
            } catch (QueryException $e) {
                $this->assertStringContainsString('scan result is final', $e->getMessage());
            }
        });
        $this->assertFalse((bool) $this->control->selectOne("SELECT has_function_privilege('public','app_public_kit_image(uuid,uuid)','EXECUTE') AS allowed")->allowed);
        $this->assertTrue((bool) $this->control->selectOne("SELECT relrowsecurity AND relforcerowsecurity AS forced FROM pg_class WHERE relname='media_kit_images'")->forced);
    }

    private function png(): string
    {
        $image = imagecreatetruecolor(120, 80);
        imagesavealpha($image, true);
        imagefill($image, 0, 0, imagecolorallocatealpha($image, 20, 120, 90, 40));
        ob_start();
        imagepng($image);

        return (string) ob_get_clean();
    }
}
