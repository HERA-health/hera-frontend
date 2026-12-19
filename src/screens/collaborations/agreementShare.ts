export const fixedAmount = (cents: number) => (cents / 100).toFixed(2).replace('.', ',') + ' €';

export const fixedLimit = 'Si el importe disponible es inferior al fijo, quien atiende conserva todo el disponible. Quien deriva no aporta la diferencia.';

export function agreementShare(terms: { originShareBps: number; fixedFeeCents?: number | null }) {
  return terms.fixedFeeCents == null
    ? terms.originShareBps / 100 + ' % por derivación · ' + (10000 - terms.originShareBps) / 100 + ' % por atención'
    : 'Hasta ' + fixedAmount(terms.fixedFeeCents) + ' por atención · Resto para quien deriva';
}
