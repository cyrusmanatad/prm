import { Select, SelectItem } from '@weavdash/ui/select';
import type { Direction, LeadOrder, LeadSort } from '../lib/search';

const ORDERS: { sort: LeadSort; direction: Direction; label: string }[] = [
    { sort: 'activity', direction: 'desc', label: 'Latest activity' },
    { sort: 'activity', direction: 'asc', label: 'Longest without activity' },
    { sort: 'next_action', direction: 'asc', label: 'Next action, earliest first' },
    { sort: 'next_action', direction: 'desc', label: 'Next action, latest first' },
    { sort: 'added', direction: 'desc', label: 'Newest first' },
    { sort: 'added', direction: 'asc', label: 'Oldest first' },
    { sort: 'brand', direction: 'asc', label: 'Name, A to Z' },
    { sort: 'brand', direction: 'desc', label: 'Name, Z to A' },
];
const keyOf = ({ sort, direction }: LeadOrder) => `${sort}:${direction}`;

/** Every order in one field. A stacked list has no column titles, and not every order has a column. */
export function OrderSelect({ value, onChange }: { value: LeadOrder; onChange: (order: LeadOrder) => void }) {
    return (
        <Select
            aria-label="Order"
            value={keyOf(value)}
            onValueChange={(key) => {
                const order = ORDERS.find((entry) => keyOf(entry) === key);
                if (order) onChange(order);
            }}
        >
            {ORDERS.map((order) => (
                <SelectItem key={keyOf(order)} value={keyOf(order)}>
                    {order.label}
                </SelectItem>
            ))}
        </Select>
    );
}
