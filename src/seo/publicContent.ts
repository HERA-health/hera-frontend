import { PROFESSIONAL_SPECIALTY_OPTIONS } from '../constants/professionalMatchingCatalog';
import type { PublicSpecialistDirectoryFilters } from '../services/specialistsService';

export const psychologyTypes = ['PSYCHOLOGIST_HEALTH', 'PSYCHOLOGIST_CLINICAL'] as const;
export type PsychologyTopic = 'online' | 'ansiedad' | 'autoestima' | 'depresion' | 'duelo' | 'trauma' | 'barcelona' | 'cataluna' | 'madrid';
export interface PsychologyPage {
  label: string; linkLabel: string;
  path: string; title: string; heading: string; description: string; introduction: string;
  guidance: { title: string; text: string }[];
  questions: { question: string; answer: string }[];
  filters: PublicSpecialistDirectoryFilters;
}
export const psychologyPages: Record<PsychologyTopic, PsychologyPage> = {
  online: {
    label: 'Terapia online', linkLabel: 'Psicólogos/as online',
    path: '/psicologos-online', title: 'Psicólogos y psicólogas online y terapia online · HERA',
    heading: 'Encuentra un/a psicólogo/a online con quien dar el primer paso',
    description: 'Conoce psicólogos y psicólogas que ofrecen terapia online. Consulta su experiencia, áreas de trabajo y precios para elegir con información clara en HERA.',
    introduction: 'Compara psicólogos y psicólogas que atienden por videollamada. En cada perfil puedes consultar la colegiación revisada por HERA, los servicios y sus tarifas, y ver los horarios para tu primera cita.',
    filters: { professionalTypes: [...psychologyTypes], modality: 'ONLINE' },
    guidance: [
      { title: 'Prepara un espacio para ti', text: 'Para una sesión por videollamada necesitas conexión a internet y un lugar tranquilo donde puedas hablar con privacidad. Consulta con el/la psicólogo/a cómo será la primera sesión.' },
      { title: 'Elige con información clara', text: 'Consulta su formación y las áreas en las que trabaja. Puedes preguntarle cómo serán las sesiones y comentar lo que necesitas para valorar juntos si la terapia online encaja contigo.' },
    ],
    questions: [
      { question: '¿Cómo es la primera sesión de terapia online?', answer: 'Es un espacio para hablar de lo que te trae a terapia, conocer cómo trabaja el/la psicólogo/a y resolver tus dudas. No necesitas tener todo claro antes de empezar.' },
      { question: '¿Cuánto cuesta una sesión?', answer: 'Cada psicólogo/a establece sus tarifas. Puedes consultar los precios y las opciones publicadas en su perfil antes de reservar.' },
      { question: '¿Cómo sé si la terapia online encaja conmigo?', answer: 'Puedes hablar con el/la psicólogo/a sobre tus necesidades, tu privacidad en casa y tus preferencias. Podrá orientarte sobre la modalidad más adecuada para tu situación.' },
    ],
  },
  ansiedad: {
    label: 'Ansiedad', linkLabel: 'Psicólogos/as para la ansiedad',
    path: '/psicologos/ansiedad', title: 'Psicólogos y psicólogas para la ansiedad · HERA',
    heading: 'Encuentra apoyo psicológico para afrontar la ansiedad',
    description: 'Encuentra psicólogos y psicólogas que trabajan la ansiedad. Conoce su enfoque, las modalidades de terapia y sus precios antes de elegir en HERA.',
    introduction: 'Cuando las preocupaciones ocupan demasiado espacio, buscar apoyo puede ser un primer paso. Aquí puedes conocer psicólogos y psicólogas que trabajan la ansiedad y elegir con calma.',
    filters: { professionalTypes: [...psychologyTypes], specialties: ['anxiety'] },
    guidance: [
      { title: 'Empieza por lo que estás viviendo', text: 'No hace falta llegar con una etiqueta o saber explicar todo lo que sientes. Puedes contar qué te preocupa, cuándo aparece y cómo está afectando a tu día a día.' },
      { title: 'Pregunta cómo podéis trabajar juntos', text: 'Consulta la experiencia del/la psicólogo/a con la ansiedad, su enfoque y cómo plantea las sesiones. Entender su propuesta te ayudará a decidir si quieres empezar con esa persona.' },
    ],
    questions: [
      { question: '¿Necesito un diagnóstico para buscar apoyo?', answer: 'No necesitas tener un diagnóstico para consultar. Puedes pedir ayuda por lo que estás sintiendo y hablar con el/la psicólogo/a sobre tu situación.' },
      { question: '¿Puedo elegir terapia online o presencial?', answer: 'Depende de las modalidades que ofrezca cada psicólogo/a. En los perfiles puedes comprobarlas y consultar cuál encaja con tus necesidades.' },
      { question: '¿Cuántas sesiones necesitaré?', answer: 'No hay una cifra que sirva para todas las personas. El/la psicólogo/a podrá hablar contigo sobre objetivos, frecuencia y evolución después de conocer tu situación.' },
    ],
  },
  autoestima: {
    label: 'Autoestima', linkLabel: 'Psicólogos/as para la autoestima',
    path: '/psicologos/autoestima', title: 'Psicólogos y psicólogas para trabajar la autoestima · HERA',
    heading: 'Trabaja tu autoestima con apoyo psicológico',
    description: 'Conoce psicólogos y psicólogas que trabajan la autoestima. Consulta su experiencia, enfoque y precios para encontrar apoyo psicológico en HERA.',
    introduction: 'La forma en que te hablas y te valoras merece atención. Encuentra un espacio para explorar lo que necesitas con psicólogos y psicólogas que trabajan la autoestima.',
    filters: { professionalTypes: [...psychologyTypes], specialties: ['self-esteem'] },
    guidance: [
      { title: 'Habla de lo que te cuesta', text: 'La comparación, la autoexigencia o la dificultad para poner límites pueden ser temas que quieras llevar a consulta. Tú puedes empezar por aquello que más te está pesando.' },
      { title: 'Busca una forma de trabajar que entiendas', text: 'Lee la presentación del/la psicólogo/a y consulta cómo aborda la autoestima. Puedes preguntar cómo se acuerdan los objetivos y qué espacio tendrás para compartir tus dudas.' },
    ],
    questions: [
      { question: '¿Qué puedo trabajar sobre mi autoestima en terapia?', answer: 'Puedes explorar cómo te valoras, las expectativas que tienes sobre ti y cómo te relacionas con otras personas. Los objetivos se acuerdan a partir de tu situación.' },
      { question: '¿Y si no sé por dónde empezar?', answer: 'Puedes empezar contando una situación reciente o algo que te gustaría cambiar. No necesitas llevar un discurso preparado.' },
      { question: '¿Cómo elijo un/a psicólogo/a para trabajar la autoestima?', answer: 'Consulta las áreas que trabaja, su formación y su enfoque. Revisa también modalidad y precio, y plantea las dudas que necesites antes de decidir.' },
    ],
  },
  depresion: {
    label: 'Depresión', linkLabel: 'Psicólogos/as para la depresión',
    path: '/psicologos/depresion', title: 'Psicólogos y psicólogas para la depresión · HERA',
    heading: 'Encuentra apoyo psicológico para la depresión',
    description: 'Compara psicólogos y psicólogas que trabajan con depresión. Consulta su experiencia, precios y horarios para elegir con quién hablar en HERA.',
    introduction: 'Si últimamente te cuesta hacer cosas que antes disfrutabas, quizá quieras hablarlo con alguien. Aquí puedes conocer a profesionales que trabajan con depresión y ver cómo sería pedir una primera cita.',
    filters: { professionalTypes: [...psychologyTypes], specialties: ['depression'] },
    guidance: [
      { title: 'Cuenta cómo es un día para ti', text: 'Una mañana que te costó empezar o un plan que dejaste de hacer pueden servir para abrir la conversación. Puedes empezar por el cambio que más te preocupa.' },
      { title: 'Elige una cita que puedas sostener', text: 'Revisa el horario, la modalidad y el precio en la ficha. Si desplazarte te resulta difícil, comprueba qué profesionales ofrecen videollamada.' },
    ],
    questions: [
      { question: '¿Puedo pedir cita si tengo dudas sobre lo que me pasa?', answer: 'Sí. Puedes contar que te sientes sin ánimo o que has notado cambios en tu rutina. El profesional puede explorar contigo qué está pasando y qué apoyo buscas.' },
      { question: '¿Cómo puedo explicar lo que siento si me cuesta hablar?', answer: 'Puedes llevar una nota con algo que te gustaría recuperar, como disfrutar de una afición o volver a quedar con alguien. También puedes empezar diciendo que te cuesta encontrar las palabras.' },
      { question: '¿Dónde puedo ver el coste de las sesiones?', answer: 'Cada perfil muestra los servicios y tarifas que publica el profesional. Abre la ficha para consultar el precio y la duración de la opción que te interesa.' },
    ],
  },
  duelo: {
    label: 'Duelo', linkLabel: 'Psicólogos/as para el duelo',
    path: '/psicologos/duelo', title: 'Psicólogos y psicólogas para el duelo · HERA',
    heading: 'Encuentra acompañamiento psicológico en el duelo',
    description: 'Conoce a psicólogos y psicólogas que acompañan procesos de duelo. Explora sus perfiles, modalidades de consulta y tarifas en HERA.',
    introduction: 'Después de una pérdida, puede que eches de menos un lugar donde hablar de esa persona o de cómo ha cambiado tu vida. Aquí puedes elegir con quién tener esa conversación.',
    filters: { professionalTypes: [...psychologyTypes], specialties: ['grief'] },
    guidance: [
      { title: 'Deja espacio para lo que echas de menos', text: 'Un recuerdo, una fecha señalada o algo cotidiano que ahora haces a solas pueden ser un punto de partida. Tú decides qué parte de la pérdida quieres compartir.' },
      { title: 'Pregunta por su experiencia en duelo', text: 'Puedes leer la presentación de cada profesional y preguntarle si ha acompañado pérdidas parecidas a la tuya. También puedes explicar qué tipo de apoyo te gustaría recibir.' },
    ],
    questions: [
      { question: '¿Puedo consultar por una pérdida que ocurrió hace años?', answer: 'Sí. Puedes pedir una cita para hablar de cómo vives esa pérdida hoy, también si ha cobrado importancia de nuevo con un aniversario o un cambio familiar.' },
      { question: '¿Y si lo que más necesito es hablar de la persona que he perdido?', answer: 'Puedes decirlo al empezar. Quizá quieras compartir un recuerdo, hablar de vuestro vínculo o explicar qué te gustaría que otras personas entendieran de tu duelo.' },
      { question: '¿Cómo encuentro acompañamiento en duelo por videollamada?', answer: 'Busca la modalidad online en los perfiles de esta selección. En la ficha puedes consultar el servicio y sus horarios antes de reservar.' },
    ],
  },
  trauma: {
    label: 'Trauma', linkLabel: 'Psicólogos/as para el trauma',
    path: '/psicologos/trauma', title: 'Psicólogos y psicólogas para el trauma · HERA',
    heading: 'Encuentra apoyo psicológico para trabajar el trauma',
    description: 'Encuentra psicólogos y psicólogas que trabajan con trauma. Consulta su formación, su forma de trabajar y las opciones de cita disponibles en HERA.',
    introduction: 'Si una experiencia difícil sigue pesando en tu día a día, puedes buscar a alguien con quien hablar a tu ritmo. Explora la formación y el enfoque de cada profesional antes de elegir.',
    filters: { professionalTypes: [...psychologyTypes], specialties: ['trauma'] },
    guidance: [
      { title: 'Pregunta cómo será la primera conversación', text: 'Quizá quieras saber qué te preguntará el profesional, cómo acordaréis los objetivos o qué puedes hacer si necesitas una pausa. Puedes plantear esas dudas al empezar.' },
      { title: 'Consulta su formación y su enfoque', text: 'En la ficha puedes leer la presentación y la formación que comparte cada profesional. Si menciona una técnica que desconoces, puedes preguntarle en qué consiste y por qué la propondría en tu situación.' },
    ],
    questions: [
      { question: '¿Tengo que contar lo que ocurrió en la primera cita?', answer: 'Puedes empezar por cómo te encuentras hoy y decir qué prefieres dejar para otro momento. También puedes dedicar parte de la cita a conocer al profesional y su forma de trabajar.' },
      { question: '¿Puedo buscar ayuda aunque me cueste llamar trauma a lo que viví?', answer: 'Sí. Puedes describir con tus propias palabras aquello que te preocupa o que te gustaría cambiar. La primera conversación te permite plantear esas dudas.' },
      { question: '¿Cómo preparo una primera sesión online sobre una experiencia difícil?', answer: 'Elige un lugar donde tengas intimidad. Al empezar, puedes acordar con el profesional cómo pedir una pausa y cómo retomar la conversación si se corta la conexión.' },
    ],
  },
  madrid: {
    label: 'Madrid', linkLabel: 'Psicólogos/as en Madrid',
    path: '/psicologos/madrid', title: 'Psicólogos y psicólogas en Madrid · HERA',
    heading: 'Psicólogos y psicólogas en Madrid',
    description: 'Encuentra profesionales de la psicología que atienden en una consulta de Madrid o trabajan online desde la ciudad. Compara modalidades, enfoques y precios.',
    introduction: 'Aquí encontrarás profesionales que pasan consulta en Madrid y otros que trabajan online desde la ciudad. En cada tarjeta puedes ver cómo atienden y cuánto cuesta una sesión.',
    filters: { professionalTypes: [...psychologyTypes], city: 'madrid' },
    guidance: [
      { title: 'Si prefieres acudir a consulta', text: 'Busca la indicación «Presencial» y abre el perfil para ver la dirección. Antes de reservar, comprueba que la ubicación y el horario te encajan.' },
      { title: 'Si prefieres una videollamada', text: 'Puedes elegir un profesional que trabaja desde Madrid aunque tú estés en otro lugar. Consulta su enfoque y elige una sesión online al reservar.' },
    ],
    questions: [
      { question: '¿Todos los profesionales tienen consulta presencial en Madrid?', answer: 'Algunos atienden exclusivamente online en Madrid. En las tarjetas verás qué modalidades ofrece cada profesional en la ciudad.' },
      { question: '¿Qué precio aparece en cada tarjeta?', answer: 'Verás el precio de las sesiones disponibles para la modalidad indicada. Si hay varias tarifas, se muestra la más baja y puedes ver el detalle en el perfil.' },
    ],
  },
  barcelona: {
    label: 'Barcelona', linkLabel: 'Psicólogos/as en Barcelona',
    path: '/psicologos/barcelona', title: 'Psicólogos y psicólogas en Barcelona · HERA',
    heading: 'Encuentra psicólogos y psicólogas en Barcelona para empezar con calma',
    description: 'Encuentra psicólogos y psicólogas con consulta presencial en Barcelona. Conoce su enfoque, consulta sus precios y elige con quién dar el primer paso en HERA.',
    introduction: 'Si buscas terapia presencial en Barcelona, aquí puedes conocer psicólogos y psicólogas con consulta en la ciudad. Revisa su forma de trabajar, su ubicación y sus precios antes de elegir con quién empezar.',
    filters: { professionalTypes: [...psychologyTypes], modality: 'IN_PERSON', city: 'barcelona' },
    guidance: [
      { title: 'Encuentra una consulta que encaje contigo', text: 'Consulta la dirección del perfil y valora cómo llegar desde casa o el trabajo. Elegir una ubicación en Barcelona a la que puedas acudir con comodidad puede ayudarte a organizar las sesiones.' },
      { title: 'Conoce a tu psicólogo/a antes de empezar', text: 'Revisa su formación, las áreas que trabaja y sus tarifas de atención presencial. Puedes plantearle tus dudas sobre la primera sesión y la frecuencia de las visitas antes de reservar.' },
    ],
    questions: [
      { question: '¿Estos psicólogos/as atienden presencialmente en Barcelona?', answer: 'Los perfiles de esta página tienen atención presencial publicada y una dirección de consulta en Barcelona ciudad. Puedes consultar la ubicación en cada perfil y confirmar los detalles antes de acudir.' },
      { question: '¿Cuánto cuesta una sesión presencial en Barcelona?', answer: 'Cada profesional establece sus tarifas. Las tarjetas de esta página muestran el precio de sus opciones presenciales publicadas; en el perfil puedes consultar los servicios y la duración de cada sesión.' },
      { question: '¿Puedo ver otros especialistas o elegir terapia online?', answer: 'Sí. Puedes entrar en el directorio completo para explorar otros especialistas y modalidades, o visitar nuestra página de psicólogos/as online. Si necesitas orientación para empezar, también puedes hacer el cuestionario de HERA.' },
    ],
  },
  cataluna: {
    label: 'Cataluña', linkLabel: 'Psicólogos/as en Cataluña',
    path: '/psicologos/cataluna', title: 'Psicólogos y psicólogas en Cataluña · HERA',
    heading: 'Encuentra psicólogos y psicólogas con consulta presencial en Cataluña',
    description: 'Conoce psicólogos y psicólogas con consulta presencial en Cataluña. Consulta su municipio, enfoque y precios para elegir con quién empezar en HERA.',
    introduction: 'Explora psicólogos y psicólogas con consulta presencial en distintos municipios de Cataluña. En cada perfil puedes comprobar dónde atienden, conocer su forma de trabajar y consultar sus precios.',
    filters: { professionalTypes: [...psychologyTypes], modality: 'IN_PERSON', region: 'cataluna' },
    guidance: [
      { title: 'Elige también por la ubicación', text: 'Cataluña abarca municipios y distancias muy diferentes. Mira la ciudad de cada tarjeta y la dirección del perfil para valorar si puedes desplazarte con comodidad y mantener la frecuencia de las sesiones.' },
      { title: 'Encuentra una forma de trabajar que encaje contigo', text: 'Además de la ubicación, revisa las áreas que trabaja cada psicólogo/a, su enfoque y las tarifas presenciales. Si el desplazamiento no encaja contigo, puedes explorar la terapia online desde el directorio.' },
    ],
    questions: [
      { question: '¿Dónde están las consultas de estos psicólogos/as?', answer: 'Los perfiles de esta página tienen atención presencial publicada en municipios de Cataluña. La ciudad aparece en cada tarjeta y puedes consultar la dirección en el perfil. No todos los profesionales estarán cerca de tu ubicación.' },
      { question: '¿Puedo buscar solo en Barcelona ciudad?', answer: 'Sí. La página de psicólogos/as en Barcelona reúne las consultas de ese municipio. Esta selección es más amplia e incluye profesionales de otros municipios de Cataluña.' },
      { question: '¿Puedo ver otros especialistas o hacer el cuestionario?', answer: 'Sí. El directorio completo permite explorar otros especialistas y modalidades. También puedes hacer el cuestionario de HERA si necesitas orientación para empezar.' },
    ],
  },
};
export const topicForPath = (path: string): PsychologyTopic | undefined =>
  (Object.keys(psychologyPages) as PsychologyTopic[]).find(key => psychologyPages[key].path === path);
export const psychologyPageForTopic = (topic?: PsychologyTopic): PsychologyPage =>
  topic && Object.prototype.hasOwnProperty.call(psychologyPages, topic) ? psychologyPages[topic] : psychologyPages.online;

export const topicForSpecialty = (specialty: string) =>
  (Object.keys(psychologyPages) as PsychologyTopic[]).find((key): key is Exclude<PsychologyTopic, 'online'> =>
    key !== 'online' && Boolean(psychologyPages[key].filters.specialties?.some(value => value === specialty)));
export function directoryHref(filters: PublicSpecialistDirectoryFilters = {}): string {
  const params = buildPublicDirectoryQueryParams(filters);
  return `/especialistas${params.size ? `?${params}` : ''}`;
}
export const directoryMetadata = {
  title: 'Directorio de psicólogos y especialistas en salud mental · HERA',
  description: 'Compara profesionales verificados por especialidad, modalidad y precio. Consulta su formación y sus servicios para elegir con quién reservar tu primera cita.',
  canonicalPath: '/especialistas',
};
export function profileMetadata(profile: {
  name: string; professionalType?: string | null; professionalTypeLabel?: string;
  specializations?: string[]; offersOnline?: boolean; offersInPerson?: boolean;
}) {
  const category = profile.professionalType === 'PSYCHOLOGIST_HEALTH' ? 'Psicología sanitaria'
    : profile.professionalType === 'PSYCHOLOGIST_CLINICAL' ? 'Psicología clínica'
      : profile.professionalTypeLabel || 'Profesional de salud mental';
  const areas = profile.specializations?.slice(0, 2).map(value => PROFESSIONAL_SPECIALTY_OPTIONS.find(option => option.value === value)?.label || value).join(' y ');
  const modality = [profile.offersOnline && 'online', profile.offersInPerson && 'presenciales'].filter(Boolean).join(' y ');
  return {
    title: `${profile.name} | ${category} · HERA`,
    description: `Conoce a ${profile.name}: ${category.toLowerCase()}${areas ? `, con atención en ${areas}` : ''}.${modality ? ` Sesiones ${modality}.` : ''} Consulta su enfoque y precios en HERA.`,
  };
}

export const buildPublicDirectoryQueryParams = (
  filters?: PublicSpecialistDirectoryFilters
): URLSearchParams => {
  const params = new URLSearchParams();
  if (filters?.city) params.append('city', filters.city);
  if (filters?.region) params.append('region', filters.region);
  if (filters?.language) params.append('language', filters.language);
  const query = filters?.q?.trim();

  if (query && query.length >= 2) params.append('q', query);
  if (filters?.professionalTypes?.length) params.set('professionalTypes', filters.professionalTypes.join(','));
  if (filters?.professionalType) params.append('professionalType', filters.professionalType);
  if (filters?.modality) params.append('modality', filters.modality);
  filters?.specialties?.forEach((specialty) => params.append('specialty', specialty));
  filters?.approaches?.forEach((approach) => params.append('approach', approach));
  if (filters?.minRating !== undefined) params.append('minRating', filters.minRating.toString());
  if (filters?.maxPrice !== undefined) params.append('maxPrice', filters.maxPrice.toString());
  if (filters?.minExperienceYears !== undefined) params.append('minExperienceYears', String(filters.minExperienceYears));
  if (filters?.minAge !== undefined) params.append('minAge', String(filters.minAge));
  if (filters?.maxAge !== undefined) params.append('maxAge', String(filters.maxAge));
  if (filters?.sort && filters.sort !== 'RECENT') params.append('sort', filters.sort);
  if (filters?.page && filters.page > 1) params.append('page', filters.page.toString());

  return params;
};

export const landingEditorial = {
  headingStart: 'Encuentra tu ', headingEmphasis: 'psicólogo/a', headingEnd: ' online o presencial',
  introduction: 'Encuentra terapia online o presencial. Compara perfiles verificados, especialidades y precios para elegir con quién empezar.',
  profilesHeading: 'Elige psicólogo/a con información clara',
  profilesIntroduction: 'Conoce la experiencia y el enfoque de cada perfil. Consulta qué temas aborda en terapia, cómo son sus sesiones y cuánto cuestan antes de decidir.',
};

// Shared by the directory screen and its first HTTP response.
export const directoryPresentationCopy = {
  heading: 'Encuentra psicólogo/a a tu ritmo',
  introduction: 'Explora psicólogos, psicólogas y otros profesionales con perfiles verificados. Compara especialidades, modalidades y precios antes de elegir.',
};
