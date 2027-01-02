import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import {
  api,
  type AssetKind,
  type Branding,
  type BrandingSettings,
  type Me,
} from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { accentFor } from '../../shared/theme/color'
import { applyBrand, watchSystemTheme } from '../../shared/theme/theme'
import { setCompanyTitle } from '../../shared/ui/title'

export const BRANDING_KEY = ['branding']
const SETTINGS_KEY = ['branding-settings']
const BASE_ICON = '/favicon.svg'

/** Marca pública; si no se puede obtener, la aplicación usa la apariencia base. */
export function useBranding(): Branding | undefined {
  return useQuery({
    queryKey: BRANDING_KEY,
    queryFn: () => api<Branding>('GET', '/branding'),
    staleTime: 5 * 60_000,
  }).data
}

/** Aplica colores, tema inicial, icono y título. Se usa una vez, en la raíz. */
export function useApplyBranding(): void {
  const branding = useBranding()

  useEffect(watchSystemTheme, [])
  useEffect(() => {
    if (!branding) return
    const color = branding.accent_color
    applyBrand({
      theme: branding.default_theme,
      ...(color && { light: accentFor('light', color), dark: accentFor('dark', color) }),
    })
    setCompanyTitle(branding.name ?? texts.appName)
    document.querySelector('link[rel="icon"]')?.setAttribute('href', branding.icon_url ?? BASE_ICON)
  }, [branding])
}

export function useBrandingSettings() {
  return useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: () => api<BrandingSettings>('GET', '/settings/branding'),
    // La edición parte de lo guardado; no se reemplaza mientras se escribe.
    refetchOnWindowFocus: false,
  })
}

export type BrandingForm = Pick<
  BrandingSettings,
  'accent_color' | 'default_theme' | 'login_message' | 'show_logo_on_display'
>
/** Un archivo nuevo, o null para quitar la imagen guardada. */
export type AssetChanges = Partial<Record<AssetKind, File | null>>

function useBrandingMutation<T>(run: (input: T) => Promise<unknown>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: run,
    // También tras un error: pueden haberse guardado algunas imágenes.
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: BRANDING_KEY }),
        client.invalidateQueries({ queryKey: SETTINGS_KEY }),
      ]),
  })
}

export function useSaveBranding(me: Me) {
  const csrf = me.csrf_token
  return useBrandingMutation(
    async ({ form, assets }: { form: BrandingForm; assets: AssetChanges }) => {
      for (const [kind, file] of Object.entries(assets)) {
        const path = `/settings/branding/assets/${kind}`
        await (file ? api('PUT', path, { body: file, csrf }) : api('DELETE', path, { csrf }))
      }
      await api('PATCH', '/settings/branding', { body: form, csrf })
    },
  )
}

export function useRestoreBranding(me: Me) {
  return useBrandingMutation<void>(() =>
    api('DELETE', '/settings/branding', { csrf: me.csrf_token }),
  )
}
