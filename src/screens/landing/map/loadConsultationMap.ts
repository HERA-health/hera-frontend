export function loadConsultationMap() {
  const module = import('./ConsultationMap');
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Se ha agotado el tiempo de carga del mapa.')), 30_000);
  });
  return Promise.race([module, timeout]).finally(() => clearTimeout(timer));
}
