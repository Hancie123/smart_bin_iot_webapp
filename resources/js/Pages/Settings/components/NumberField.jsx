import { FormField, controlClass } from '../../../Components/ui/Form';

/**
 * Numeric setting with its unit shown inside the field.
 */
export default function NumberField({ form, name, label, unit, hint, step = '1' }) {
    const error = form.errors[name];

    return (
        <FormField label={label} htmlFor={name} hint={hint} error={error}>
            <div className="relative">
                <input
                    id={name}
                    type="number"
                    inputMode="decimal"
                    step={step}
                    value={form.data[name]}
                    onChange={(e) => form.setData(name, e.target.value === '' ? '' : Number(e.target.value))}
                    className={`${controlClass(error)} pr-28 tabular-nums`}
                />
                <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted">{unit}</span>
            </div>
        </FormField>
    );
}
