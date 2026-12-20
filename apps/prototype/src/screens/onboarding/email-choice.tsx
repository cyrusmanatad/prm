import { Checkbox } from '@weavdash/ui/checkbox';
import { CheckboxField, Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { emailError } from '../shared/email';

export interface EmailValue {
    on: boolean;
    address: string;
}
export const NO_EMAIL: EmailValue = { on: false, address: '' };
export const checkEmail = ({ on, address }: EmailValue) => (on ? emailError(address) : undefined);
export const recipientOf = ({ on, address }: EmailValue) => (on ? address.trim() : '');

/** Whether WeavDash also sends an email, and to whom. The address is typed each time, as the product asks for it. */
export function EmailChoice({
    id,
    label,
    hint,
    value,
    error,
    onChange,
}: {
    /** Of the field for the address, to move the focus to it. */
    id: string;
    label: string;
    hint: string;
    value: EmailValue;
    error?: string;
    onChange: (value: EmailValue) => void;
}) {
    return (
        <div>
            <CheckboxField label={label} hint={hint}>
                <Checkbox checked={value.on} onCheckedChange={(on) => onChange({ ...value, on: on === true })} />
            </CheckboxField>
            {value.on && (
                <Field id={id} label="Send it to" required error={error} className="mt-2 pl-7">
                    <Input
                        type="email"
                        autoComplete="off"
                        value={value.address}
                        onChange={(event) => onChange({ ...value, address: event.target.value })}
                    />
                </Field>
            )}
        </div>
    );
}
