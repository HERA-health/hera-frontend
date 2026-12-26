import type { ProfessionalShowcaseStepId } from "../constants/professionalShowcase";

export const professionalRoutePages = {
  ProfessionalSoftware: "software",
  ProfessionalDirectory: "directory",
  ProfessionalAgenda: "agenda",
  ProfessionalPatients: "patients",
  ProfessionalBillingInfo: "billing",
  ProfessionalFeatures: "features",
  ProfessionalReviews: "reviews",
  ProfessionalAssistantInfo: "assistant",
  ProfessionalReferralsInfo: "network",
} as const;
export type ProfessionalPageId = (typeof professionalRoutePages)[keyof typeof professionalRoutePages];
export type MarketingCapture = ProfessionalShowcaseStepId;
export interface ProfessionalSection {
  eyebrow: string;
  title: string;
  text: string;
  points: readonly string[];
  anchor?: string;
  image?: MarketingCapture;
  link?: { href: string; label: string };
}
export interface ProfessionalPage {
  path: string;
  title: string;
  description: string;
  heading: string;
  eyebrow: string;
  intro: string;
  image?: MarketingCapture | "directory";
  sections: readonly ProfessionalSection[];
  faqs: readonly { question: string; answer: string }[];
}
export const professionalPages: Record<ProfessionalPageId, ProfessionalPage> = {
  software: {
    path: "/software-para-psicologos",
    title: "Software para psicólogos: gestión de consultas · HERA",
    description:
      "Explora el software para psicólogos de HERA sin registrarte. Descubre la agenda, la historia clínica, la facturación, las reseñas y las derivaciones.",
    heading: "Publica tu perfil y gestiona tu consulta desde HERA.",
    eyebrow: "Software para psicólogos",
    intro:
      "Recibe reservas, organiza tus sesiones y colabora con otros profesionales. Explora HERA sin registrarte.",
    image: "home",
    sections: [
      {
        eyebrow: "Agenda",
        title: "Abre tu agenda y prepara la siguiente cita",
        text: "Empieza por saber qué viene después. Consulta tus citas, organiza las sesiones y prepara tu semana desde un calendario conectado con tus pacientes.",
        points: [
          "Citas online y presenciales con su estado a la vista.",
          "Disponibilidad y servicios adaptados a tu forma de trabajar.",
          "Acceso al contexto de cada paciente desde la consulta.",
        ],
        image: "agenda",
        link: {
          href: "/agenda-para-psicologos",
          label: "Descubrir la agenda",
        },
      },
      {
        eyebrow: "Pacientes e historia clínica",
        title: "Recupera las notas de la última sesión",
        text: "Reúne la información que necesitas para dar continuidad al proceso: sesiones, historia clínica, notas y documentos. Un espacio claro, con acceso clínico protegido.",
        points: [
          "Ficha del paciente y seguimiento de su actividad.",
          "Historia clínica y notas organizadas por sesión.",
          "Documentación y consentimiento en su contexto.",
        ],
        image: "record",
        link: {
          href: "/gestion-pacientes-psicologos",
          label: "Ver la gestión de pacientes",
        },
      },
      {
        eyebrow: "Facturación",
        title: "Consulta qué facturas quedan por cobrar",
        text: "Ten a mano la parte administrativa de tu consulta. Revisa tus facturas, los cobros registrados y la evolución de tu actividad sin perder de vista las sesiones.",
        points: [
          "Facturación relacionada con tus pacientes y servicios.",
          "Estados de las facturas para seguir lo pendiente.",
          "Estadísticas para entender cómo evoluciona tu consulta.",
        ],
        image: "billing",
        link: {
          href: "/facturacion-para-psicologos",
          label: "Explorar la facturación",
        },
      },
      {
        eyebrow: "Reseñas",
        title: "Reúne tus valoraciones en un solo perfil",
        text: "Muestra las opiniones recibidas en HERA junto a la puntuación y el número de valoraciones que declares de otras plataformas.",
        points: [],
        image: "reviews",
        link: { href: "/resenas-para-psicologos", label: "Descubrir las reseñas" },
      },
      {
        eyebrow: "Asistente HERA",
        title: "Resuelve dudas sin salir de tu consulta",
        text: "Con el asistente activado, consulta las guías desde el panel. La ayuda para redactar notas se habilita por separado en las fichas individuales.",
        points: [],
        image: "assistant",
        link: { href: "/ia-para-psicologos", label: "Ver cómo funciona la IA" },
      },
      {
        eyebrow: "Colaboraciones",
        title: "Trabaja con tu red de profesionales",
        text: "Revisa las condiciones que has acordado con cada colaborador. Sigue las propuestas de derivación y consulta el reparto de las sesiones de cada periodo.",
        points: [],
        image: "network",
        link: { href: "/derivaciones-entre-psicologos", label: "Explorar las derivaciones" },
      },
    ],
    faqs: [
      {
        question: "¿Puedo utilizar HERA con mis pacientes propios?",
        answer:
          "Sí. HERA permite organizar tus propios pacientes, sus sesiones y la gestión de tu consulta. En planes y precios encontrarás las condiciones vigentes y las diferencias con los pacientes que llegan desde el directorio.",
      },
      {
        question: "¿Necesito aparecer en el directorio?",
        answer:
          "La gestión de la consulta y la presencia en el directorio tienen finalidades distintas. El perfil público requiere verificación profesional y aceptación de sus condiciones; no implica una garantía de nuevos pacientes.",
      },
      {
        question: "¿Cómo se solicita la prueba gratuita?",
        answer:
          "Elige un plan y envía la solicitud desde la página de planes. El equipo de HERA te contactará para confirmar la activación. La duración y las condiciones vigentes están indicadas allí.",
      },
      {
        question: "¿Puedo ver el software sin registrarme?",
        answer:
          "Sí. El recorrido de HERA por dentro muestra la aplicación actual con datos sintéticos. Puedes ampliar las capturas y explorar sus funcionalidades sin crear una cuenta.",
      },
    ],
  },
  features: {
    path: "/funcionalidades",
    title: "Funcionalidades de HERA para psicólogos",
    description: "Explora el directorio, las reseñas, la agenda, las notas con IA, la facturación y las derivaciones de HERA. Consulta los requisitos de cada herramienta.",
    eyebrow: "Funcionalidades",
    heading: "Todo lo que puedes hacer con HERA",
    intro: "Elige una herramienta para ver cómo funciona, con ejemplos de una consulta ficticia y sin registrarte.",
    sections: [],
    faqs: [
      { question: "¿Qué significa «Con requisitos»?", answer: "El acceso puede depender de la configuración de tu cuenta, de los permisos clínicos o de una conexión externa. En cada página te explicamos qué necesitas." },
      { question: "¿Necesito un acuerdo para colaborar?", answer: "Puedes proponer condiciones a otro profesional. Para derivar o revisar liquidaciones hace falta un acuerdo entre ambos y cumplir los requisitos de la colaboración." },
      { question: "¿Cómo compruebo qué incluye cada plan?", answer: "En Planes y precios puedes consultar las prestaciones, la cuota y las condiciones vigentes del directorio y de cada suscripción." },
    ],
  },
  reviews: {
    path: "/resenas-para-psicologos",
    title: "Reseñas y valoraciones para psicólogos · HERA",
    description: "Reúne las reseñas de HERA y las valoraciones de Google, Doctoralia y otras plataformas en tu perfil profesional. Descubre cómo se muestra cada fuente.",
    eyebrow: "Reseñas para psicólogos",
    heading: "Tus valoraciones, en un mismo perfil.",
    intro: "Lee las opiniones que recibes en HERA y enlaza tus perfiles de otras plataformas. Prueba a añadir Google al ejemplo de Elena y observa cómo cambia la media.",
    image: "reviews",
    sections: [
      {
        eyebrow: "Opiniones recibidas",
        title: "Lee lo que comparten tus pacientes",
        text: "Después de una sesión, el paciente puede compartir su experiencia en HERA. Encontrarás esas opiniones en la sección Reseñas de tu perfil.",
        points: ["Consulta la puntuación y el comentario.", "Elige si quieres mostrar tus valoraciones en la ficha pública."],
        image: "reviews",
        link: { href: "/perfil-en-el-directorio-para-psicologos", label: "Así se ve tu perfil" },
      },
    ],
    faqs: [
      { question: "¿Se actualizan automáticamente las reseñas de Google?", answer: "Tú pegas el enlace público e indicas la puntuación y el número de valoraciones. Puedes actualizar esas cifras desde tu perfil. Los comentarios externos se consultan en la plataforma de origen." },
      { question: "¿Qué otras plataformas puedo añadir?", answer: "Además de Google, puedes enlazar Doctoralia, MundoPsicologos y hasta tres plataformas personalizadas." },
      { question: "¿Cómo se calcula la valoración conjunta?", answer: "Cada fuente pesa según su número de valoraciones. En el ejemplo, tres opiniones de 5 estrellas y doce valoraciones con una media de 4,8 dan una media de 4,84. El perfil la muestra con un decimal, 4,8 sobre 5." },
      { question: "¿Qué pasa si quito una plataforma?", answer: "Su enlace y sus valoraciones dejan de formar parte de tu perfil. Conservas las opiniones que has recibido en HERA." },
    ],
  },
  assistant: {
    path: "/ia-para-psicologos",
    title: "IA para psicólogos y notas clínicas · Asistente HERA",
    description: "Descubre cómo organizar tus apuntes, mejorar su redacción y revisar borradores de notas clínicas con IA. El Asistente HERA también te orienta en el panel.",
    eyebrow: "IA para psicólogos",
    heading: "De tus apuntes a un borrador que tú revisas.",
    intro: "En las fichas individuales con IA habilitada, el Asistente HERA puede organizar tus apuntes, mejorar la redacción o corregir la ortografía. Tú decides qué aplicar y cuándo guardar.",
    image: "assistant",
    sections: [
      {
        eyebrow: "Ayuda en el panel",
        title: "¿Cómo bloqueo unos días de vacaciones?",
        text: "Pregunta al Asistente HERA por una tarea del panel. Para cambiar el horario de una semana, por ejemplo, te orienta hasta las excepciones de disponibilidad.",
        points: ["La ayuda se basa en las guías de HERA.", "Tú haces los cambios. Evita incluir datos de pacientes en el chat."],
        image: "assistant",
        link: { href: "/profesionales/recorrido#tour-availability", label: "Explorar la disponibilidad" },
      },
    ],
    faqs: [
      { question: "¿En qué fichas puedo usar la IA?", answer: "La ayuda del panel y la edición de notas son opcionales y se habilitan por separado. Los borradores requieren una ficha individual habilitada, con el área clínica desbloqueada y permiso para editar la nota." },
      { question: "¿Qué se envía al pedir un borrador?", answer: "Al solicitarlo, HERA envía a OpenAI el texto de esa nota y las instrucciones de edición. Evita datos que identifiquen al paciente. Puedes seguir escribiendo y guardar manualmente." },
      { question: "¿La IA guarda la nota o toma decisiones clínicas?", answer: "El borrador puede contener errores. Puedes modificarlo o descartarlo, y la nota solo cambia cuando tú la guardas. El asistente no diagnostica ni decide el tratamiento." },
    ],
  },
  network: {
    path: "/derivaciones-entre-psicologos",
    title: "Derivaciones y colaboraciones entre psicólogos · HERA",
    description: "Organiza tu red profesional en HERA. Revisa acuerdos de colaboración, sigue las derivaciones y consulta el reparto de sesiones entre profesionales.",
    eyebrow: "Derivaciones entre psicólogos",
    heading: "Sigue cada derivación junto a tu red.",
    image: "network",
    intro: "Acuerda cómo trabajar con otro profesional y consulta quién tiene que responder a cada propuesta. Compara los pasos según la procedencia del paciente.",
    sections: [
      {
        eyebrow: "Colaboraciones",
        title: "Acordad las condiciones antes de empezar",
        text: "Invita a un profesional por correo. Ambos podéis revisar la vigencia, las modalidades y el reparto antes de confirmar la misma versión del acuerdo.",
        points: ["La colaboración privada depende de la profesión y el territorio.", "Para una nueva derivación necesitas un acuerdo vigente con el destinatario."],
        image: "network",
      },
      {
        anchor: "liquidaciones",
        eyebrow: "Liquidaciones",
        title: "Revisa las sesiones de cada periodo",
        text: "En la ficha del colaborador puedes consultar el desglose y revisar el reparto acordado. La comisión del directorio se consulta por separado.",
        points: ["Acepta el periodo o indica qué debe corregirse según tu papel en el acuerdo.", "Registrar una transferencia y confirmar que se ha recibido son pasos distintos."],
        link: { href: "/facturacion-para-psicologos", label: "Ver la facturación de tu consulta" },
      },
    ],
    faqs: [
      { question: "¿Qué autorización hace falta?", answer: "En una derivación del directorio el paciente revisa la propuesta y decide si la autoriza. Con un paciente propio debes confirmar la mayoría de edad y que ya tienes registrada la autorización para compartir la información." },
      { question: "¿Se transfiere automáticamente la historia clínica?", answer: "La aceptación no copia la historia clínica, no crea una cita y no sustituye al consentimiento para el tratamiento. Revisa siempre qué información incluye tu propuesta." },
      { question: "¿A quién se dirige la colaboración económica?", answer: "Pueden participar profesionales independientes que cumplan los requisitos de actividad privada en España y atiendan a personas adultas. Queda excluida la intervención como médico o psiquiatra." },
    ],
  },
  directory: {
    path: "/perfil-en-el-directorio-para-psicologos",
    title: "Publica tu perfil en el directorio de psicólogos · HERA",
    description: "Descubre cómo aparecer en el directorio de psicólogos de HERA sin contratar una suscripción. Muestra tus especialidades, modalidades de consulta y tarifas.",
    heading: "Así ven tu perfil quienes buscan psicólogo.",
    eyebrow: "Directorio para psicólogos",
    intro: "Muestra a quién acompañas, cómo trabajas y cuánto cuesta una sesión. Crear tu perfil profesional es gratis.",
    image: "directory",
    sections: [{
      eyebrow: "Reseñas",
      title: "Muestra de dónde vienen tus valoraciones",
      text: "Añade las cifras de Google y otras plataformas junto a tus opiniones de HERA. Desde tu perfil puedes ver el total y actualizar las cifras de cada plataforma.",
      points: [],
      image: "reviews",
      link: { href: "/resenas-para-psicologos", label: "Ver cómo añadir valoraciones" },
    }],
    faqs: [
      { question: "¿Cuándo se publica mi perfil?", answer: "Para aparecer en el directorio, HERA verifica tu acreditación profesional y tú aceptas las condiciones de publicación." },
      { question: "¿Necesito una suscripción?", answer: "Puedes crear tu perfil sin contratar una suscripción. Consulta en Planes y condiciones cómo funciona el directorio cuando atiendes a un paciente que llega por HERA." },
    ],
  },
  agenda: {
    path: "/agenda-para-psicologos",
    title: "Agenda online para psicólogos · HERA",
    description:
      "Organiza citas, sesiones y disponibilidad con la agenda online para psicólogos de HERA. Consulta tu semana y accede al contexto de cada paciente.",
    heading: "Mira quién viene hoy y prepara tu próxima sesión.",
    eyebrow: "Agenda online para psicólogos",
    intro:
      "Consulta la hora, la modalidad y el paciente de cada cita. Desde la agenda puedes abrir su ficha y repasar lo que trabajasteis.",
    image: "agenda",
    sections: [
      {
        anchor: "reservas",
        eyebrow: "Disponibilidad",
        title: "Decide qué horas ofreces para reservar",
        text: "Define tus horarios y organiza los servicios que ofreces. Mantén separados los huecos disponibles y las citas que ya forman parte de tu agenda.",
        points: [
          "Comparte tu perfil para que el paciente elija servicio y horario.",
          "Consulta si la reserva está confirmada o necesita tu aceptación.",
          "Configura recordatorios por correo y, si está habilitado, conecta Google Calendar para usar Google Meet.",
        ],
        image: "availability",
      },
      {
        eyebrow: "Del calendario a la consulta",
        title: "El contexto no se queda en otra herramienta",
        text: "La sesión forma parte del recorrido del paciente. Sus citas, notas e historia clínica están relacionadas para que puedas retomar el proceso con continuidad.",
        points: [
          "Ficha del paciente conectada con sus sesiones.",
          "Acceso clínico protegido para consultar las notas.",
        ],
        image: "record",
        link: {
          href: "/gestion-pacientes-psicologos",
          label: "Conocer el espacio del paciente",
        },
      },
    ],
    faqs: [
      {
        question: "¿Sirve para sesiones online y presenciales?",
        answer:
          "Sí. Puedes organizar sesiones de distintas modalidades y revisar sus datos desde la agenda. Las opciones disponibles dependen de los servicios que configures.",
      },
      {
        question: "¿La agenda está conectada con los pacientes?",
        answer:
          "Sí. Las sesiones están relacionadas con sus pacientes. La información clínica mantiene sus propias condiciones de acceso y consentimiento.",
      },
    ],
  },
  patients: {
    path: "/gestion-pacientes-psicologos",
    title: "Gestión de pacientes e historia clínica · HERA",
    description:
      "Gestiona pacientes, sesiones, historia clínica y documentos en HERA. Un espacio conectado para dar continuidad al trabajo en tu consulta de psicología.",
    heading: "Retoma cada sesión donde la dejaste.",
    eyebrow: "Gestión de pacientes para psicólogos",
    intro:
      "Abre la ficha del paciente, consulta su última sesión y recupera tus notas en el área clínica protegida.",
    image: "patients",
    sections: [
      {
        eyebrow: "Continuidad clínica",
        title: "Historia, notas y evolución, con un orden claro",
        text: "Organiza las entradas de historia clínica y las notas del proceso. Relaciona el trabajo con las sesiones y localiza la información cuando necesites retomarla.",
        points: [
          "Entradas de historia clínica y notas de seguimiento.",
          "Información relacionada con una o varias sesiones.",
          "Acceso clínico protegido y permisos por ámbito.",
        ],
        image: "record",
      },
      {
        eyebrow: "Asistente HERA",
        title: "Consulta las guías y revisa tus notas",
        text: "Con la ayuda del panel activada, puedes consultar las guías desde la barra superior. Para trabajar con tus apuntes, abre el editor de notas de una ficha habilitada y revisa el borrador antes de guardar.",
        points: [],
        image: "assistant",
        link: { href: "/ia-para-psicologos", label: "Conocer el Asistente HERA" },
      },
      {
        eyebrow: "Documentos con contexto",
        title: "Lo que acompaña al proceso, donde lo necesitas",
        text: "Mantén los documentos junto a la relación de atención. Consulta su clasificación y el estado de autorización para trabajar con la información clínica.",
        points: [
          "Documentación organizada dentro del paciente.",
          "Gestión de consentimiento y evidencias.",
        ],
        image: "documents",
      },
    ],
    faqs: [
      {
        question: "¿Qué diferencia hay entre una ficha y una historia clínica?",
        answer:
          "La ficha reúne datos y actividad del paciente. El espacio clínico contiene historia, notas y documentos del proceso, con sus condiciones de autorización y acceso protegido.",
      },
      {
        question: "¿Se pueden relacionar notas y sesiones?",
        answer:
          "Sí. El espacio del paciente permite organizar el trabajo clínico en el contexto de sus sesiones y mantener entradas del proceso cuando no corresponden a una única cita.",
      },
      {
        question: "¿Las capturas contienen datos reales?",
        answer:
          "No. Todas las personas, sesiones y documentos que aparecen en estas imágenes pertenecen a un entorno local de demostración con datos sintéticos.",
      },
    ],
  },
  billing: {
    path: "/facturacion-para-psicologos",
    title: "Software de facturación para psicólogos · HERA",
    description:
      "Organiza la facturación de tu consulta de psicología: facturas, cobros registrados y seguimiento de actividad, conectados con tus pacientes en HERA.",
    heading: "Ve qué has facturado y qué queda por cobrar.",
    eyebrow: "Facturación para psicólogos",
    intro:
      "Localiza la factura de una sesión, comprueba su importe y distingue de un vistazo los cobros registrados de los pendientes.",
    image: "billing",
    sections: [
      {
        eyebrow: "Seguimiento con claridad",
        title: "Haz seguimiento de los cobros",
        text: "Revisa los cobros registrados y la información administrativa del paciente. Una vista ordenada ayuda a detectar lo que aún necesita tu atención.",
        points: [
          "Seguimiento de estados y cobros.",
          "Información administrativa en el contexto del paciente.",
          "Consulta de la actividad de tu práctica.",
        ],
        image: "billing",
      },
      {
        anchor: "bonos",
        eyebrow: "Servicios y bonos",
        title: "De la tarifa de una sesión a su factura",
        text: "Define el precio de cada servicio, comprueba los bonos de un paciente desde su ficha y revisa los conceptos de la factura antes de emitirla.",
        points: [
          "Distingue los borradores de las facturas emitidas.",
          "Compara sesiones y cobros por periodo en Estadísticas.",
        ],
        link: {
          href: "/profesionales/recorrido#tour-statistics",
          label: "Explorar las estadísticas",
        },
      },
    ],
    faqs: [
      {
        question:
          "¿Registrar un cobro significa que HERA ha cobrado al paciente?",
        answer:
          "No necesariamente. Un registro administrativo y una operación de pago son acciones diferentes. El estado y el origen del cobro permiten distinguirlos en los flujos correspondientes.",
      },
      {
        question: "¿Dónde puedo ver las facturas de mi consulta?",
        answer:
          "En Facturación puedes consultar el listado, abrir una factura y revisar sus conceptos, importe y estado.",
      },
      {
        question: "¿La suscripción incluye las comisiones del directorio?",
        answer:
          "Son conceptos diferentes. Las condiciones de captación de pacientes de HERA y las del software de gestión se explican por separado en planes y precios.",
      },
    ],
  },
};
export const marketingCaptures: readonly {
  id: MarketingCapture;
  label: string;
  text: string;
  heading: string;
  detail: string;
  relatedPage: ProfessionalPageId;
}[] = [
  {
    id: "home",
    label: "Tu día",
    heading: "Prepara tu próxima sesión",
    detail: "Comprueba quién viene después y si la sesión es online o presencial. Junto a las citas de hoy puedes ver cuántas sesiones has reservado esta semana y cuántas has completado.",
    relatedPage: "agenda",
    text: "Comprueba a quién atiendes después y qué necesita tu atención hoy.",
  },
  {
    id: "agenda",
    label: "Agenda",
    heading: "Tu semana de sesiones, de un vistazo",
    detail: "En la agenda de psicología, cada cita ocupa su franja horaria. Consulta qué paciente viene, revisa el estado de la sesión y abre su ficha para preparar el encuentro.",
    relatedPage: "agenda",
    text: "Consulta la semana y organiza tus sesiones con su contexto.",
  },
  {
    id: "patients",
    label: "Pacientes",
    heading: "Encuentra la ficha que necesitas",
    detail: "Busca a un paciente por su nombre o filtra el listado de tu consulta. Desde su ficha puedes consultar sus datos de contacto y revisar las sesiones que tenéis previstas.",
    relatedPage: "patients",
    text: "Localiza a cada paciente y retoma su proceso desde su propio espacio.",
  },
  {
    id: "record",
    label: "Historia clínica",
    heading: "Retoma el hilo de la última sesión",
    detail: "Antes de recibir a un paciente, abre su historia clínica y recupera las notas de la última visita. En el área clínica protegida puedes revisar cómo ha evolucionado el proceso y qué quedó pendiente.",
    relatedPage: "patients",
    text: "Revisa lo que trabajasteis en la última sesión antes de empezar la siguiente.",
  },
  {
    id: "documents",
    label: "Documentos",
    heading: "Ten a mano los documentos de cada paciente",
    detail: "La ficha reúne los documentos vinculados al proceso terapéutico. Desde aquí puedes localizar un archivo y consultar el estado del consentimiento antes de la siguiente sesión.",
    relatedPage: "patients",
    text: "Localiza los documentos del paciente y comprueba el estado de su consentimiento.",
  },
  {
    id: "billing",
    label: "Facturación",
    heading: "Distingue lo cobrado de lo pendiente",
    detail: "Consulta las facturas emitidas y revisa los pagos que has registrado. Si necesitas repasar un cobro, localiza la factura del paciente y comprueba su importe y su estado.",
    relatedPage: "billing",
    text: "Revisa facturas y cobros registrados en tu consulta.",
  },
  {
    id: "availability",
    label: "Disponibilidad",
    heading: "Decide cuándo se puede reservar contigo",
    detail: "Define las franjas en las que atiendes cada semana. Cuando cambie tu horario, utiliza las excepciones para ajustar los huecos disponibles de un día concreto.",
    relatedPage: "agenda",
    text: "Organiza tus horarios y el tiempo que dedicas a la consulta.",
  },
  {
    id: "statistics",
    label: "Estadísticas",
    heading: "Sigue la actividad de tu consulta",
    detail: "Revisa las sesiones completadas y los cobros registrados en el periodo que elijas. Así puedes comparar la actividad clínica con los ingresos de ese mismo periodo.",
    relatedPage: "billing",
    text: "Consulta cuántas sesiones has atendido y cómo evoluciona tu actividad.",
  },
  {
    id: "reviews",
    label: "Reseñas",
    heading: "Consulta tus valoraciones y su origen",
    detail: "En Editar perfil puedes leer las opiniones de tus pacientes y ver la puntuación conjunta. Añade el enlace, la nota y el número de valoraciones de cada plataforma externa.",
    relatedPage: "reviews",
    text: "Revisa las opiniones de HERA y las cifras que has añadido de otras plataformas.",
  },
  {
    id: "assistant",
    label: "Asistente HERA",
    heading: "Pregunta cómo bloquear unos días de vacaciones",
    detail: "Si tienes activada la ayuda del panel, abre el asistente desde la barra superior. Te indica dónde añadir una excepción y te ofrece un enlace directo a Disponibilidad.",
    relatedPage: "assistant",
    text: "Pregunta al asistente cómo configurar tu consulta.",
  },
  {
    id: "network",
    label: "Colaboraciones",
    heading: "Consulta tu red de colaboradores",
    detail: "En Colaboradores puedes ver con quién trabajas y en qué sentido podéis derivar. Abre la ficha de cada profesional para revisar las condiciones del acuerdo.",
    relatedPage: "network",
    text: "Consulta tu red y los acuerdos entre profesionales.",
  },
];
