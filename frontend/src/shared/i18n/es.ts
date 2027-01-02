export const texts = {
  appName: 'Calendar System',
  theme: { label: 'Tema', light: 'Claro', dark: 'Oscuro', system: 'Sistema' },
  loading: 'Cargando…',
  retry: 'Reintentar',
  nav: {
    users: 'Usuarios',
    company: 'Empresa',
    account: 'Mi cuenta',
    logout: 'Cerrar sesión',
    main: 'Principal',
  },
  login: {
    title: 'Iniciar sesión',
    username: 'Usuario',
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
    username: 'Usuario',
    role: 'Rol',
    company: 'Empresa',
    version: 'Versión',
  },
  common: {
    save: 'Guardar',
    saving: 'Guardando…',
    cancel: 'Cancelar',
    saved: 'Cambios guardados.',
  },
  company: {
    title: 'Empresa',
    name: 'Nombre de la empresa',
    timezone: 'Zona horaria',
    timezoneHint: 'Se usa para los horarios de todos los recursos que no definan otra.',
  },
  users: {
    title: 'Usuarios',
    create: 'Nuevo usuario',
    createTitle: 'Nuevo usuario',
    createSubmit: 'Crear usuario',
    editTitle: 'Editar usuario',
    edit: 'Editar',
    name: 'Nombre completo',
    username: 'Nombre de usuario',
    usernameHint:
      'Con él ingresa la persona. De 3 a 40 letras sin tilde o números; puede usar punto, guion o guion bajo.',
    role: 'Rol',
    active: 'Cuenta activa',
    accessHint: 'Cambiar el rol o desactivar la cuenta cierra las sesiones de esta persona.',
    inactive: 'Inactivo',
    temporary: 'Contraseña temporal',
    you: 'Usted',
    reset: 'Restablecer contraseña',
    resetConfirm: 'Se cerrarán sus sesiones y necesitará una contraseña temporal. ¿Continuar?',
    resetSubmit: 'Sí, restablecer',
    passwordTitle: 'Contraseña temporal',
    passwordHint:
      'Entréguela en persona o por un medio seguro. Se muestra solo esta vez, y deberá cambiarse al ingresar.',
    copy: 'Copiar',
    copied: 'Copiada.',
    copyFailed: 'No se pudo copiar. Selecciónela y cópiela manualmente.',
    done: 'Listo',
    previous: 'Anterior',
    next: 'Siguiente',
    range: (from: number, to: number, total: number) => `${from}–${to} de ${total}`,
  },
  roleHints: {
    admin: 'Configura la empresa, los usuarios y los calendarios.',
    supervisor: 'Gestiona horarios y bloqueos, y resuelve excepciones.',
    operator: 'Agenda y atiende en el día a día.',
    requester: 'Agenda y ve solo sus propias reservas.',
    viewer: 'Muestra la agenda en una pantalla de sala.',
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
    'El usuario o la contraseña no son correctos. Tras varios intentos fallidos, el acceso se bloquea 15 minutos.',
  CURRENT_PASSWORD_INVALID:
    'La contraseña actual no es correcta. Tras varios intentos fallidos, debe esperar 15 minutos.',
  CSRF_FAILED: 'No se pudo validar la solicitud. Recargue la página e inténtelo de nuevo.',
  DUPLICATE_VALUE: 'Ese valor ya está en uso. Elija otro nombre de usuario.',
  LAST_ADMIN:
    'Debe quedar al menos un administrador activo. Nombre a otro antes de hacer este cambio.',
  VALIDATION_ERROR: 'Hay datos que no son válidos. Revíselos e inténtelo de nuevo.',
  FORBIDDEN: 'No tiene permiso para esta acción.',
  NOT_FOUND: 'Ya no existe. Recargue la página.',
  NETWORK_ERROR: 'No hay conexión con el servidor. Revise su red e inténtelo de nuevo.',
}

/** El mensaje se elige por código; PASSWORD_REJECTED explica el motivo en su título. */
export function errorText(error: { code: string; title: string }): string {
  if (error.code === 'PASSWORD_REJECTED') return `Contraseña no aceptada: ${error.title}.`
  return errors[error.code] ?? 'Ocurrió un problema. Inténtelo de nuevo en unos minutos.'
}
