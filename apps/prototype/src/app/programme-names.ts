import type { HomeModel } from '../screens/home/model';
import { creatorNews } from '../screens/programme/news';
import { listRoster, rewardText, rosterOf, withParams } from '../screens/programme/model';
import type { Programme } from '../screens/programme/types';
import { OWN_BRAND } from '../mock/programme-data';
import { clock } from '../mock/workspaces';
import type { Experience } from './view';

const partnerName = ({ partnerships }: Programme, id: string) =>
    partnerships.find((row) => row.id === id)?.creator_name ?? 'A former partner';

/** The name of a record that a Brand and a creator share, for the title of its page. */
export function programmeName(programme: Programme, area: string, record: string): string | undefined {
    if (area === 'setup-reviews' && record === 'templates') return 'Contract templates';
    if (area === 'partners' || area === 'setup-reviews')
        return [...programme.partnerships, ...(area === 'partners' ? [] : programme.former)].find(
            ({ id }) => id === record,
        )?.creator_name;
    if (area === 'brands') return programme.brands.find(({ id }) => id === record)?.name;
    if (area === 'campaigns') return programme.campaigns.find(({ id }) => id === record)?.title;
    if (area !== 'rewards') return undefined;
    const claim = programme.claims.find(({ id }) => id === record);
    return claim
        ? `${rewardText(claim)} for ${partnerName(programme, claim.partnership_id)}`
        : programme.offers.find(({ id }) => id === record)?.title;
}

/** GET /brand?q= finds partners. A creator has few Brands, and they arrive with the page. */
export function findProgramme(
    programme: Programme,
    experience: Experience,
    workspace: string,
    href: (page: string) => string,
) {
    return experience === 'brand'
        ? [
              {
                  label: 'Partners',
                  search: (q: string) =>
                      listRoster(rosterOf(programme, OWN_BRAND, clock), { q, order: 'name' }).map((row) => ({
                          id: `partner-${row.id}`,
                          label: row.creator_name,
                          href: href(`partners/${row.id}`),
                      })),
              },
          ]
        : [
              {
                  label: 'Brands',
                  search: (q: string) =>
                      programme.partnerships
                          .filter((row) => row.workspace === workspace)
                          .flatMap(({ brand_id }) => programme.brands.filter(({ id }) => id === brand_id))
                          .filter(({ name }) => name.toLowerCase().includes(q.trim().toLowerCase()))
                          .map(({ id, name }) => ({ id: `brand-${id}`, label: name, href: href(`brands/${id}`) })),
              },
          ];
}

/** Home of a creator, with what its Brands did. Gap: no endpoint of Home has this yet. */
export const withBrandNews = (
    model: HomeModel,
    programme: Programme,
    workspace: string,
    href: (page: string) => string,
): HomeModel => ({
    ...model,
    notes: [
        ...creatorNews(programme, workspace, clock).map(({ text, link, brand, tab }) => ({
            text,
            link,
            href: withParams(href(`brands/${brand}`), { tab }),
        })),
        ...model.notes,
    ],
});
