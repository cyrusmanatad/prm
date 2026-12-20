import { useSearch } from '@tanstack/react-router';
import { NotDesigned } from '../screens/not-designed';
import { Suspended } from '../screens/suspended';
import { HomePage } from './home-page';
import { BrandLeadsPage, LeadsPage } from './leads-page';
import { SETTINGS } from './navigation';
import { MediaKitPage } from './media-kit-page';
import { MoneyPage } from './money-page';
import { OnboardingPage } from './onboarding-page';
import { SettingsPage } from './settings-page';
import { ProgrammePage } from './programme-page';
import { useDesk } from './use-desk';
import { usePlace } from './use-place';

/** What a Brand and a creator share. */
const SHARED_AREAS = ['partners', 'campaigns', 'rewards', 'setup-reviews', 'brands'];

export function Page() {
    const { experience, area, record, title, href, allowed, suspended, mayAdd } = usePlace();
    const { lead: about }: { lead?: string } = useSearch({ strict: false });
    const { records } = useDesk();
    // The account and its security are outside the workspace, so Settings stays open.
    if (suspended && area !== SETTINGS) return <Suspended />;
    if (area === SETTINGS) return <SettingsPage />;
    if (area.id === 'home' && !record) return <HomePage />;
    const lead = records.leads.find(({ id }) => id === about);
    const back = lead
        ? {
              text: `Back to ${lead.brand_name}`,
              href: href(`${experience === 'professional' ? 'clients' : 'leads'}/${lead.id}`),
          }
        : record
          ? { text: `Back to ${area.label}`, href: href(area.id) }
          : { text: 'Back to Home', href: href('home') };
    const holds = lead
        ? `${area.holds} It opens for ${lead.brand_name}.`
        : !record
          ? area.holds
          : record === 'new'
            ? `A short form. What you add appears in ${area.label}.`
            : `One record of ${area.label}, on its own page with its own address.`;
    if (!allowed) {
        return (
            <NotDesigned title={`Only the owner opens ${area.label}`} holds={area.holds} back={back}>
                Ask the owner of this workspace if you need something from it.
            </NotDesigned>
        );
    }
    if (record === 'new' && !mayAdd) {
        return (
            <NotDesigned title={`You cannot add to ${area.label}`} holds={area.holds} back={back}>
                Your role or the state of this workspace does not allow it.
            </NotDesigned>
        );
    }
    if (area.id === 'clients' || area.id === 'leads') {
        return experience === 'brand' ? <BrandLeadsPage /> : <LeadsPage />;
    }
    if (area.id === 'onboarding') return <OnboardingPage />;
    if (area.id === 'media-kit' || area.id === 'portfolio') return <MediaKitPage />;
    if (area.id === 'money') return <MoneyPage />;
    if (SHARED_AREAS.includes(area.id)) return <ProgrammePage key={record ?? area.id} />;
    return <NotDesigned key={`${area.id}/${record}`} title={title} holds={holds} back={back} />;
}
