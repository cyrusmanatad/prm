import { useNavigate } from '@tanstack/react-router';
import { brandHome } from '../mock/brand';
import { creatorHome, professionalHub } from '../mock/creator';
import { clock } from '../mock/workspaces';
import { Home } from '../screens/home/home';
import { brandModel, creatorModel } from '../screens/home/model';
import { NotDesigned } from '../screens/not-designed';
import { usePlace } from './use-place';
import { parseSearch } from './view';

export function Page() {
    const { area, record, title, href, allowed } = usePlace();
    if (area.id === 'home' && !record) return <HomePage />;
    const back = record
        ? { text: `Back to ${area.label}`, href: href(area.id) }
        : { text: 'Back to Home', href: href('home') };
    const holds = !record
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
    return <NotDesigned key={`${area.id}/${record}`} title={title} holds={holds} back={back} />;
}

function HomePage() {
    const { experience, search, view, workspace, account, canWrite, href } = usePlace();
    const navigate = useNavigate();
    const { data, role, state } = view;
    const professional = experience === 'professional';
    const context = { now: clock, canWrite, owner: role === 'owner', professional, href };

    const brand = experience === 'brand' ? brandHome(data, role) : null;
    const creator = experience === 'brand' ? null : creatorHome(experience, data, role);
    const hub = professional ? professionalHub(data, role, state) : null;

    const readOnly =
        state === 'paused'
            ? professional
                ? {
                      title: 'Your subscription has ended.',
                      text: 'You can read saved work, export your records and manage the security of your account. Contact your administrator to renew it.',
                  }
                : {
                      title: 'This workspace is read-only.',
                      text: 'You can open every record. Adding and changing is paused.',
                  }
            : experience !== 'brand' && role === 'viewer'
              ? {
                    title: 'You are a viewer here.',
                    text: 'You can open every record. Others in the workspace change them.',
                }
              : undefined;

    return (
        <Home
            // Finished items belong to one view of the data.
            key={[workspace.id, data, role, state].join()}
            direction={view.home}
            status={state === 'loading' || state === 'error' ? state : 'ready'}
            readOnly={readOnly}
            firstName={account.name.split(' ')[0] ?? ''}
            now={clock}
            build={(removed) =>
                brand
                    ? brandModel(brand, { ...context, removed })
                    : creatorModel(creator!, hub, { ...context, removed })
            }
            onRetry={() =>
                void navigate({ to: '.', search: parseSearch({ ...search, state: 'normal' }), replace: true })
            }
        />
    );
}
