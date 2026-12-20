import { useNavigate, useSearch } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { LoadingRows, PageState } from '@weavdash/ui/page-state';
import type { ReactNode } from 'react';
import { OWN_BRAND } from '../mock/programme-data';
import { clock } from '../mock/workspaces';
import { BrandRecord, Brands } from '../screens/brands/brand';
import { ShareLead } from '../screens/brands/share';
import { CampaignRecord, Campaigns, NewCampaign } from '../screens/campaigns/campaigns';
import { BackToList } from '../screens/leads/record';
import { InvitePartner, Partners } from '../screens/partners/partners';
import { PartnerRecord } from '../screens/partners/partner';
import type { Desk } from '../screens/programme/desk';
import { partSearch, withParams, type PartSearch } from '../screens/programme/model';
import { PageHead } from '../screens/programme/parts';
import { ClaimRecord } from '../screens/rewards/claim';
import { OfferForm, OfferRecord } from '../screens/rewards/offer';
import { Rewards } from '../screens/rewards/rewards';
import { SetupReview, SetupReviews } from '../screens/setup/brand-setup';
import { ContractTemplates } from '../screens/setup/templates';
import { ReadOnlyNote } from '../screens/shared/read-only-note';
import { wordsFor } from '../screens/shared/words';
import { AppLink } from './app-link';
import { showMessage } from './messages';
import { readOnlyReasons } from './read-only';
import { afterDraw } from './save';
import { useDesk } from './use-desk';
import { usePlace } from './use-place';
import { parseSearch } from './view';

type Search = PartSearch & { q?: string; lead?: string };

/** The areas that a Brand and a creator share: the records of both sides come from one store. */
export function ProgrammePage() {
    const place = usePlace();
    const { experience, area, record, search, view, ended, roleWrites, listHref } = place;
    const { programme, programmeStore, records } = useDesk();
    const raw: Search = useSearch({ strict: false });
    const { tab = 'overview', show, order = 'last_active' } = partSearch({ ...raw });
    const navigate = useNavigate();
    const brand = experience === 'brand';
    const words = wordsFor(experience === 'professional');
    // Sharing, claiming and setup are for owners and admins, on both sides.
    const inCharge = roleWrites && (view.role === 'owner' || view.role === 'admin');
    const manages = inCharge && place.canWrite;
    const desk: Desk = {
        programme,
        act: manages ? programmeStore : null,
        stop: manages || (inCharge && ended) ? programmeStore : null,
        now: clock,
        href: (page, { lead, ...more } = {}) => withParams(place.href(page, lead ? { lead } : undefined), { ...more }),
        say: (title, text, stays) => showMessage({ kind: 'done', title, text }, { stays }),
        warn: (title, text) => showMessage({ kind: 'conflict', title, text }),
        go: (address, replace) => void navigate({ href: address, replace }),
    };
    const change = (next: Partial<Search>) =>
        void navigate({
            to: '.',
            search: {
                ...parseSearch({ ...search }),
                ...partSearch({ ...raw, ...next }),
                ...((next.q ?? raw.q) && { q: next.q ?? raw.q }),
            },
            replace: true,
            resetScroll: false,
        });
    const partnerships = programme.partnerships.filter((row) => row.workspace === place.workspace.id);
    const onEnded = (name: string) => {
        desk.say(`The partnership with ${name} has ended.`, undefined, true);
        desk.go(listHref, true);
    };

    function content(): ReactNode {
        switch (area.id) {
            case 'partners': {
                if (record === 'new') return <InvitePartner desk={desk} />;
                if (!record)
                    return <Partners desk={desk} brand={OWN_BRAND} q={raw.q ?? ''} order={order} onChange={change} />;
                const partner = programme.partnerships.find((row) => row.id === record && row.brand_id === OWN_BRAND);
                return (
                    partner && (
                        <PartnerRecord
                            partner={partner}
                            {...{ desk, tab }}
                            layout={view.record}
                            onEnded={() => onEnded(partner.creator_name)}
                        />
                    )
                );
            }
            case 'campaigns': {
                if (record === 'new') return <NewCampaign desk={desk} />;
                if (!record) return <Campaigns desk={desk} brand={OWN_BRAND} />;
                const campaign = programme.campaigns.find((row) => row.id === record);
                return campaign && <CampaignRecord campaign={campaign} desk={desk} />;
            }
            case 'rewards': {
                if (record === 'new')
                    return (
                        <>
                            <PageHead title="Offer a reward">
                                A draft first. Nobody sees it until you share it with your partners.
                            </PageHead>
                            <OfferForm offer={null} brand={OWN_BRAND} desk={desk} />
                        </>
                    );
                if (!record)
                    return (
                        <Rewards
                            desk={desk}
                            brand={OWN_BRAND}
                            show={show === 'done' ? 'done' : 'open'}
                            onShow={(next) => change({ show: next === 'open' ? '' : next })}
                        />
                    );
                const own = programme.offers.filter(({ brand_id }) => brand_id === OWN_BRAND);
                const claim = programme.claims.find((row) => row.id === record);
                const offer = own.find(({ id }) => id === (claim?.offer_id ?? record));
                if (!offer) return null;
                return claim ? <ClaimRecord {...{ claim, offer, desk }} /> : <OfferRecord {...{ offer, desk }} />;
            }
            case 'setup-reviews': {
                if (!record)
                    return (
                        <SetupReviews
                            desk={desk}
                            brand={OWN_BRAND}
                            show={
                                show === 'progress' || show === 'done' || show === 'all' || show === 'ended'
                                    ? show
                                    : 'review'
                            }
                            onShow={(next) => change({ show: next === 'review' ? '' : next })}
                        />
                    );
                if (record === 'templates') return <ContractTemplates desk={desk} brand={OWN_BRAND} />;
                const partner = [...programme.partnerships, ...programme.former].find(
                    (row) => row.id === record && row.brand_id === OWN_BRAND,
                );
                const setup = programme.setups.find((row) => row.partnership_id === record);
                return partner && setup && <SetupReview {...{ partner, setup, desk }} />;
            }
            default: {
                if (!record) {
                    const lead = records.leads.find(({ id }) => id === raw.lead);
                    return lead ? (
                        <ShareLead {...{ lead, partnerships, desk, words }} />
                    ) : (
                        <>
                            <PageHead title="Brands">
                                {partnerships.length > 0 &&
                                    `Each one sees only the ${words.many} you share with it. Notes and values stay private.`}
                            </PageHead>
                            <Brands {...{ partnerships, desk, words }} />
                        </>
                    );
                }
                const partnership = partnerships.find((row) => row.brand_id === record);
                return (
                    partnership && (
                        <BrandRecord
                            {...{ partnership, desk, words, tab, leads: records.leads }}
                            layout={view.record}
                            onEnded={() =>
                                onEnded(programme.brands.find(({ id }) => id === partnership.brand_id)?.name ?? '')
                            }
                        />
                    )
                );
            }
        }
    }

    const reasons = readOnlyReasons({ experience, ended, roleWrites });
    return (
        // The room below lets the last button of a form scroll clear of a message, which floats until it is dismissed.
        <div className="mx-auto max-w-6xl px-4 pt-6 pb-32 sm:px-6 md:pt-8 md:pb-24 lg:px-8">
            {reasons.map((reason) => (
                <ReadOnlyNote
                    key={reason.title}
                    {...reason}
                    text={
                        reason.paused && desk.stop
                            ? `${reason.text} You can still stop sharing ${words.many} and end a partnership here.`
                            : reason.text
                    }
                />
            ))}
            {!brand && !reasons.length && !manages && (
                <ReadOnlyNote
                    title="You can read here."
                    text={`An owner or admin shares ${words.many}${experience === 'partner' ? ', claims rewards and completes the setup' : ' with Brands'}.`}
                />
            )}
            {record && <BackToList href={listHref} label={area.label} />}
            {view.state === 'loading' ? (
                <div className="rounded-lg border border-border bg-surface">
                    <h1 className="sr-only">{place.title}</h1>
                    <LoadingRows label={`Loading ${area.label}`} rows={6} />
                </div>
            ) : view.state === 'error' ? (
                <div className="rounded-lg border border-border bg-surface">
                    <PageState
                        kind="error"
                        heading="h1"
                        title={record ? 'This page did not load' : `${area.label} did not load`}
                        actions={
                            <Button
                                onClick={() => {
                                    void navigate({
                                        to: '.',
                                        search: {
                                            ...parseSearch({ ...search, state: 'normal' }),
                                            ...partSearch({ ...raw }),
                                            ...(raw.lead && { lead: raw.lead }),
                                        },
                                        replace: true,
                                    });
                                    // The button goes away with the error.
                                    afterDraw(() => document.querySelector<HTMLElement>('#main h1')?.focus());
                                }}
                            >
                                Try again
                            </Button>
                        }
                    >
                        WeavDash did not answer. Your records are safe.
                    </PageState>
                </div>
            ) : (
                (content() ?? (
                    <div className="rounded-lg border border-border bg-surface">
                        <PageState
                            kind="empty"
                            heading="h1"
                            title="This page is not here"
                            actions={
                                <Button asChild variant="secondary">
                                    <AppLink back href={listHref}>
                                        Back to {area.label}
                                    </AppLink>
                                </Button>
                            }
                        >
                            It may have ended or been removed, or the address belongs to another workspace.
                        </PageState>
                    </div>
                ))
            )}
        </div>
    );
}
