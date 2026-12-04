/**
 * Every interface text of the web app, in Spanish (Mexico) (B5).
 *
 * Components read texts from here instead of writing them inline, so a missing
 * or misspelled key is a compile error and wording changes happen in one place.
 * No agency text lives here: names, slogans and the like come from the database.
 */
export const t = {
  platform: {
    name: 'Focal Drop',
  },
  home: {
    description: 'Sitios y galerías privadas para agencias de fotografía.',
  },
  admin: {
    nav: {
      label: 'Navegación del panel',
      home: 'Inicio',
      galleries: 'Galerías',
      clients: 'Clientes',
      openMenu: 'Abrir menú',
      closeMenu: 'Cerrar menú',
    },
    galleries: {
      title: 'Galerías',
      soonBody: 'Muy pronto podrás crear borradores, subir fotos y compartir galerías desde aquí.',
    },
    home: {
      title: 'Inicio',
      greeting: 'Hola,',
      agency: 'Agencia',
      role: 'Tu rol',
      roles: {
        owner: 'Titular',
        staff: 'Miembro del equipo',
      },
      next: {
        title: 'Lo que sigue',
        ready: 'Tu panel está listo',
        readyAs: {
          owner: (agency: string) => `Entraste como titular de ${agency}.`,
          staff: (agency: string) => `Entraste como parte del equipo de ${agency}.`,
        },
        soon: 'Clientes y galerías',
        soonBody:
          'Muy pronto vas a dar de alta a tus clientes, subir sus fotos y mandarles su galería desde aquí.',
        soonBadge: 'Muy pronto',
      },
      loading: 'Cargando tu inicio…',
      // No invitations in the MVP (P-C2): the owner is the only member.
      noAccess:
        'Tu cuenta no tiene acceso al panel de esta agencia. Revisa que hayas entrado con el correo correcto, o usa «Salir» para entrar con otra cuenta.',
      unavailable: 'No pudimos cargar tu inicio. Intenta de nuevo en unos segundos.',
      retry: 'Reintentar',
      retrying: 'Reintentando…',
    },
    clients: {
      title: 'Clientes',
      subtitle: 'Administra los clientes de tu agencia.',
      count: (count: number) => (count === 1 ? '1 cliente' : `${count} clientes`),
      actions: {
        new: 'Nuevo cliente',
        createTitle: 'Nuevo cliente',
        editTitle: 'Editar cliente',
        create: 'Guardar cliente',
        creating: 'Guardando…',
        save: 'Guardar cambios',
        saving: 'Guardando…',
        edit: 'Editar',
        cancel: 'Cancelar',
        delete: 'Eliminar',
        deleting: 'Eliminando…',
      },
      search: {
        label: 'Buscar cliente',
        placeholder: 'Nombre, correo o teléfono…',
      },
      fields: {
        fullName: 'Nombre completo',
        fullNamePlaceholder: 'Ej. María López',
        email: 'Correo electrónico',
        emailPlaceholder: 'cliente@correo.com',
        phone: 'Teléfono',
        phonePlaceholder: '+52 55 1234 5678',
        notes: 'Notas',
        notesPlaceholder: 'Detalles del evento o preferencias de contacto',
      },
      hints: {
        duplicateEmail: (names: string) =>
          `Ya existe un cliente registrado con este correo (${names}). Puedes continuar si se trata de otra persona que comparte correo.`,
      },
      validation: {
        fullNameRequired: 'Escribe el nombre completo del cliente.',
        fullNameTooLong: 'El nombre completo no debe pasar de 120 caracteres.',
        emailInvalid: 'Escribe un correo electrónico válido.',
        phoneTooLong: 'El teléfono no debe pasar de 40 caracteres.',
        notesTooLong: 'Las notas no deben pasar de 2000 caracteres.',
        noChanges: 'Haz al menos un cambio antes de guardar.',
      },
      table: {
        label: 'Lista de clientes',
        name: 'Nombre',
        email: 'Correo',
        phone: 'Teléfono',
        notes: 'Notas',
        actions: 'Acciones',
        emptyValue: '—',
      },
      empty: {
        title: 'Todavía no hay clientes registrados.',
        body: 'Agrega tu primer cliente para tener sus datos listos al crear una galería.',
        noMatches: 'Ningún cliente coincide con tu búsqueda.',
      },
      deleteDialog: {
        title: (name: string) => `¿Eliminar a ${name}?`,
        description:
          'Esta acción elimina los datos del cliente de forma permanente y no se puede deshacer.',
        confirm: 'Eliminar cliente',
        cancel: 'Cancelar',
      },
      status: {
        created: (name: string) => `Cliente «${name}» guardado.`,
        updated: (name: string) => `Cambios de «${name}» guardados.`,
        deleted: (name: string) => `Cliente «${name}» eliminado.`,
      },
      errors: {
        sessionEnded: 'Tu sesión terminó. Vuelve a entrar.',
        forbidden: 'Solo el titular de la agencia puede eliminar clientes.',
        notFound: 'Ese cliente ya no existe o fue eliminado.',
        hasGalleries: 'No puedes eliminar este cliente porque tiene galerías asociadas.',
        invalid: 'Revisa los datos del formulario e inténtalo de nuevo.',
        unavailable: 'No pudimos cargar los clientes. Intenta de nuevo en unos segundos.',
        unexpected: 'No se pudo completar la operación. Vuelve a intentarlo en un momento.',
      },
    },
    logoHome: 'Focal Drop, ir al inicio',
    skipToContent: 'Saltar al contenido',
    signOut: 'Salir',
  },
  auth: {
    fields: {
      email: 'Correo electrónico',
      password: 'Contraseña',
      newPassword: 'Contraseña nueva',
      confirmPassword: 'Confirma la contraseña nueva',
    },
    login: {
      title: 'Iniciar sesión',
      intro: 'Entra al panel de tu agencia.',
      introFor: (agency: string) => `Entra al panel de ${agency}.`,
      submit: 'Entrar',
      submitting: 'Entrando…',
      forgotLink: '¿Olvidaste tu contraseña?',
    },
    forgot: {
      title: 'Recuperar contraseña',
      intro: 'Escribe tu correo y te enviaremos un enlace para elegir una contraseña nueva.',
      submit: 'Enviar enlace',
      submitting: 'Enviando…',
      sent: 'Si el correo está registrado, te enviamos un enlace. Revisa tu bandeja de entrada.',
      backToLogin: 'Volver a iniciar sesión',
    },
    reset: {
      title: 'Elige una contraseña nueva',
      intro:
        'Usa al menos 8 caracteres. Una frase larga es más segura que una palabra con símbolos.',
      submit: 'Guardar contraseña',
      submitting: 'Guardando…',
    },
    errors: {
      invalidEmail: 'Escribe un correo electrónico válido.',
      missingPassword: 'Escribe tu contraseña.',
      invalidCredentials: 'El correo o la contraseña no son correctos.',
      emailNotConfirmed: 'Tu correo todavía no está confirmado.',
      tooManyRequests: 'Hiciste demasiados intentos. Espera unos minutos y vuelve a intentarlo.',
      passwordTooShort: 'La contraseña debe tener al menos 8 caracteres.',
      passwordTooLong: 'La contraseña es demasiado larga.',
      passwordMismatch: 'Las contraseñas no coinciden.',
      weakPassword: 'Esa contraseña es demasiado débil. Elige una más larga o menos común.',
      samePassword: 'La contraseña nueva debe ser distinta de la anterior.',
      linkInvalid: 'El enlace no es válido o ya venció. Pide uno nuevo.',
      sessionEnded: 'Tu sesión terminó. Vuelve a entrar.',
      unexpected: 'Algo salió mal. Vuelve a intentarlo en un momento.',
    },
  },
} as const;
