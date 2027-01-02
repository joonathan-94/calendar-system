// Aplica el tema y la marca guardados antes de pintar, para evitar destellos.
// Archivo propio: compatible con la política de seguridad de contenido.
;(function () {
  var root = document.documentElement
  var choice = null
  var brand = {}
  var reading = {}
  try {
    choice = localStorage.getItem('cs-theme')
    brand = JSON.parse(localStorage.getItem('cs-brand')) || {}
    reading = JSON.parse(localStorage.getItem('cs-reading')) || {}
  } catch {
    // Sin almacenamiento se usan el tema del sistema y los colores base.
  }
  choice = choice || brand.theme
  var dark =
    choice === 'dark' ||
    (choice !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  root.dataset.theme = dark ? 'dark' : 'light'
  // Un valor desconocido no coincide con ningún estilo: se ve como siempre.
  ;['size', 'tone', 'contrast'].forEach(function (name) {
    if (reading[name]) root.dataset[name] = reading[name]
  })
  if (brand.light) root.style.setProperty('--brand-light', brand.light)
  if (brand.dark) root.style.setProperty('--brand-dark', brand.dark)
})()
