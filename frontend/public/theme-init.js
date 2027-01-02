// Aplica el tema antes de pintar para evitar destellos. Archivo propio: compatible con la CSP.
;(function () {
  var choice = null
  try {
    choice = localStorage.getItem('cs-theme')
  } catch {
    // Sin almacenamiento se usa el tema del sistema.
  }
  var dark =
    choice === 'dark' ||
    (choice !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
})()
