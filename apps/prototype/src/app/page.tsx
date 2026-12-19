import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { brandHome } from '../mock/brand';
import { creatorHome, professionalHub } from '../mock/creator';
import { clock } from '../mock/workspaces';
import { Home } from '../screens/home/home';
import { brandModel, creatorModel } from '../screens/home/model';
import { NotDesigned } from '../screens/not-designed';
import { Suspended } from '../screens/suspended';
import { SETTINGS } from './navigation';
import { usePlace } from './use-place';
import { parseSearch } from './view';

export function Page() {
    const { area, record, title, href, allowed, suspended, mayAdd } = usePlace();
    // The account and its security are outside the workspace, so Settings stays open.
    if (suspended && area !== SETTINGS) return <Suspended />;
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
    if (record === 'new' && !mayAdd) {
        return (
            <NotDesigned title={`You cannot add to ${area.label}`} holds={area.holds} back={back}>
                Your role or the state of this workspace does not allow it.
            </NotDesigned>
        );
    }
    return <NotDesigned key={`${area.id}/${record}`} title={title} holds={holds} back={back} />;
}

function HomePage() {
    const { experience, search, view, workspace, account, ended, roleWrites, href } = usePlace();
    const navigate = useNavigate();
    const { data, role, state } = view;
    const professional = experience === 'professional';
    const context = { now: clock, allowed: roleWrites, ended, owner: role === 'owner', professional, href };

    const brand = experience === 'brand' ? brandHome(data, role) : null;
    const creator = experience === 'brand' ? null : creatorHome(experience, data, role);
    const hub = professional ? professionalHub(data, role, state) : null;

    const readOnly = [
        ended && {
            title: 'Your subscription has ended.',
            text: 'You can read saved work, export your records and manage the security of your account. Contact your administrator to renew it.',
        },
        !roleWrites &&
            (experience === 'brand'
                ? {
                      title: 'You can read here.',
                      text: 'An owner or admin decides on claims, contracts and payout changes, and invites partners.',
                  }
                : {
                      title: 'You are a viewer here.',
                      text: 'You can open every record. Others in the workspace change them.',
                  }),
    ].filter((reason) => reason !== false);

    // "Try again" goes away with the error, so the focus moves to the heading of what came back.
    const retried = useRef(false);
    useEffect(() => {
        if (retried.current && state !== 'error') document.querySelector<HTMLElement>('#main h1')?.focus();
        retried.current = false;
    }, [state]);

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
            onRetry={() => {
                retried.current = true;
                void navigate({ to: '.', search: parseSearch({ ...search, state: 'normal' }), replace: true });
            }}
        />
    );
}
