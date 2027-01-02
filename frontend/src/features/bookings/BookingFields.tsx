import type { CalendarField } from '../../shared/api/client'
import { Checkbox, Field, Select } from '../../shared/ui/controls'
import { texts } from '../../shared/i18n/es'
import type { FormValues } from './bookings'

/** Cliente o asunto y los campos propios del calendario. */
export function BookingFields({
  subjectLabel,
  fields,
  values,
  onChange,
}: {
  subjectLabel: string | null
  fields: CalendarField[]
  values: FormValues
  onChange: (values: FormValues) => void
}) {
  return (
    <>
      <Field
        id="subject"
        label={subjectLabel ?? texts.fields.subject}
        value={values.subject}
        maxLength={120}
        autoComplete="off"
        onChange={({ target }) => onChange({ ...values, subject: target.value })}
      />
      {fields
        .filter((field) => field.is_active)
        .map(({ key, label, type, required, options }) => {
          const value = values.extra[key]
          const set = (next: string | boolean) =>
            onChange({ ...values, extra: { ...values.extra, [key]: next } })
          if (type === 'boolean') {
            return (
              <Checkbox
                key={key}
                label={label}
                required={required}
                checked={value === true}
                onChange={({ target }) => set(target.checked)}
              />
            )
          }
          const common = {
            id: `extra-${key}`,
            label: required ? label : texts.bookings.optional(label),
            required,
            value: String(value ?? ''),
          }
          if (type === 'select') {
            return (
              <Select key={key} {...common} onChange={({ target }) => set(target.value)}>
                <option value="">{texts.bookings.pick}</option>
                {options
                  // Una opción retirada se mantiene en la reserva que ya la tenía.
                  ?.filter((option) => option.is_active || option.value === value)
                  .map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
              </Select>
            )
          }
          return (
            <Field
              key={key}
              {...common}
              type={type}
              step={type === 'number' ? 'any' : undefined}
              maxLength={type === 'text' ? 500 : undefined}
              autoComplete="off"
              onChange={({ target }) => set(target.value)}
            />
          )
        })}
    </>
  )
}
