export const texts = {
  appName: 'Calendar System',
  theme: { label: 'Tema', light: 'Claro', dark: 'Oscuro', system: 'Sistema' },
  loading: 'Cargando…',
  retry: 'Reintentar',
  nav: { account: 'Mi cuenta', logout: 'Cerrar sesión', main: 'Principal' },
  login: {
    title: 'Iniciar sesión',
    email: 'Correo',
    password: 'Contraseña',
    submit: 'Ingresar',
    submitting: 'Ingresando…',
    help: '¿No puede ingresar? Pida al administrador de su empresa que restablezca su contraseña.',
  },
  password: {
    title: 'Cambiar contraseña',
    requiredTitle: 'Cree su contraseña',
    requiredHint: 'Su contraseña actual es temporal. Elija una nueva para continuar.',
    current: 'Contraseña actual',
    next: 'Contraseña nueva',
    nextHint: 'Al menos 12 caracteres. Una frase fácil de recordar funciona bien.',
    repeat: 'Repita la contraseña nueva',
    mismatch: 'Las contraseñas nuevas no coinciden.',
    submit: 'Guardar contraseña',
    submitting: 'Guardando…',
    done: 'Contraseña actualizada. Se cerraron sus otras sesiones.',
  },
  account: {
    title: 'Mi cuenta',
    name: 'Nombre',
    email: 'Correo',
    role: 'Rol',
    company: 'Empresa',
    version: 'Versión',
  },
  roles: {
    admin: 'Administrador',
    supervisor: 'Supervisor',
    operator: 'Operador',
    requester: 'Solicitante',
    viewer: 'Pantalla',
  },
  status: {
    title: 'Estado del servicio',
    loading: 'Comprobando el servicio…',
    ready: 'El servicio está disponible.',
    error: 'El servicio no está disponible. Inténtelo de nuevo en unos minutos.',
    checking: 'Comprobando…',
  },
  notFound: { title: 'Página no encontrada', back: 'Volver al inicio' },
}

const errors: Record<string, string> = {
  INVALID_CREDENTIALS:
    'El correo o la contraseña no son correctos. Tras varios intentos fallidos, el acceso se bloquea 15 minutos.',
  CURRENT_PASSWORD_INVALID:
    'La contraseña actual no es correcta. Tras varios intentos fallidos, debe esperar 15 minutos.',
  CSRF_FAILED: 'No se pudo validar la solicitud. Recargue la página e inténtelo de nuevo.',
  NETWORK_ERROR: 'No hay conexión con el servidor. Revise su red e inténtelo de nuevo.',
}

/** El mensaje se elige por código; PASSWORD_REJECTED explica el motivo en su título. */
export function errorText(error: { code: string; title: string }): string {
  if (error.code === 'PASSWORD_REJECTED') return `Contraseña no aceptada: ${error.title}.`
  return errors[error.code] ?? 'Ocurrió un problema. Inténtelo de nuevo en unos minutos.'
}
