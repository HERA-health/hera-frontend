import type { AppNavigationProp } from './types';
import { PROFESSIONAL_SHOWCASE_STEP_IDS } from './professionalShowcase';

/** Shared by the professional pages, pricing and their initial HTML. */
export const professionalHeaderLinks = [
  { href: '/software-para-psicologos', label: 'Funcionalidades', route: 'ProfessionalSoftware' },
  { href: '/agenda-para-psicologos', label: 'Agenda', route: 'ProfessionalAgenda' },
  { href: '/gestion-pacientes-psicologos', label: 'Pacientes e historia clínica', route: 'ProfessionalPatients' },
  { href: '/facturacion-para-psicologos', label: 'Facturación', route: 'ProfessionalBillingInfo' },
  { href: '/perfil-en-el-directorio-para-psicologos', label: 'Directorio', route: 'ProfessionalDirectory' },
  { href: '/funcionalidades', label: 'Todas las funcionalidades', route: 'ProfessionalFeatures' },
  { href: '/resenas-para-psicologos', label: 'Reseñas', route: 'ProfessionalReviews' },
  { href: '/ia-para-psicologos', label: 'Asistente HERA', route: 'ProfessionalAssistantInfo' },
  { href: '/derivaciones-entre-psicologos', label: 'Derivaciones y colaboraciones', route: 'ProfessionalReferralsInfo' },
  { href: '/profesionales/recorrido', label: 'HERA por dentro', route: 'ProfessionalShowcase' },
  { href: '/planes', label: 'Planes y precios', route: 'Pricing' },
] as const;

// Keep the patient entry compact. The full catalog belongs on professional pages.
export const patientProfessionalLinks = professionalHeaderLinks.filter(item =>
  item.route !== 'ProfessionalReviews' && item.route !== 'ProfessionalAssistantInfo' && item.route !== 'ProfessionalReferralsInfo',
);

/** Only intercept published fragments. Plain anchors still work without the app. */
export function navigateProfessionalAnchor(navigation: AppNavigationProp, href: string): boolean {
  if (href === '/agenda-para-psicologos#reservas') navigation.navigate('ProfessionalAgenda', { vista: 'reservas' });
  else if (href === '/facturacion-para-psicologos#bonos') navigation.navigate('ProfessionalBillingInfo', { vista: 'bonos' });
  else if (href === '/derivaciones-entre-psicologos#liquidaciones') navigation.navigate('ProfessionalReferralsInfo', { vista: 'liquidaciones' });
  else {
    const step = PROFESSIONAL_SHOWCASE_STEP_IDS.find(id => href === '/profesionales/recorrido#tour-' + id);
    if (!step) return false;
    navigation.navigate('ProfessionalShowcase', { vista: step });
  }
  return true;
}

type Feature = {
  label: string;
  detail: string;
  icon: string;
  href: string;
  status?: 'Con requisitos' | 'Con acuerdo';
  catalogOnly?: boolean;
};

export const featureGroups: readonly { title: string; items: readonly Feature[] }[] = [
  { title: 'Tu perfil', items: [
    { label: 'Directorio', detail: 'Así te encuentran los pacientes', icon: 'search', href: '/perfil-en-el-directorio-para-psicologos' },
    { label: 'Reseñas', detail: 'HERA, Google y otras plataformas', icon: 'star', href: '/resenas-para-psicologos' },
    { label: 'Reservas', detail: 'De tu perfil a la primera cita', icon: 'calendar', href: '/agenda-para-psicologos#reservas' },
  ] },
  { title: 'Tu consulta', items: [
    { label: 'Agenda', detail: 'Citas online y presenciales', icon: 'calendar', href: '/agenda-para-psicologos' },
    { label: 'Pacientes e historia clínica', detail: 'Sesiones, notas y documentos', icon: 'people', href: '/gestion-pacientes-psicologos' },
    { label: 'Asistente HERA', detail: 'Ayuda y borradores con IA', icon: 'sparkles', href: '/ia-para-psicologos', status: 'Con requisitos' },
    { label: 'Documentos y consentimientos', detail: 'Comprueba el estado en la ficha', icon: 'shield-checkmark', href: '/profesionales/recorrido#tour-documents', catalogOnly: true },
    { label: 'Recordatorios y videollamadas', detail: 'Correo y opciones de Google Meet', icon: 'videocam', href: '/agenda-para-psicologos#reservas', catalogOnly: true, status: 'Con requisitos' },
  ] },
  { title: 'Tu gestión', items: [
    { label: 'Facturación', detail: 'Facturas y cobros pendientes', icon: 'receipt', href: '/facturacion-para-psicologos' },
    { label: 'Disponibilidad', detail: 'Horarios y excepciones', icon: 'time', href: '/profesionales/recorrido#tour-availability' },
    { label: 'Estadísticas', detail: 'Sesiones e ingresos por periodo', icon: 'stats-chart', href: '/profesionales/recorrido#tour-statistics' },
    { label: 'Servicios y bonos', detail: 'Tarifas y sesiones de cada paciente', icon: 'pricetag', href: '/facturacion-para-psicologos#bonos', catalogOnly: true },
  ] },
  { title: 'Tu red', items: [
    { label: 'Derivaciones', detail: 'Propuestas y respuestas', icon: 'send', href: '/derivaciones-entre-psicologos', status: 'Con acuerdo' },
    { label: 'Colaboraciones', detail: 'Invita y acuerda condiciones', icon: 'briefcase', href: '/profesionales/recorrido#tour-network' },
    { label: 'Liquidaciones', detail: 'Revisa el reparto entre colegas', icon: 'checkmark-circle', href: '/derivaciones-entre-psicologos#liquidaciones', status: 'Con acuerdo' },
  ] },
];
