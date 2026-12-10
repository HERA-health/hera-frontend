export const patientOriginLabel = (origin?: string) => {
  if (origin === 'HERA_DIRECTORY') return 'Directorio HERA';
  if (origin === 'PROFESSIONAL_REFERRAL') return 'Recibido por derivación';
  if (origin === 'COLLABORATION') return 'Recibido por colaborador';
  if (origin === 'SPECIALIST_OWN' || origin === 'SPECIALIST_INVITED') return 'Cartera propia';
  return 'Procedencia pendiente';
};
