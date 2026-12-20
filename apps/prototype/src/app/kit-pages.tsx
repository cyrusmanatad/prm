import { useParams } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { LoadingRows, PageState } from '@weavdash/ui/page-state';
import { useEffect, type ReactNode } from 'react';
import { mediaKitOf } from '../mock/media-kit';
import { setPlanFull } from '../mock/store';
import { clock } from '../mock/workspaces';
import { EnquiryClosed, EnquiryForm, EnquiryFrame } from '../screens/media-kit/enquiry';
import { kitWords, linkState } from '../screens/media-kit/model';
import { KitView } from '../screens/media-kit/view';
import { PrototypeNote } from '../screens/shared/panel';
import { TextLink } from '../screens/shared/text-link';
import { wordsFor } from '../screens/shared/words';
import { AppLink } from './app-link';
import { MessageHost } from './message-host';
import { OutsideFrame, useOutside } from './outside';
import { useHeld } from './use-areas';
import { viewHref } from './view';

function usePublicKit() {
    const outside = useOutside();
    const { experience, store, view } = outside;
    const professional = experience === 'professional';
    const desk = mediaKitOf(store, professional, view.data);
    const presence = useHeld(desk, desk.get());
    return { ...outside, professional, desk, presence, words: kitWords(professional) };
}

/** What the visitor gets while the page loads or fails. `path` is the address to ask for again. */
function Waiting({ state, path }: { state: 'loading' | 'error'; path: string }) {
    const { search } = useOutside();
    return (
        <EnquiryFrame>
            {state === 'loading' ? (
                <>
                    <h1 className="sr-only">Loading</h1>
                    <LoadingRows label="Loading the page" />
                </>
            ) : (
                <PageState
                    kind="error"
                    heading="h1"
                    title="The page did not load"
                    className="px-0 py-4"
                    actions={
                        <Button asChild>
                            <AppLink href={viewHref(path, { ...search, state: undefined })}>Try again</AppLink>
                        </Button>
                    }
                >
                    There was no answer.
                </PageState>
            )}
        </EnquiryFrame>
    );
}

/** /kits/{id}: the media kit as everyone with the address sees it. */
export function PublicKitPage() {
    const { experience, view, href, desk, presence, words } = usePublicKit();
    const { kit, images } = presence;
    // Laravel answers for a suspended workspace as if the page did not exist.
    const open = kit?.published && view.state !== 'paused';
    useEffect(() => {
        if (open) desk.view();
    }, [open, desk]);
    let page: ReactNode;
    if (view.state === 'loading' || view.state === 'error')
        page = <Waiting state={view.state} path={`/kit/${experience}`} />;
    else if (!open)
        page = (
            <EnquiryFrame>
                <PageState kind="empty" heading="h1" title="This page is not public" className="px-0 py-4">
                    The address may be wrong, or the person it belongs to has taken it down.
                </PageState>
            </EnquiryFrame>
        );
    else
        page = (
            <main id="main" tabIndex={-1} className="grid min-h-dvh outline-none">
                <KitView
                    live
                    kit={kit}
                    images={images.filter(({ scan_state }) => scan_state === 'clean')}
                    words={words}
                    contactHref={kit.enquiries ? href(`/kit/${experience}/contact`) : undefined}
                />
            </main>
        );
    return (
        <OutsideFrame
            name={`Your public ${words.one}`}
            title={open ? kit.title : 'Not public'}
            keys={['state']}
            back={`/${experience}/${words.page}`}
        >
            {open && <MessageHost />}
            {page}
        </OutsideFrame>
    );
}

/** Where the lead went. Only the prototype can show both sides to one person. */
function OtherSide({ lead }: { lead: string }) {
    const { experience, href, professional } = usePublicKit();
    const { one, page } = wordsFor(professional);
    return (
        <div className="mt-12">
            <PrototypeNote title="Prototype: the other side">
                <p className="mt-1">The enquiry is a {one} in the workspace now.</p>
                <TextLink href={href(`/${experience}/${page}/${lead}`)}>Open the {one}</TextLink>
            </PrototypeNote>
        </div>
    );
}

/** /kits/{id}/contact and /lead: two ways for a stranger to send their details. */
export function EnquiryPage() {
    const { link: id }: { link?: string } = useParams({ strict: false });
    const { experience, view, href, desk, presence, words, professional } = usePublicKit();
    const { kit, links } = presence;
    const full = professional && view.plan === 'full';
    useEffect(() => setPlanFull(full), [full]);
    const link = links.find((row) => row.id === id);
    const open =
        view.state !== 'paused' && (id ? link && linkState(link, clock) === 'active' : kit?.published && kit.enquiries);
    return (
        <OutsideFrame
            name={id ? 'The form behind a lead link' : 'The contact form of your page'}
            title={open ? 'Write' : 'Closed'}
            keys={professional ? ['state', 'save', 'plan'] : ['state', 'save']}
            back={`/${experience}/${words.page}`}
        >
            {view.state === 'loading' || view.state === 'error' ? (
                <Waiting
                    state={view.state}
                    path={id ? `/lead-link/${experience}/${id}` : `/kit/${experience}/contact`}
                />
            ) : !open ? (
                <EnquiryClosed />
            ) : (
                <EnquiryForm
                    to={id ? undefined : kit!.title}
                    back={id ? undefined : { text: `Back to the ${words.one}`, href: href(`/kit/${experience}`) }}
                    onSend={(enquiry) => desk.enquire(enquiry, id)}
                    sent={(lead) => <OtherSide lead={lead} />}
                />
            )}
        </OutsideFrame>
    );
}
