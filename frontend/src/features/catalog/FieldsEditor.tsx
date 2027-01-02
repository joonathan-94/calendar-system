import { useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'

import type { Calendar, CalendarField, FieldInput, FieldType, Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import {
  Actions,
  Button,
  Checkbox,
  Field,
  QueryStatus,
  RequestError,
  Saved,
  Select,
  TextArea,
} from '../../shared/ui/controls'
import { Page } from '../../shared/ui/layout'
import { LeaveButton } from '../../shared/ui/LeaveButton'
import { useFields, useSaveFields } from './catalog'

const t = texts.fields
const TYPES = Object.keys(t.types) as FieldType[]
const MAX_ACTIVE = 10

/** Un campo en edición; las opciones se escriben una por línea. */
type Draft = Omit<FieldInput, 'options' | 'id'> & { uid: string; id?: string; options: string }

let nextDraft = 0

const toDraft = (field: CalendarField): Draft => ({
  uid: field.id,
  id: field.id,
  label: field.label,
  type: field.type,
  required: field.required,
  options: (field.options ?? [])
    .filter((option) => option.is_active)
    .map((option) => option.label)
    .join('\n'),
  show_in_summary: field.show_in_summary,
  visible_on_display: field.visible_on_display,
  is_active: field.is_active,
})

const toLines = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

const toInput = (field: Draft): FieldInput => ({
  ...(field.id && { id: field.id }),
  label: field.label,
  type: field.type,
  required: field.required,
  options: field.type === 'select' ? toLines(field.options) : [],
  show_in_summary: field.show_in_summary,
  visible_on_display: field.visible_on_display,
  is_active: field.is_active,
})

const emptyDraft = (): Draft => ({
  uid: `nuevo-${nextDraft++}`,
  label: '',
  type: 'text',
  required: false,
  options: '',
  show_in_summary: false,
  visible_on_display: false,
  is_active: true,
})

function FieldRow({
  field,
  onChange,
  onMove,
  onRemove,
}: {
  field: Draft
  onChange: (changes: Partial<Draft>) => void
  onMove: (offset: -1 | 1) => void
  onRemove: () => void
}) {
  const name = field.label || t.added
  const move = (offset: -1 | 1, label: string) => (
    <Button
      variant="secondary"
      aria-label={`${label}: ${name}`}
      onClick={({ currentTarget }) => {
        // Al cambiar de lugar, el navegador quita el foco del botón.
        flushSync(() => onMove(offset))
        currentTarget.focus()
      }}
    >
      {label}
    </Button>
  )
  return (
    <fieldset className="border-line border-t pt-4">
      <legend className="float-left mb-3 w-full font-semibold break-words">{name}</legend>
      <div className="clear-both space-y-3">
        <Field
          id={`label-${field.uid}`}
          label={t.label}
          value={field.label}
          maxLength={80}
          autoComplete="off"
          onChange={({ target }) => onChange({ label: target.value })}
        />
        <Select
          id={`type-${field.uid}`}
          label={t.type}
          hint={t.typeHint}
          value={field.type}
          disabled={field.id !== undefined}
          onChange={({ target }) => onChange({ type: target.value as FieldType })}
        >
          {TYPES.map((type) => (
            <option key={type} value={type}>
              {t.types[type]}
            </option>
          ))}
        </Select>
        {field.type === 'select' && (
          <TextArea
            id={`options-${field.uid}`}
            label={t.options}
            hint={t.optionsHint}
            rows={4}
            required
            value={field.options}
            onChange={({ target }) => onChange({ options: target.value })}
          />
        )}
        <div>
          <Checkbox
            label={field.type === 'boolean' ? t.requiredBoolean : t.required}
            checked={field.required}
            onChange={({ target }) => onChange({ required: target.checked })}
          />
          <Checkbox
            label={t.summary}
            checked={field.show_in_summary}
            onChange={({ target }) => onChange({ show_in_summary: target.checked })}
          />
          <Checkbox
            label={t.display}
            checked={field.visible_on_display}
            onChange={({ target }) => onChange({ visible_on_display: target.checked })}
          />
          {field.visible_on_display && <p className="text-muted text-sm">{t.displayHint}</p>}
        </div>
        <div className="flex flex-wrap gap-3">
          {move(-1, t.up)}
          {move(1, t.down)}
          <Button variant="secondary" aria-label={`${t.remove}: ${name}`} onClick={onRemove}>
            {t.remove}
          </Button>
        </div>
      </div>
    </fieldset>
  )
}

function FieldsForm({
  me,
  calendar,
  saved,
  onClose,
}: {
  me: Me
  calendar: Calendar
  saved: CalendarField[]
  onClose: () => void
}) {
  const save = useSaveFields(me, calendar.id)
  const [fields, setFields] = useState<Draft[]>(() => saved.map(toDraft))
  const active = fields.filter((field) => field.is_active)
  const removed = fields.filter((field) => !field.is_active)

  const [dirty, setDirty] = useState(false)

  function change(next: Draft[]) {
    setFields(next)
    setDirty(true)
    save.reset()
  }
  const update = (uid: string, changes: Partial<Draft>) =>
    change(fields.map((field) => (field.uid === uid ? { ...field, ...changes } : field)))

  function move(index: number, offset: -1 | 1) {
    const target = index + offset
    if (target < 0 || target >= active.length) return
    const next = [...active]
    next.splice(target, 0, ...next.splice(index, 1))
    change([...next, ...removed])
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    save.mutate([...active, ...removed].map(toInput), {
      // Los campos nuevos reciben su identificador; sin él se crearían otra vez.
      onSuccess: (result) => {
        setFields(result.map(toDraft))
        setDirty(false)
      },
    })
  }

  return (
    <form onSubmit={submit} className="max-w-xl space-y-6">
      {active.length === 0 && <p>{t.empty}</p>}
      {active.map((field, index) => (
        <FieldRow
          key={field.uid}
          field={field}
          onChange={(changes) => update(field.uid, changes)}
          onMove={(offset) => move(index, offset)}
          onRemove={() =>
            field.id
              ? update(field.uid, { is_active: false })
              : change(fields.filter((item) => item.uid !== field.uid))
          }
        />
      ))}
      <Button
        variant="secondary"
        icon="plus"
        disabled={active.length >= MAX_ACTIVE}
        onClick={() => change([...active, emptyDraft(), ...removed])}
      >
        {t.add}
      </Button>
      {removed.length > 0 && (
        <div className="border-line border-t pt-4">
          <h2 className="font-semibold">{t.removed}</h2>
          <p className="text-muted text-sm">{t.removedHint}</p>
          <ul>
            {removed.map((field) => (
              <li key={field.uid} className="mt-3 flex items-center justify-between gap-3">
                <span className="min-w-0 break-words">{field.label}</span>
                <Button
                  variant="secondary"
                  disabled={active.length >= MAX_ACTIVE}
                  aria-label={`${t.restore}: ${field.label}`}
                  onClick={() => update(field.uid, { is_active: true })}
                >
                  {t.restore}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <RequestError error={save.error} />
      <Saved message={save.isSuccess && texts.common.saved} />
      <Actions>
        <Button type="submit" aria-disabled={save.isPending}>
          {save.isPending ? texts.common.saving : t.save}
        </Button>
        <LeaveButton dirty={dirty} onLeave={onClose} />
      </Actions>
    </form>
  )
}

export function FieldsEditor({
  me,
  calendar,
  onClose,
}: {
  me: Me
  calendar: Calendar
  onClose: () => void
}) {
  const fields = useFields(calendar.id)
  return (
    <Page
      title={t.title(calendar.name)}
      intro={t.intro(calendar.subject_label ?? t.subject)}
      focusTitle
    >
      <div className="space-y-4">
        <QueryStatus query={fields} />
        {fields.data ? (
          <FieldsForm me={me} calendar={calendar} saved={fields.data} onClose={onClose} />
        ) : (
          <Button variant="secondary" onClick={onClose}>
            {texts.common.back}
          </Button>
        )}
      </div>
    </Page>
  )
}
