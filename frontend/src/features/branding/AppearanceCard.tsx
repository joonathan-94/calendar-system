import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'

import type { AssetKind, BrandingSettings, Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { accentFor } from '../../shared/theme/color'
import { THEME_CHOICES, type ThemeChoice } from '../../shared/theme/theme'
import {
  Button,
  ErrorMessage,
  RequestError,
  Section,
  Select,
  TextArea,
} from '../../shared/ui/controls'
import { BrandPreview } from './BrandPreview'
import {
  useBrandingSettings,
  useRestoreBranding,
  useSaveBranding,
  type AssetChanges,
} from './branding'

const t = texts.branding
const BASE_COLOR = '#1d4ed8'
const SUGGESTED = {
  blue: '#1d4ed8',
  teal: '#0f766e',
  green: '#15803d',
  amber: '#b45309',
  red: '#be123c',
  purple: '#7e22ce',
  gray: '#334155',
}
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const MAX_BYTES = 512 * 1024
const MESSAGE_MAX = 160

function readDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(new Error('unreadable file'))
    reader.readAsDataURL(file)
  })
}

function AssetField({
  kind,
  current,
  onChange,
}: {
  kind: AssetKind
  current: string | null
  onChange: (file: File | null, preview: string | null) => void
}) {
  const [error, setError] = useState<string | null>(null)

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const problem = !IMAGE_TYPES.includes(file.type)
      ? t.wrongType
      : file.size > MAX_BYTES
        ? t.tooLarge
        : null
    setError(problem)
    if (!problem) onChange(file, await readDataUrl(file))
  }

  return (
    <div>
      <p className="font-medium">{t.assets[kind]}</p>
      <p id={`${kind}-hint`} className="text-muted text-sm">
        {t.assetHints[kind]}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {current && (
          <img
            src={current}
            alt=""
            data-theme={kind === 'logo_dark' ? 'dark' : 'light'}
            className="bg-surface border-line h-11 max-w-32 rounded-md border object-contain p-1"
          />
        )}
        <label className="border-control bg-surface has-focus-visible:outline-accent inline-flex min-h-11 cursor-pointer items-center rounded-lg border px-4 font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2">
          <input
            type="file"
            accept={IMAGE_TYPES.join(',')}
            className="sr-only"
            aria-describedby={`${kind}-hint`}
            aria-label={`${t.choose}: ${t.assets[kind]}`}
            onChange={(event) => void pick(event)}
          />
          {t.choose}
        </label>
        {current && (
          <Button
            variant="secondary"
            aria-label={`${t.remove}: ${t.assets[kind]}`}
            onClick={() => onChange(null, null)}
          >
            {t.remove}
          </Button>
        )}
      </div>
      {error && (
        <div className="mt-2">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
    </div>
  )
}

function ColorField({
  color,
  onChange,
}: {
  color: string | null
  onChange: (color: string | null) => void
}) {
  const adjusted =
    color && (['light', 'dark'] as const).filter((x) => accentFor(x, color) !== color)
  return (
    <fieldset>
      <legend className="font-medium">{t.color}</legend>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {(Object.keys(SUGGESTED) as (keyof typeof SUGGESTED)[]).map((name) => {
          const option = SUGGESTED[name]
          return (
            <button
              key={option}
              type="button"
              aria-label={texts.colors[name]}
              title={texts.colors[name]}
              aria-pressed={(color ?? BASE_COLOR) === option}
              onClick={() => onChange(option === BASE_COLOR ? null : option)}
              style={{ backgroundColor: option }}
              className="border-surface outline-control aria-pressed:outline-text focus-visible:outline-accent size-11 rounded-full border-4 outline-1 focus-visible:outline-3 aria-pressed:outline-3"
            />
          )
        })}
        <label className="border-control flex min-h-11 items-center gap-2 rounded-lg border px-3">
          {t.custom}
          <input
            type="color"
            value={color ?? BASE_COLOR}
            onChange={(event) => onChange(event.target.value)}
            className="h-7 w-10 cursor-pointer"
          />
        </label>
      </div>
      <p role="status" className="text-muted mt-2 text-sm">
        {adjusted && adjusted.length > 0
          ? t.adjusted(adjusted.map((x) => texts.theme[x].toLowerCase()).join(' y '))
          : ''}
      </p>
    </fieldset>
  )
}

function AppearanceForm({
  me,
  saved,
  onRestored,
}: {
  me: Me
  saved: BrandingSettings
  onRestored: () => void
}) {
  const save = useSaveBranding(me)
  const restore = useRestoreBranding(me)
  const [confirming, setConfirming] = useState(false)
  const [color, setColor] = useState(saved.accent_color)
  const [theme, setTheme] = useState<ThemeChoice>(saved.default_theme)
  const [message, setMessage] = useState(saved.login_message ?? '')
  const [showOnDisplay, setShowOnDisplay] = useState(saved.show_logo_on_display)
  const [assets, setAssets] = useState<AssetChanges>({})
  const [images, setImages] = useState<Record<AssetKind, string | null>>({
    logo_light: saved.logo_light_url,
    logo_dark: saved.logo_dark_url,
    icon: saved.icon_url,
  })
  const busy = save.isPending || restore.isPending

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    save.mutate(
      {
        form: {
          accent_color: color,
          default_theme: theme,
          login_message: message.trim() || null,
          show_logo_on_display: showOnDisplay,
        },
        assets,
      },
      { onSuccess: () => setAssets({}) },
    )
  }

  const assetField = (kind: AssetKind) => (
    <AssetField
      kind={kind}
      current={images[kind]}
      onChange={(file, preview) => {
        // Leer un archivo toma tiempo: otra imagen pudo elegirse mientras tanto.
        setAssets((previous) => ({ ...previous, [kind]: file }))
        setImages((previous) => ({ ...previous, [kind]: preview }))
      }}
    />
  )

  return (
    <div className="space-y-6">
      <div>
        <h3 className="mb-2 font-medium">{t.previewTitle}</h3>
        <BrandPreview
          name={me.company.name}
          color={color}
          message={message}
          logoLight={images.logo_light}
          logoDark={images.logo_dark}
        />
      </div>
      <form onSubmit={submit} className="space-y-6">
        {assetField('logo_light')}
        {assetField('logo_dark')}
        {assetField('icon')}
        <ColorField color={color} onChange={setColor} />
        <div className="max-w-sm space-y-4">
          <Select
            id="default_theme"
            label={t.theme}
            hint={t.themeHint}
            value={theme}
            onChange={(event) => setTheme(event.target.value as ThemeChoice)}
          >
            {THEME_CHOICES.map((option) => (
              <option key={option} value={option}>
                {texts.theme[option]}
              </option>
            ))}
          </Select>
          <TextArea
            id="login_message"
            label={t.message}
            hint={t.messageHint(MESSAGE_MAX - message.length)}
            value={message}
            maxLength={MESSAGE_MAX}
            rows={3}
            onChange={(event) => setMessage(event.target.value)}
          />
        </div>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            checked={showOnDisplay}
            onChange={(event) => setShowOnDisplay(event.target.checked)}
            className="accent-accent size-5"
          />
          {t.showOnDisplay}
        </label>
        <RequestError error={save.error} />
        <p role="status" className="text-ok">
          {save.isSuccess ? texts.common.saved : ''}
        </p>
        <Button type="submit" aria-disabled={busy}>
          {save.isPending ? texts.common.saving : t.save}
        </Button>
      </form>
      <div className="border-line space-y-4 border-t pt-6">
        {confirming ? (
          <>
            <p role="alert">{t.restoreConfirm}</p>
            <div className="flex flex-wrap gap-3">
              <Button
                onClick={() => restore.mutate(undefined, { onSuccess: onRestored })}
                disabled={busy}
              >
                {t.restoreSubmit}
              </Button>
              <Button variant="secondary" onClick={() => setConfirming(false)}>
                {texts.common.cancel}
              </Button>
            </div>
          </>
        ) : (
          <Button variant="secondary" onClick={() => setConfirming(true)}>
            {t.restore}
          </Button>
        )}
        <RequestError error={restore.error} />
      </div>
    </div>
  )
}

export function AppearanceCard({ me }: { me: Me }) {
  const settings = useBrandingSettings()
  const [restored, setRestored] = useState(0)
  const notice = useRef<HTMLParagraphElement>(null)

  return (
    <Section title={t.title}>
      <p role="status" ref={notice} tabIndex={-1} className="text-ok outline-none">
        {restored > 0 ? t.restored : ''}
      </p>
      {settings.isPending && <p role="status">{texts.loading}</p>}
      {settings.isError && !settings.data && (
        <div className="space-y-4">
          <RequestError error={settings.error} />
          <Button variant="secondary" onClick={() => void settings.refetch()}>
            {texts.retry}
          </Button>
        </div>
      )}
      {settings.data && (
        // Al restaurar, el formulario vuelve a comenzar desde los valores base.
        <AppearanceForm
          key={restored}
          me={me}
          saved={settings.data}
          onRestored={() => {
            setRestored(restored + 1)
            notice.current?.focus()
          }}
        />
      )}
    </Section>
  )
}
