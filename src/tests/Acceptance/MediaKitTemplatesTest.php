<?php

namespace Tests\Acceptance;

use App\Models\User;
use App\Services\Workspaces;
use App\Support\MediaKitTemplates;
use Illuminate\Support\Str;

/** Media kit templates and structured sections (D48), against real PostgreSQL RLS and the runtime role. */
class MediaKitTemplatesTest extends AcceptanceCase
{
    private function sections(array $overrides = []): array
    {
        return array_replace_recursive([
            'audience' => ['visible' => true, 'note' => 'Manila 40%', 'rows' => [['platform' => 'Instagram', 'followers' => 12400, 'avg_views' => 8100, 'engagement' => 4.25]]],
            'rates' => ['visible' => true, 'mode' => 'packages', 'currency' => 'PHP', 'packages' => [['name' => 'Reel package', 'price_minor' => '150000', 'details' => 'One Reel and three Stories']]],
            'partners' => ['visible' => false, 'items' => [['name' => 'HIDDEN BRAND', 'url' => null]]],
        ], $overrides);
    }

    public function test_template_and_sections_save_publish_and_show_only_visible_sections_in_template_order(): void
    {
        $u = User::factory()->create();
        $org = app(Workspaces::class)->create($u->id, 'Template studio');
        $this->actingAs($u)->withSession(['active_org_id' => $org]);

        $this->putJson('/media-kit', ['title' => 'Maya Santos', 'bio' => '<p>Lifestyle creator</p>', 'published' => true, 'consent' => true,
            'template' => 'spotlight', 'sections' => $this->sections(), 'version' => 0])->assertOk();
        $kit = $this->control->table('media_kits')->where('org_id', $org)->first();
        $this->assertSame('spotlight', $kit->template);
        $stored = json_decode($kit->sections, true);
        $this->assertSame(12400, $stored['audience']['rows'][0]['followers']);
        $this->assertSame('150000', $stored['rates']['packages'][0]['price_minor']);

        $editor = $this->getJson('/public-presence')->assertOk();
        $editor->assertJsonPath('kit.template', 'spotlight')->assertJsonPath('kit.sections.rates.packages.0.name', 'Reel package');

        $page = $this->get('/kits/'.$kit->id)->assertOk();
        $page->assertSee('class="mk mk-spotlight"', false)->assertSee('12.4K')->assertSee('8.1K average views · 4.25% engagement')
            ->assertSee('PHP 1,500.00')->assertSee('Manila 40%')->assertDontSee('HIDDEN BRAND');
        // Spotlight lists audience before rates.
        $html = $page->getContent();
        $this->assertLessThan(strpos($html, 'mk-rates-title'), strpos($html, 'mk-audience-title'));

        // Unpublishing hides the layout projection too.
        $this->putJson('/media-kit', ['title' => 'Maya Santos', 'published' => false, 'template' => 'spotlight', 'sections' => $this->sections(), 'version' => 1])->assertOk();
        $this->get('/kits/'.$kit->id)->assertNotFound();
        $this->assertNull($this->control->selectOne('SELECT * FROM app_public_kit_layout(?::uuid)', [$kit->id]));
    }

    public function test_placeholders_block_publishing_but_not_drafts_and_hidden_sections_are_ignored(): void
    {
        $u = User::factory()->create();
        $org = app(Workspaces::class)->create($u->id, 'Starter studio');
        $this->actingAs($u)->withSession(['active_org_id' => $org]);
        $starter = MediaKitTemplates::definitions()['templates']['classic']['starter']['partner'];

        $this->putJson('/media-kit', ['title' => $starter['title'], 'bio' => $starter['bio'], 'published' => false, 'template' => 'classic', 'sections' => $starter['sections'], 'version' => 0])->assertOk();
        $this->putJson('/media-kit', ['title' => $starter['title'], 'bio' => $starter['bio'], 'published' => true, 'consent' => true, 'template' => 'classic', 'sections' => $starter['sections'], 'version' => 1])
            ->assertUnprocessable()->assertJsonValidationErrors(['placeholders'])
            ->assertJsonPath('errors.placeholders.0', 'Replace the starter text before publishing: Public title, Public introduction, Audience, Rates, Brand partners.');

        // Removing only the brackets still leaves starter text; short phrases such as "your name" stay allowed.
        $unbracketed = $this->sections(['audience' => ['note' => 'Where your audience lives, for example Manila 40%, Cebu 15%'],
            'rates' => ['packages' => [['name' => 'Reel package', 'price_minor' => '150000', 'details' => 'What is included and the turnaround time']]]]);
        $this->putJson('/media-kit', ['title' => 'Maya Santos', 'bio' => '<p>One sentence about what brands get when  they work with you</p>', 'published' => true, 'consent' => true, 'template' => 'classic', 'sections' => $unbracketed, 'version' => 1])
            ->assertUnprocessable()->assertJsonPath('errors.placeholders.0', 'Replace the starter text before publishing: Public introduction, Audience, Rates.');
        $this->assertTrue(MediaKitTemplates::hasStarterText('ONE SENTENCE ABOUT YOUR APPROACH OR RESULTS.'));
        $this->assertFalse(MediaKitTemplates::hasStarterText('Tell me your name and your service needs.'));

        $hidden = $this->sections(['partners' => ['visible' => false, 'items' => [['name' => '[A brand you have worked with]', 'url' => null]]]]);
        $this->putJson('/media-kit', ['title' => 'Maya Santos', 'bio' => '<p>Real text</p>', 'published' => true, 'consent' => true, 'template' => 'classic', 'sections' => $hidden, 'version' => 1])->assertOk();
    }

    public function test_validation_limits_and_unknown_templates_are_rejected(): void
    {
        $u = User::factory()->create();
        $org = app(Workspaces::class)->create($u->id, 'Limits studio');
        $this->actingAs($u)->withSession(['active_org_id' => $org]);
        $base = ['title' => 'Limits', 'published' => false, 'version' => 0];
        $this->putJson('/media-kit', [...$base, 'template' => 'neon'])->assertJsonValidationErrors(['template']);
        $this->putJson('/media-kit', [...$base, 'sections' => ['secrets' => []]])->assertJsonValidationErrors(['sections']);
        $rows = array_fill(0, 9, ['platform' => 'Instagram']);
        $this->putJson('/media-kit', [...$base, 'sections' => ['audience' => ['visible' => true, 'rows' => $rows]]])->assertJsonValidationErrors(['sections.audience.rows']);
        $this->putJson('/media-kit', [...$base, 'sections' => ['audience' => ['visible' => true, 'rows' => [['platform' => 'X', 'engagement' => 140]]]]])->assertJsonValidationErrors(['sections.audience.rows.0.engagement']);
        $this->putJson('/media-kit', [...$base, 'sections' => ['rates' => ['visible' => true, 'mode' => 'packages', 'currency' => 'php', 'packages' => [['name' => 'A', 'price_minor' => '12.50']]]]])
            ->assertJsonValidationErrors(['sections.rates.currency', 'sections.rates.packages.0.price_minor']);
        $this->putJson('/media-kit', [...$base, 'sections' => ['partners' => ['visible' => true, 'items' => [['name' => 'A', 'url' => 'javascript:alert(1)']]]]])->assertJsonValidationErrors(['sections.partners.items.0.url']);
        $this->assertSame(0, $this->control->table('media_kits')->where('org_id', $org)->count());

        // The database bounds the template key and the document type even for direct writes.
        $this->expectExceptionMessage('media_kits_template_check');
        $this->control->table('media_kits')->insert(['id' => (string) Str::uuid(), 'org_id' => $org, 'title' => 'x', 'template' => 'neon']);
    }

    public function test_layout_function_is_restricted_and_existing_kits_default_to_classic(): void
    {
        $this->assertFalse((bool) $this->control->selectOne("SELECT has_function_privilege('public','app_public_kit_layout(uuid)','EXECUTE') AS allowed")->allowed);
        $this->assertTrue((bool) $this->control->selectOne("SELECT has_function_privilege('weavdash_app','app_public_kit_layout(uuid)','EXECUTE') AS allowed")->allowed);
        $this->assertSame("'classic'::character varying", $this->control->selectOne("SELECT column_default FROM information_schema.columns WHERE table_name='media_kits' AND column_name='template'")->column_default);
        $this->assertSame("'{}'::jsonb", $this->control->selectOne("SELECT column_default FROM information_schema.columns WHERE table_name='media_kits' AND column_name='sections'")->column_default);
    }
}
