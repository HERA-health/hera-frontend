import type { AppNavigationProp } from '../../constants/types';
import { navigateProfessionalSection as go } from '../../navigation/professionalNavigation';
import { RESOURCES_VISIBLE } from '../../config/resources';
import { SESSION_PAYMENTS_VISIBLE } from '../../config/sessionPayments';

export function assistantDestination(id: string, nav: AppNavigationProp, clinicAvailable: boolean) {
  const destination = (label: string, open: () => void) => ({ label, open });
  const group = id.slice(0, 3);
  if (id === 'INI-01') return destination('Editar perfil', () => go(nav, 'ProfessionalProfile'));
  if (['INI-02','INI-03'].includes(id)) return destination('Abrir Inicio', () => go(nav, 'ProfessionalHome'));
  if (id === 'AYU-03') return destination('Compartir comentarios', () => go(nav, 'ProfessionalHelp', { section: 'feedback' }));
  if (id === 'AYU-06') return destination('Abrir Facturación', () => go(nav, 'ProfessionalBilling'));
  if (['AYU-01','AYU-02','AYU-04','AYU-10','AYU-11'].includes(id)) return destination('Solicitar ayuda', () => go(nav, 'ProfessionalHelp', { section: 'help' }));
  if (id === 'PAC-01' || id === 'PAC-02') return destination('Abrir nuevo paciente', () => go(nav, 'ProfessionalClients', { openCreatePatient: true }));
  if (['FAC-02','SER-10','SER-12','SER-14','SER-15','AGE-02'].includes(id)) return destination('Abrir Mis pacientes', () => go(nav, 'ProfessionalClients'));
  if (id === 'PAC-15') return destination('Ver mi suscripción', () => go(nav, 'ProfessionalSubscription'));
  if (id === 'GOO-07') return destination('Abrir Agenda', () => go(nav, 'ProfessionalSessions'));
  if (id === 'FAC-03') return destination('Revisar datos fiscales', () => go(nav, 'ProfessionalBilling', { initialSection: 'fiscal' }));
  if (['PER-07', 'PER-14', 'RED-07'].includes(id)) return destination('Revisar privacidad', () => go(nav, 'ProfessionalProfile', { initialTab: 'privacy' }));
  if (id === 'PER-10') return destination('Abrir Reseñas', () => go(nav, 'ProfessionalProfile', { initialTab: 'reviews' }));
  if (id === 'PER-12') return null;
  if (id === 'CLI-08') return clinicAvailable ? destination('Abrir Dinero de mi clínica', () => go(nav, 'ProfessionalClinicWorkspace', { section: 'finance' })) : null;
  if (['AGE-01','SER-11'].includes(id)) return destination('Programar cita', () => go(nav, 'ProfessionalSessions', { openCreateSession: true }));
  if (['AGE-07','AGE-09'].includes(id)) return destination('Ajustes de agenda', () => go(nav, 'ProfessionalSessions', { openAgendaSettings: true }));
  if (['CON-11','CON-12','CON-13'].includes(id)) return destination('Abrir Cuenta', () => go(nav, 'ProfessionalProfile', { initialTab: 'account' }));
  if (group === 'SUS' && ['SUS-07','SUS-08','SUS-09'].includes(id)) return RESOURCES_VISIBLE ? destination('Abrir recursos', () => go(nav, 'ResourceLibrary')) : null;
  switch (group) {
    case 'PAC': case 'EXP': case 'CON': return destination('Abrir Mis pacientes', () => go(nav, 'ProfessionalClients'));
    case 'DIS': return destination('Abrir Disponibilidad', () => go(nav, 'ProfessionalAvailability'));
    case 'SER': return destination('Abrir Servicios y bonos', () => go(nav, 'ProfessionalTariffs'));
    case 'AGE': return destination('Abrir Agenda', () => go(nav, 'ProfessionalSessions'));
    case 'GOO': return destination('Configurar Google', () => go(nav, 'ProfessionalProfile', { initialTab: 'google' }));
    case 'PER': return destination('Editar perfil', () => go(nav, 'ProfessionalProfile'));
    case 'FAC': return destination('Abrir Facturación', () => go(nav, 'ProfessionalBilling'));
    case 'EST': return destination('Abrir Estadísticas', () => go(nav, 'ProfessionalDashboard'));
    case 'COB': return SESSION_PAYMENTS_VISIBLE ? destination('Abrir Cobros', () => go(nav, 'ProfessionalPayments')) : destination('Solicitar ayuda', () => go(nav, 'ProfessionalHelp', { section: 'help' }));
    case 'SUS': return destination('Ver mi suscripción', () => go(nav, 'ProfessionalSubscription'));
    case 'COM': return destination('Abrir Comisiones HERA', () => nav.navigate('HeraCommissions'));
    case 'RED': return id === 'RED-06' || Number(id.slice(4)) >= 8 ? destination('Abrir Colaboradores', () => nav.navigate('Collaborations')) : destination('Abrir Derivaciones', () => nav.navigate('Referrals'));
    case 'CLI': return clinicAvailable ? destination('Abrir Mi clínica', () => go(nav, 'ProfessionalClinicWorkspace')) : null;
    default: return null;
  }
}
