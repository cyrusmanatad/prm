import { expect, test } from 'vitest';
import { createTeam } from '../src/mock/team';
import { inviteError, isLastOwner, losesRights } from '../src/screens/settings/model';

test('a workspace always has an owner', () => {
    for (const role of ['owner', 'admin', 'manager', 'member', 'viewer'] as const)
        expect(
            createTeam(role)
                .get()
                .members.filter((member) => member.role === 'owner'),
        ).toHaveLength(1);
    const team = createTeam('owner');
    expect(isLastOwner(team.get(), 'member-1')).toBe(true);
    team.change('member-2', 'owner');
    expect(isLastOwner(team.get(), 'member-1')).toBe(false);
});

test('only a change that takes rights away is one to ask about', () => {
    expect(losesRights('partner', 'manager', 'viewer')).toBe(true);
    expect(losesRights('partner', 'manager', 'member'), 'the same today').toBe(false);
    expect(losesRights('partner', 'viewer', 'admin')).toBe(false);
    expect(losesRights('brand', 'admin', 'manager')).toBe(true);
    expect(losesRights('brand', 'manager', 'viewer'), 'both only read').toBe(false);
});

test('nobody is invited twice', () => {
    const team = createTeam('owner');
    expect(inviteError(team.get(), 'Tobin@linde.example')).toContain('already');
    expect(inviteError(team.get(), 'print@linde.example')).toContain('open invitation');
    expect(inviteError(team.get(), 'noor@linde')).toContain('ending');
    team.invite('noor@linde.example', 'member');
    expect(team.get().invitations.map(({ email }) => email)).toContain('noor@linde.example');
});
