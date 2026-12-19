import type { Experience } from './view';

/** Why nothing can be changed, if so: one for each reason. */
export function readOnlyReasons({
    experience,
    ended,
    roleWrites,
}: {
    experience: Experience;
    ended: boolean;
    roleWrites: boolean;
}): { title: string; text: string; paused?: boolean }[] {
    return [
        ...(ended
            ? [
                  {
                      title: 'Your subscription has ended.',
                      text: 'You can read saved work, export your records and manage the security of your account. Contact your administrator to renew it.',
                      paused: true,
                  },
              ]
            : []),
        ...(roleWrites
            ? []
            : [
                  experience === 'brand'
                      ? {
                            title: 'You can read here.',
                            text: 'An owner or admin decides on claims, contracts and payout changes, and invites partners.',
                        }
                      : {
                            title: 'You are a viewer here.',
                            text: 'You can open every record. Others in the workspace change them.',
                        },
              ]),
    ];
}
