import { Button } from '@weavdash/ui/button';
import { useState } from 'react';
import { clock } from '../mock/workspaces';
import { KitEditor, KitHeader, Preview } from '../screens/media-kit/editor';
import { ScaledKit } from '../screens/media-kit/frame';
import { LeadLinks } from '../screens/media-kit/links';
import { contentOf, emptyKit, kitWords, linkState, listLinks } from '../screens/media-kit/model';
import { KitStart } from '../screens/media-kit/start';
import { DAILY_LIMIT, LINK_PAGE, type KitContent } from '../screens/media-kit/types';
import { PartNav } from '../screens/shared/part-nav';
import { wordsFor } from '../screens/shared/words';
import { useWide } from '../screens/leads/use-wide';
import { AppLink } from './app-link';
import { AreaFrame, AreaState } from './area-frame';
import { freshLinkOf, keepFreshLink } from './fresh-link';
import { showMessage } from './messages';
import { afterDraw } from './save';
import { useAreaList, useAreas } from './use-areas';
import { usePlace } from './use-place';
import { viewHref } from './view';

/** The public page of a creator and the links that bring leads in. */
export function MediaKitPage() {
    const { experience, search, view, workspace, record, canWrite, href } = usePlace();
    const { kit: desk, presence } = useAreas();
    const { filters, hrefWith, onChange, shown, onShow } = useAreaList(LINK_PAGE);
    const professional = experience === 'professional';
    const words = kitWords(professional);
    const key = `${workspace.id}/${view.data}`;
    const [start, setStart] = useState<{ key: string; kit: KitContent } | null>(null);
    const [made, setMade] = useState<string>();
    const [ref, wide] = useWide(58);
    const links = filters.part === 'links';
    const listing = listLinks(presence.links, filters.show, clock);
    const fresh = presence.links.find(({ id }) => id === made && freshLinkOf(id));
    const publicHref = viewHref(`/kit/${experience}`, search);
    const navigation = (
        <PartNav
            label={words.One}
            parts={[
                { text: 'The page', href: hrefWith({ part: undefined, show: undefined }), current: !links },
                {
                    text: 'Lead links',
                    href: hrefWith({ part: 'links', show: undefined }),
                    current: links,
                    count: presence.links.filter((link) => linkState(link, clock) === 'active').length,
                },
            ]}
        />
    );
    const paused = presence.today >= DAILY_LIMIT;
    const header = <KitHeader words={words} {...presence} paused={paused} publicHref={publicHref} />;

    return (
        <AreaFrame wide>
            <AreaState
                heading={words.One}
                many={words.one}
                missing={
                    record !== undefined && {
                        title: 'There is nothing here',
                        back: { text: `Back to ${words.One}`, href: href(words.page) },
                    }
                }
            >
                {links ? (
                    <>
                        {header}
                        {navigation}
                        <LeadLinks
                            listing={listing}
                            words={wordsFor(professional)}
                            now={clock}
                            shown={shown}
                            canWrite={canWrite}
                            fresh={
                                fresh && !fresh.revoked_at
                                    ? { link: freshLinkOf(fresh.id)!, until: fresh.expires_at }
                                    : undefined
                            }
                            formHref={(id) => viewHref(`/lead-link/${experience}/${id}`, search)}
                            onCreate={async (label) => {
                                const outcome = await desk!.createLink(label);
                                if (outcome.ok) {
                                    keepFreshLink(outcome.value, 'lead');
                                    setMade(outcome.value);
                                    onChange({ show: undefined });
                                    showMessage({ kind: 'done', title: 'Your lead link is ready. Copy it now.' });
                                }
                                return outcome;
                            }}
                            onRevoke={desk!.revokeLink}
                            onFilter={(show) => onChange({ show })}
                            onShow={onShow}
                        />
                    </>
                ) : !canWrite ? (
                    <div ref={ref}>
                        {header}
                        {navigation}
                        {presence.kit ? (
                            <Preview phone={false} wide={false} onPhone={() => undefined}>
                                <ScaledKit
                                    kit={contentOf(presence.kit)}
                                    images={presence.images}
                                    words={words}
                                    width={wide ? 1120 : 390}
                                />
                            </Preview>
                        ) : (
                            <p className="text-foreground-muted">Nothing is written yet.</p>
                        )}
                    </div>
                ) : presence.kit || start?.key === key ? (
                    <KitEditor
                        key={key}
                        draftKey={key}
                        presence={presence}
                        paused={paused}
                        words={words}
                        start={start?.kit ?? emptyKit()}
                        publicHref={publicHref}
                        navigation={navigation}
                        latest={() => desk!.get().kit}
                        onSave={desk!.save}
                        imageDesk={desk!}
                    />
                ) : (
                    <>
                        <KitStart
                            words={words}
                            professional={professional}
                            onStart={(kit) => {
                                setStart({ key, kit });
                                afterDraw(() => document.getElementById('kit-title')?.focus());
                            }}
                        />
                        <div className="mt-8 max-w-3xl border-t border-border pt-5">
                            <p className="max-w-prose text-foreground-soft">
                                No page yet, but somewhere to point people to? A lead link opens a short contact form.
                            </p>
                            <Button asChild variant="ghost" className="-ml-4">
                                <AppLink href={hrefWith({ part: 'links' })}>Go to lead links</AppLink>
                            </Button>
                        </div>
                    </>
                )}
            </AreaState>
        </AreaFrame>
    );
}
