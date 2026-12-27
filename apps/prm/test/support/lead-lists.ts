import { leadList, type Lead, type LeadList } from '../../src/features/leads/api/schemas.ts';
import { recorded, type Recorded } from './recorded';

/** A recorded answer with other values. The schema checks the result, so it stays something Laravel could say. */
export function changed(name: string, change: (body: LeadList) => Partial<LeadList>, workspace?: string): Recorded {
    const answer = recorded(name, workspace);
    const body = leadList.parse(answer.body);
    return { ...answer, body: leadList.parse({ ...body, ...change(body) }) };
}

const [sample] = leadList.parse(recorded('get-pipeline/success').body).entries;
export const leadId = (number: number) => `00000000-0000-4000-9000-${String(number).padStart(12, '0')}`;
export const lead = (number: number, changes: Partial<Lead> = {}): Lead => ({
    ...sample!,
    id: leadId(number),
    brand_name: `Lead ${number}`,
    ...changes,
});
