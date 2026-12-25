<?php

namespace Tests\Feature;

use App\Tenancy\ActiveWorkspace;
use Illuminate\Http\Request;
use Tests\TestCase;

class ActiveWorkspaceTest extends TestCase
{
    public function test_it_reads_the_workspace_selected_in_the_session(): void
    {
        $id = '3f1d6c1e-6f0e-4a36-9d0a-0d5a6a0c1b11';
        $request = Request::create('/pipeline');
        $request->setLaravelSession($this->app['session.store']);

        $this->assertNull(ActiveWorkspace::id($request));
        $request->session()->put('active_org_id', $id);
        $this->assertSame($id, ActiveWorkspace::id($request));
    }

    /** Error pages can render before a session exists. */
    public function test_a_request_without_a_session_has_no_workspace(): void
    {
        $this->assertNull(ActiveWorkspace::id(Request::create('/pipeline')));
    }
}
