/**
 * Laravel answers every page of a suspended workspace with 403 and this message (App\Http\Middleware\
 * WorkspaceContext). It gives no reason, so neither does this page.
 */
export function Suspended() {
    return (
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 md:py-9 lg:px-8">
            <div className="flex max-w-xl flex-col gap-3">
                <h1 tabIndex={-1} className="outline-none">
                    This workspace is suspended
                </h1>
                <p className="text-foreground-soft">
                    Its records are kept, but nobody can open them now. Contact support. Your other workspaces are in
                    the menu with the name of this one.
                </p>
            </div>
        </div>
    );
}
