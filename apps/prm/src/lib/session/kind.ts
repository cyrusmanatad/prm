import type { SignedIn } from './session';

type Listed = SignedIn['workspaces'][number];

/** What kind of workspace it is, in the words of the product. */
export const kindOf = ({ kind, experience }: Pick<Listed, 'kind' | 'experience'>) =>
    kind === 'brand' ? 'Brand' : experience === 'professional' ? 'Professional' : 'Partner';
