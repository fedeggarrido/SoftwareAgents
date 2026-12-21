import { glossary } from './glossary.js';

/** Spanish UI copy. Functions own interpolation; protocol values are never translated in place. */
export const es = {
  inbox: {
    title: 'Te necesita',
    hint: 'Todo lo que espera tu respuesta, lo más urgente primero',
    empty: 'Nada espera tu respuesta.',
    covers:
      'Aquí aparecen decisiones, aprobaciones de agentes, tareas que esperan tu revisión, bloqueos y reuniones que te necesitan. Los planes de funcionalidades se revisan en Funcionalidades.',
    kinds: {
      blocker: 'Bloqueo',
      urgentDecision: 'Decisión urgente',
      decision: 'Decisión',
      approval: 'Aprobación',
      failedTask: 'Tarea fallida',
      review: 'Revisión',
      task: 'Tarea',
      meeting: 'Reunión',
    },
    actions: {
      decision: 'Responder',
      task: 'Ver tarea',
      agent: 'Ver agente',
      meeting: 'Ver reunión',
      executors: 'Ver ejecutores',
    },
    blocks: (tasks: string) => `Bloquea: ${tasks}`,
    allDecisions: 'Ver todas las decisiones',
    urgentCount: (count: number) =>
      `${count} ${count === 1 ? 'decisión urgente' : 'decisiones urgentes'}`,
    approvalTitle: (name: string) => `${name} pide permiso para continuar`,
    approvalDetail: 'Respóndelo en la terminal de su sesión.',
    count: (count: number) =>
      `${count} ${count === 1 ? 'asunto espera' : 'asuntos esperan'} tu respuesta`,
  },
  workingNow: {
    title: 'Quién trabaja ahora',
    empty:
      'Nadie del equipo está trabajando ahora. Cuando alguien empiece, verás aquí su rol y su tarea.',
    noTask: 'Sin tarea asignada',
    priorities: { urgent: 'Prioridad urgente', high: 'Prioridad alta' },
    ownerSession: 'Conversación abierta por ti, fuera del equipo de agentes',
    ownSession: (provider: string) => `Tu sesión · ${provider}`,
    recent: 'Actividad reciente',
    lastChange: (when: string) => `Último cambio ${when}`,
    stalled: (when: string) => `Parada: sin cambios desde ${when}`,
    seeAgent: (name: string) => `Ver a ${name}`,
    free: (count: number) => `Equipo libre · ${count}`,
    design: (feature: string) => `Diseño de ${feature}`,
    requirements: (feature: string) => `Requisitos de ${feature}`,
    lastTask: (title: string, when: string) => `Última tarea: ${title}, ${when}`,
    neverWorked: 'Todavía no ha trabajado en este proyecto',
    purposes: {
      'market-analyst': 'Busca oportunidades de negocio y propone cómo probarlas',
      'requirements-analyst': 'Convierte tu idea en requisitos claros',
      architect: 'Decide cómo se construye y reparte el trabajo en tareas',
      'product-designer': 'Diseña las pantallas y cómo se usan',
      developer: 'Escribe el código de cada tarea',
      'qa-author': 'Escribe las pruebas antes de construir',
      reviewer: 'Revisa el código y pide correcciones',
      qa: 'Comprueba que el resultado cumple lo pedido',
    },
  },
  opportunity: {
    label: 'Propuesta de Mercado',
    made: (key: string, made: string, until: string) =>
      `${key} · hecha el ${made} · válida hasta el ${until}`,
    newer: 'Mercado hizo después otra propuesta que también espera tu respuesta.',
    openNewer: 'Ver la más reciente',
    summary: {
      title: 'La idea en un minuto',
      example: 'Un ejemplo',
      money: 'Cómo se gana dinero',
      catch: 'Lo que puede salir mal',
      decision: 'Qué tienes que decidir',
      missing:
        'Mercado escribió esta propuesta antes de tener que resumirla con palabras sencillas. Si no la entiendes, márcalo en tu respuesta.',
    },
    details: 'Más detalle',
    questions: (count: number) =>
      count === 1 ? 'Mercado te hace 1 pregunta' : `Mercado te hace ${count} preguntas`,
    answer: {
      go: 'Responder',
      title: 'Tu respuesta',
      tooLong: (extra: number) => `Tu respuesta es demasiado larga: quita ${extra} caracteres.`,
      reasonsLabel: 'Motivos frecuentes',
      reasons: [
        'No la entiendo',
        'Gana poco dinero',
        'Da demasiado trabajo',
        'No me interesa el tema',
        'Es demasiado arriesgada',
      ],
      text: 'Tu opinión',
      placeholder: 'Qué te gusta, qué no te convence o qué cambiarías',
      privacy:
        'No pongas datos privados: Mercado los leerá en su próxima búsqueda y pueden aparecer en la propuesta que publique en GitHub.',
      readOnly:
        'Solo lectura. Para responder necesitas una oficina abierta por ti con acceso de operador.',
      choice: {
        interested: 'Me interesa',
        revise: 'Pedir cambios',
        discard: 'Rechazar',
      },
      consequence: {
        interested:
          'Queda guardado que te interesa. La prueba no empieza sola: no se gasta dinero ni se publica nada sin otra decisión tuya.',
        revise:
          'Mercado tendrá en cuenta tu texto la próxima vez que lo lances. No se lanza solo: cada búsqueda consume parte de tu cuota de Claude.',
        discard:
          'La idea queda rechazada y deja de esperarte. Si vuelves a lanzar a Mercado, sabrá que no la quieres y leerá tu opinión.',
      },
      reviseNeedsText:
        'Para pedir cambios, marca un motivo o escribe tu opinión. Para las otras dos respuestas es opcional.',
      confirm: (choice: string) => `Confirmar: ${choice}`,
      back: 'Volver',
      saving: 'Guardando…',
      saved: 'Respuesta guardada.',
    },
    recommendation: 'Por qué lo recomienda',
    uncertainty: {
      low: 'Mercado tiene pocas dudas sobre esta recomendación.',
      medium: 'Mercado tiene algunas dudas sobre esta recomendación.',
      high: 'Mercado tiene muchas dudas sobre esta recomendación.',
    },
    alternatives: 'Otras opciones',
    candidates: 'Ideas comparadas',
    noCandidates: 'Esta propuesta estudió una sola idea, sin compararla con otras.',
    baseRate: 'Cómo les va a negocios parecidos',
    offer: 'La idea elegida',
    customer: 'A quién se vendería',
    pain: 'Qué problema resuelve',
    price: 'Precio pensado',
    notIncluded: 'Qué no incluye',
    experiment: 'La prueba que propone',
    days: (count: number) => `${count} ${count === 1 ? 'día' : 'días'}`,
    duration: 'Duración',
    cost: 'Coste previsto',
    maxSpend: 'Gasto máximo',
    noMaxSpend: 'Mercado no fijó un tope',
    success: 'Sale bien si',
    kill: 'Se para si',
    killCriteria: 'Cuándo abandonar la idea',
    sources: 'Fuentes',
    sourcesRead: (read: number, total: number) =>
      read === 0
        ? `Mercado no abrió ninguna de las ${total} fuentes. Toma sus cifras con cautela.`
        : `Mercado abrió ${read} de ${total} fuentes.`,
    supports: 'A favor',
    against: 'En contra',
    noFigure: 'Sin cifra',
    figureClass: {
      observed: 'dato observado',
      estimated: 'estimación',
      assumed: 'suposición sin comprobar',
      unknown: 'sin dato',
    },
  },
  agentList: {
    title: 'Agentes de la oficina',
    empty: 'No hay agentes en la oficina.',
    needsYou: (names: string) => `${names} necesita tu aprobación.`,
    row: (name: string, activity: string) => `${name} · ${activity}`,
    heading: 'Oficina de SoftwareAgents',
  },
  agentCard: {
    needsPermission: 'Necesita tu aprobación. Respóndela en la terminal de su sesión.',
    needsDecision: 'Su tarea espera una decisión tuya.',
    needsAnswer: 'Espera tu respuesta en la terminal de su sesión.',
    needsNothing: 'No consta que necesite nada de ti.',
    lastActivity: (when: string) => `Última actividad observada ${when}.`,
    technical: 'Detalle técnico',
  },
  meeting: {
    empty:
      'Una reunión es una conversación entre agentes para contrastar propuestas y acordar una decisión. Aparece cuando una tarea necesita varias perspectivas. Ahora no hay ninguna en curso.',
    running: 'Reunión en curso. No consta que necesite tu intervención.',
    waitingQuota:
      'Reunión detenida hasta que el servicio de IA vuelva a tener capacidad disponible.',
    decided: 'Reunión terminada con una decisión. No consta que necesite tu intervención.',
    escalated:
      'Los agentes han dejado la decisión en tus manos. No consta una decisión pendiente vinculada a esta reunión.',
    sameTaskDecision: 'Hay una decisión pendiente de tu respuesta sobre la misma tarea.',
    unknownStatus: 'No consta en qué estado está la reunión.',
    interventionTitle: 'Tu intervención',
    openDecision: 'Ver decisión',
    openDecisions: 'Ver decisiones',
    result: 'Resultado',
    roundsTitle: 'Rondas recientes',
    currentRound: 'en curso',
    unknownRound: 'Ronda sin nombre registrado',
    showRoom: 'Ver la sala en la oficina',
    hideDetails: 'Ocultar detalles',
    showDetails: 'Mostrar detalles',
    noLines: 'Todavía no hay intervenciones registradas.',
    formats: {
      delphi: 'Opiniones por rondas',
      premortem: 'Anticipar posibles fallos',
    },
    rounds: {
      borrador: 'Propuestas independientes',
      critica: 'Revisión entre agentes',
      premortem: 'Qué podría salir mal',
      'delphi-1': 'Primera ronda de opiniones',
      'delphi-2': 'Segunda ronda de opiniones',
      decision: 'Decisión final',
    },
  },
  connection: {
    staleSince: (time: string) => `Datos de las ${time}: pueden no ser actuales.`,
    stale: 'Sin actualizar',
    unsentAction:
      'La acción no se ha enviado porque no hay conexión. Repítela cuando la oficina vuelva a conectar.',
    unsentSave:
      'El diseño aún no se ha guardado en la oficina. Se guardará si esta pestaña recupera la conexión; no la cierres ni la recargues.',
    dismiss: 'Entendido',
  },
  features: {
    details: 'Ver detalles',
    tasksComplete: 'Tareas completadas; cierre sin confirmar',
    verifyClosure: 'Comprobar la revisión y la integración con Ver plan.',
    integrated: 'Consultar el resultado integrado con Ver plan.',
    integrate: 'Revisar los cambios y realizar la integración humana.',
    followTask: 'Consultar la tarea en curso indicada en esta tarjeta.',
    noTasks: 'Sin tareas todavía. Consultar Ver plan para comprobar qué falta.',
    queued: 'Quedan tareas y ninguna está en curso. Consultar Ver plan.',
    failedTasks: (count: number) =>
      `Revisar ${count} ${count === 1 ? 'tarea con fallo' : 'tareas con fallo'} en Ver plan.`,
    progress: 'Progreso',
    tasksDone: (done: number, total: number) => `${done} de ${total} tareas hechas`,
    gates: 'Resolver las decisiones o impedimentos indicados en esta tarjeta.',
    next: 'Siguiente acción',
    cost: 'Coste estimado API',
    costHint: 'Estimación a precio de API del consumo registrado; no es un cargo.',
    readIdea: 'Leer resumen de la idea',
    ideaLoading: 'Cargando el texto de la idea…',
    ideaUnavailable: 'No se pudo obtener el texto. Actualiza las funcionalidades para reintentar.',
    projectLoading: 'Comprobando el proyecto…',
    planUnavailable:
      'No se pudo leer el plan: el servidor no pudo obtenerlo. No se conoce la causa concreta. Pulsa Actualizar plan; si persiste, consulta el plan con pixel-agents feature show.',
    planInvalid:
      'No se pudo leer el plan: la solicitud no es válida. Cierra el plan y vuelve a abrirlo desde su funcionalidad.',
    planUnknown:
      'No se pudo leer el plan. No se conoce la causa. Pulsa Actualizar plan para reintentar.',
  },
  settings: {
    title: 'Ajustes',
    general: 'General',
    project: 'Proyecto',
    access: 'Acceso',
    on: 'Sí',
    off: 'No',
    office: 'Oficina',
    advanced: 'Avanzado',
    news: 'Novedades',
    newsHelp: 'Qué ha cambiado en esta versión.',
    newProjectHelp: 'Crea una carpeta de trabajo desde cero.',
    openSessionsHelp: 'Abre en el explorador de archivos la carpeta de registros de las sesiones.',
    assetsHelp:
      'Muebles y personajes de una carpeta del ordenador donde se ejecuta SoftwareAgents. Quitarla no borra sus archivos.',
    removeAssets: (dir: string) => 'Quitar carpeta: ' + dir,
    newProject: 'Nuevo proyecto',
    details: 'Token para la terminal',
    operatorTokenHelp:
      'Si un comando pide el token del operador, cópialo aquí y pégalo en la confirmación oculta de tu terminal. No lo compartas.',
    tokenCopied: 'Token copiado.',
    tokenCopyFailed: 'No se pudo copiar el token. Comprueba el permiso del portapapeles.',
    copyToken: 'Copiar token para la terminal',
    prepareProject: 'Preparar proyecto',
    prepareProjectHelp: 'Deja listo el proyecto de esta oficina.',
    revokeHelp: 'Inicia la confirmación para retirar el acceso de todas las pestañas abiertas.',
    revokeTab: 'Revocar acceso de esta pestaña',
    revokeConfirm: 'Confirmar revocación',
    revokeWarning:
      'Se revocará el acceso de todas las pestañas abiertas. Abre SoftwareAgents de nuevo para volver a entrar.',
    revokeFailed: 'No se pudo revocar el acceso. Reintenta desde Ajustes.',
    revoking: 'Revocando…',
    retry: 'Reintentar',
    revokeAll: 'Revocar todas las pestañas',
    cancel: 'Cancelar',
    textSize: 'Tamaño del texto',
    textSizeHelp: 'Solo cambia en este navegador.',
    normal: 'Normal',
    large: 'Grande',
    openSessions: 'Abrir carpeta de sesiones',
    assetDirectoryPlaceholder: 'Ruta absoluta de la carpeta de recursos',
    add: 'Añadir',
    remove: 'Quitar',
    addAssets: 'Añadir carpeta de recursos',
    sound: 'Avisos sonoros',
    soundHelp: 'Cuando un agente termina o te necesita.',
    watchSessions: 'Observar todas las sesiones',
    assetsKeep: 'Quitarla no borra sus archivos.',
    watchSessionsHelp:
      'Incluye las de otras carpetas. Al desactivarlo, las que ya están se quedan.',
    hooks: 'Detección instantánea (hooks)',
    hooksShort:
      'Ves lo que hace cada agente en cuanto ocurre. Al activarla se modifica ~/.claude/settings.json y Claude Code envía a SoftwareAgents las herramientas que usa y lo que escribe en ellas.',
    hooksMore: 'Más sobre lo que se instala',
    hooksHelp:
      'Al activarlo autorizas instalar hooks en ~/.claude/settings.json del ordenador donde se ejecuta SoftwareAgents. Claude Code enviará su actividad en cuanto ocurre, incluidos los nombres y las entradas de las herramientas, a SoftwareAgents. Al desactivarlo se retiran los hooks de SoftwareAgents. El interruptor indica si están instalados; sin ellos se siguen leyendo los registros de las sesiones.',
    labels: 'Mostrar siempre las etiquetas',
    labelsHelp: 'Nombre y estado, sin pasar el cursor.',
    headless: 'Atenuar sesiones sin terminal',
    headlessHelp: 'Distingue las sesiones que no tienen una terminal para abrir.',
    areas: 'Mostrar áreas',
    areasHelp: 'Resalta las zonas de la oficina y sus nombres.',
    debug: 'Vista de diagnóstico',
    debugHelp: 'Datos técnicos para investigar fallos.',
  },
  officeWelcome: {
    title: 'Empieza con una idea',
    description: 'Coordina agentes de IA para construir software y revisa su trabajo aquí.',
    newIdea: 'Nueva idea',
    close: 'Ocultar bienvenida',
  },
  projectGuide: {
    guide: 'Guía del proyecto',
    workflow: [
      {
        title: 'Prepara el proyecto',
        description:
          'Cada oficina trabaja sobre un proyecto: una carpeta con su repositorio. Si aún no hay ninguno, la propia oficina te ofrece prepararlo. Lo ves en el panel Proyecto.',
      },
      {
        title: 'De la idea a los requisitos',
        description:
          'En Nueva idea, cuenta qué necesitas y para quién, y responde la entrevista para concretar los requisitos. Si después surge una duda, llega como decisión a Te necesita.',
      },
      {
        title: 'Plan y aprobación',
        description:
          'Con los requisitos claros, se propone un plan técnico dividido en tareas. Revísalo en Funcionalidades y apruébalo cuando refleje lo acordado.',
      },
      {
        title: 'El trabajo de los agentes',
        description:
          'Los agentes se sientan en la oficina y trabajan las tareas. Síguelas en Trabajo pendiente; si alguno necesita algo, aparece en Te necesita.',
      },
      {
        title: 'Revisión y entrega',
        description:
          'Cada tarea pasa revisión y pruebas antes de integrarse. Integrar requiere tu decisión: revisa las evidencias antes de autorizarla. Auditoría guarda todo lo hecho.',
      },
      {
        title: 'Tu primera idea',
        description:
          'Describe el problema que quieres resolver. Después podrás concretar los requisitos y revisar el plan antes de empezar el desarrollo.',
      },
    ],
    step: (current: number, total: number) => `Paso ${current} de ${total}`,
    close: 'Cerrar',
    back: 'Anterior',
    finish: 'Terminar',
    next: 'Continuar',
    help: 'Ayuda',
    glossary: 'Glosario',
    backToGuide: 'Volver a la guía',
    terms: [
      {
        term: 'Agente',
        definition:
          'Un trabajador de IA con un papel fijo en el proyecto (desarrollo, revisión, pruebas…). No es el modelo: un mismo modelo puede hacer de varios agentes.',
      },
      {
        term: 'Funcionalidad (FEAT)',
        definition:
          'Una parte entregable del producto, con su propia clave, como FEAT-001. Se divide en tareas.',
      },
      {
        term: 'Tarea',
        definition:
          'Un trabajo concreto dentro de una funcionalidad, que hace un agente y se revisa antes de integrarse.',
      },
      {
        term: 'Decisión',
        definition:
          'Una pregunta que los agentes no pueden resolver solos, como aprobar un plan o integrar un cambio. Espera tu respuesta en Te necesita.',
      },
      {
        term: 'Modo operador',
        definition:
          'Acceso completo: puedes crear ideas, aprobar y decidir. Se obtiene abriendo la oficina desde la terminal.',
      },
      {
        term: 'Solo lectura',
        definition:
          'Puedes mirar la oficina, pero no cambiar nada ni ver los registros privados del proyecto.',
      },
    ],
  },
  panelHelp: {
    tabs: {
      inbox:
        'Lo que espera tu respuesta: decisiones, aprobaciones, revisiones y bloqueos. Si está vacío, nadie te necesita ahora.',
      summary:
        'El proyecto en el que trabaja la oficina: su objetivo, el progreso y lo próximo que toca.',
      backlog:
        'Todas las tareas agrupadas por estado. Abre una para ver de qué va, qué se decidió y pedir un cambio.',
      decisions:
        'Las preguntas planteadas por los agentes, abiertas y ya resueltas, con su respuesta.',
      audit:
        'El registro de todo lo hecho por personas y agentes. Sirve para comprobar qué pasó y quién lo hizo; no se puede editar.',
      features:
        'Las ideas y funcionalidades del proyecto, con su plan. Aquí revisas y apruebas los planes.',
      meeting: 'Las reuniones entre agentes y lo que concluyeron.',
    },
    show: 'Mostrar ayuda de este panel',
    hide: 'Ocultar ayuda de este panel',
  },
  intro: {
    step: (current: number, total: number) => `Paso ${current} de ${total}`,
    claudeTitle: 'Con tus sesiones de Claude Code',
    installFailed: 'No se pudieron instalar los hooks',
    ready: '¡Todo listo!',
    close: 'Cerrar',
    claudeDescription: 'La oficina muestra tus sesiones de Claude Code.',
    details: 'Detalles',
    installHelp: 'Si todavía no tienes Claude Code, puedes instalarlo con este comando.',
    learnMore: 'Más información en',
    installFailureHelp:
      'No se pudo guardar la configuración de Claude Code. La oficina seguirá leyendo tus sesiones con actualizaciones más lentas. Puedes reintentar la instalación desde Ajustes.',
    communityHelp:
      '¡Disfruta de tu oficina! El código y la documentación de SoftwareAgents están en GitHub.',
    joinCommunity: 'SoftwareAgents en GitHub',
    back: 'Anterior',
    never: 'No volver a preguntar',
    notNow: 'Ahora no',
    installing: 'Instalando…',
    install: 'Instalar hooks',
    finish: 'Terminar',
    next: 'Continuar',
  },
  changelog: {
    title: 'Novedades de SoftwareAgents',
    sections: [
      {
        title: 'De la idea al plan',
        items: [
          'Cuentas tu idea, respondes a una entrevista y revisas los requisitos antes de seguir.',
          'Ves el plan completo y lo apruebas tú: los agentes no empiezan sin tu respuesta.',
          'Las investigaciones citan sus fuentes y contrastan las afirmaciones importantes.',
        ],
      },
      {
        title: 'Decidir con seguridad',
        items: [
          'Las decisiones se revisan antes de enviarse y avisan de su urgencia.',
          'Las reuniones explican de qué se habla, en qué punto van y si te necesitan.',
        ],
      },
      {
        title: 'Supervisar sin sobresaltos',
        items: [
          'La oficina se puede supervisar desde el móvil.',
          'Sin conexión, los datos antiguos se señalan y ninguna acción se envía más tarde sin avisar.',
          'La ficha de cada agente dice qué hace y qué necesita de ti.',
        ],
      },
    ],
    about: 'Acerca de',
    attribution:
      'SoftwareAgents parte de Pixel Agents, de Pablo De Lucca y sus colaboradores, publicado con licencia MIT (Copyright (c) 2026 Pablo De Lucca).',
    project: 'SoftwareAgents en GitHub',
    license: 'Licencia MIT',
    upstream: 'Proyecto original: Pixel Agents',
    contributors: 'Colaboradores de Pixel Agents',
  },
  common: {
    details: 'Detalles',
    close: 'Cerrar',
    dismissNotice: 'Cerrar aviso',
    features: glossary.Features.label,
    backlog: glossary.Backlog.label,
    backlogShort: 'Trabajo',
    project: glossary.Project.label,
    executor: glossary.executor.label,
    executorHelp: glossary.executor.explanation,
    enabled: 'Activado',
    disabled: 'Desactivado',
  },
  modelTiers: { economy: 'Económico', standard: 'Estándar', deep: 'Profundo' },
  decisions: {
    urgency: { low: 'baja', medium: 'media', high: 'alta', critical: 'crítica' },
  },
  navigation: {
    openWork: 'Ver trabajo pendiente',
    backToWork: 'Volver a Trabajo pendiente',
    allWork: 'Ver todo el trabajo pendiente',
    design: glossary.Layout.label,
    editDesign: 'Editar diseño de la oficina',
    stageWork: (stage: string) => `Ver ${stage} en Trabajo pendiente`,
  },
  vocabulary: {
    backlogHint: glossary.Backlog.explanation,
    featuresHint: 'Funcionalidades de solo lectura',
    showExecutors: 'Ver ejecutores del proyecto',
    executorPolicy: `Tú eliges qué ejecutores y niveles pueden usarse. ${glossary.executor.explanation} El programa decide quién hace cada tarea. Desactivar deja terminar las ejecuciones en curso.`,
    repositoryFolder: `${glossary.checkout.label} vinculada a esta oficina`,
    pendingIdeas: 'Ideas pendientes · sin especificación',
    pendingIdeasHelp: glossary.FeatureSpec.explanation,
    adaptiveQuestions:
      'Al iniciar el trabajo, las dudas pendientes aparecerán como Preguntas abiertas en el panel de Decisiones para que puedas responderlas.',
    checkingProject: 'Comprobando el proyecto…',
    technicalPlan:
      'Plan técnico: se genera el diseño y las tareas. Puedes revisarlo en Funcionalidades y marcarlo con «Aprobar plan», pero hoy el desarrollo no espera a esa aprobación.',
    reviewAndTests:
      'Revisión y pruebas: se revisa el trabajo y se comprueban los criterios; la integración final requiere intervención humana.',
    tokenInstructions:
      'El comando pedirá el token del operador. En esta oficina, abre Ajustes → Acceso → Token para la terminal → Copiar token para la terminal y pégalo en la confirmación oculta. El token no aparece en la dirección impresa al iniciar SoftwareAgents.',
    associateFolder: 'Asociar carpeta…',
    unknownExecutor: 'Ejecutor desconocido.',
    storeUnavailable: `${glossary.WorkStore.label} no disponible.`,
    storeIncompatible: `La versión del registro de trabajo es incompatible. ${glossary.WorkStore.explanation}`,
    storeQueryFailed: 'No se pudo consultar el registro de trabajo.',
    storeInvalid: 'La respuesta del registro de trabajo no es válida.',
    featuresReadFailed: 'No se pudieron leer las funcionalidades.',
    ideaUnsupported:
      'Nueva idea aún no permite seleccionar un proyecto en VS Code. Abre la oficina del proyecto en el navegador.',
    noProject: 'El proyecto no está preparado: no hay un proyecto vinculado a la oficina.',
    projectChanged: 'El proyecto ha cambiado. Vuelve a abrir el diálogo.',
    planBrowser: 'Abre la oficina en el navegador para revisar y aprobar el plan.',
    stack: 'Tecnologías del proyecto',
    stackPending: 'Las tecnologías aparecerán cuando respondas su decisión en Decisiones.',
    managerRound: 'ronda de coordinación en curso',
    anotherManager: 'otro coordinador está en ronda',
    managerNoHeartbeat: 'Coordinador sin señal de actividad',
    taskTesting: 'Pasó la tarea a pruebas',
  },
  office: {
    editingTitle: 'Edición de la oficina',
    exitEditing: 'Salir de la edición',
    editingHelp:
      'Se guarda automáticamente: salir conserva los cambios. Para crear una idea, sal de la edición.',
    offlineHelp: 'Abre SoftwareAgents en tu ordenador. Esta pestaña se conectará automáticamente.',
    originRejected:
      'La oficina ha rechazado el origen de esta página. Abre SoftwareAgents en tu ordenador para volver a entrar.',
    exportDesign: 'Exportar diseño de la oficina',
    exportHelp: 'Guarda el diseño de tu oficina en un archivo.',
    importDesign: 'Importar diseño de la oficina',
    importHelp: 'Carga un diseño de oficina guardado desde un archivo.',
    saveDesign: 'Guardar diseño de la oficina',
    resetDesign: 'Volver al diseño de oficina guardado',
    layoutConflict:
      'Otra pestaña o VS Code guardó un diseño de la oficina más reciente. ¿Guardar tu diseño encima? Si no, se cargará el más reciente y se descartarán tus cambios.',
    replaceDesign: '¿Reemplazar el diseño de la oficina? Se perderán los cambios sin guardar.',
    invalidDesign: 'El archivo de diseño de la oficina no es válido.',
    unreadableDesign: 'No se pudo leer el archivo de diseño de la oficina.',
  },
  version: {
    updated: (version: string) => `Actualizado a v${version}`,
    news: 'Ver novedades',
    demo: 'versión: demo',
    label: (version: string) => `Novedades · ${version}`,
  },
  pullRequest: {
    title: 'Cambio en GitHub',
    none: 'Esta tarea aún no tiene ningún cambio en GitHub.',
    pending: 'Hay un cambio en GitHub, pendiente de consultar su estado.',
    labels: {
      OPEN: 'Cambio abierto en GitHub',
      CLOSED: 'Cambio cerrado en GitHub',
      MERGED: 'Cambios integrados',
      pending: 'Pruebas pendientes',
      success: 'Pruebas correctas',
      failure: 'Pruebas con fallos',
      APPROVED: 'Revisión aprobada',
      CHANGES_REQUESTED: 'Revisión con cambios solicitados',
      REVIEW_REQUIRED: 'Revisión pendiente',
      stale: 'Resultado de pruebas pendiente de actualizar',
      unavailable: 'Pruebas no disponibles',
      binding_required: 'Vincula el repositorio para consultar las pruebas',
      unknown: 'Sin datos de pruebas',
      '': '',
    },
    draft: 'Borrador',
    unobserved: (reference: string) => `Cambio ${reference} en GitHub · Pruebas no disponibles`,
    summary: (count: number, states: string) => `Cambios en GitHub ${count} · ${states}`,
    dockStatus: (summary: string, detail: string) =>
      `Estado de los cambios en GitHub: ${summary}\n${detail}`,
  },
  pets: {
    fallback: (index: number) => `Mascota ${index + 1}`,
  },
} as const;
