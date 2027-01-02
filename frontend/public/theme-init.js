// Aplica el tema y la marca guardados antes de pintar, para evitar destellos.
// Archivo propio: compatible con la política de seguridad de contenido.
;(function () {
  var root = document.documentElement
  var choice = null
  var brand = {}
  try {
    choice = localStorage.getItem('cs-theme')
    brand = JSON.parse(localStorage.getItem('cs-brand')) || {}
  } catch {
    // Sin almacenamiento se usan el tema del sistema y los colores base.
  }
  choice = choice || brand.theme
  var dark =
    choice === 'dark' ||
    (choice !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  root.dataset.theme = dark ? 'dark' : 'light'
  if (brand.light) root.style.setProperty('--brand-light', brand.light)
  if (brand.dark) root.style.setProperty('--brand-dark', brand.dark)
})()
