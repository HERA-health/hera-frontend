import React, { useState } from 'react';
import { View } from 'react-native';
import { decideFinance } from '../../services/collaborationService';
import { getMadridDateKey, parseMadridDateTime } from '../../utils/madridTime';
import { money, ReferralField as Field, ReferralText as Text } from '../referrals/ReferralElements';
import { WorkflowButton as Button, WorkflowDate, workflow } from '../referrals/WorkflowUI';
import { type CollaborationRun, toCents } from './CollaborationAgreement';

type Props = {
  collaborationId: string;
  invoiceId: string;
  isOrigin: boolean;
  availableCents: number;
  busy: boolean;
  run: CollaborationRun;
  onResult: (saved: boolean) => Promise<void>;
  visible?: boolean;
  compact?: boolean;
};

export function CollaborationTransferForm({ collaborationId, invoiceId, isOrigin, availableCents, busy, run, onResult, compact = false, visible = true }: Props) {
  const [amount, setAmount] = useState('');
  const [expectedAvailableCents, setExpectedAvailableCents] = useState(availableCents);
  const balanceChanged = !!amount && expectedAvailableCents !== availableCents;
  const [reference, setReference] = useState('');
  const [day, setDay] = useState(getMadridDateKey);
  const [error, setError] = useState('');
  const save = async () => {
    if (balanceChanged) return;
    const action = isOrigin ? 'RECORD_RECEIPT' : 'DECLARE_TRANSFER';
    setError('');
    const saved = await run({ action, invoiceId, expectedAvailableCents, amount, day, reference }, async key => {
      const date = parseMadridDateTime(day, '00:00');
      if (!date) throw new Error('Revisa la fecha.');
      const amountCents = toCents(amount);
      if (!amountCents || amountCents > availableCents) throw new Error('Indica un importe mayor que cero y de hasta ' + money(availableCents) + '.');
      await decideFinance(collaborationId, { action, invoiceId, expectedAvailableCents, amountCents, transferredAt: date.iso, reference }, key);
      setAmount('');
      setReference('');
    }, setError);
    // Refresh even on failure. The other party may just have recorded this payment.
    await onResult(saved);
  };
  if (!visible) return null;
  return <>
    <Text>{compact
      ? (isOrigin ? 'Registra solo el dinero recibido fuera de HERA.' : 'Registra solo el pago ya realizado fuera de HERA.') + ' Máximo ' + money(availableCents) + '.'
      : 'Pendiente de registrar en esta liquidación: ' + money(availableCents) + '. Los pagos registrados ya están descontados, aunque falte confirmar su recepción.'}</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, alignItems: 'flex-end' }}>
      <View style={{ flexGrow: 1, flexBasis: 185, maxWidth: '100%', minWidth: 0 }}>
        <Field required style={{ minHeight: 54, marginTop: 1 }} editable={!busy} placeholder="Ej. 24,00" label={isOrigin ? 'Importe cobrado (€)' : 'Importe de la transferencia externa (€)'}
          keyboardType="decimal-pad" value={balanceChanged ? '' : amount} onChangeText={value => {
            setExpectedAvailableCents(availableCents);
            setAmount(value);
            setError('');
          }} />
      </View>
      <View style={{ flexGrow: 1, flexBasis: 265, maxWidth: '100%', minWidth: 0 }}>
        <WorkflowDate label="Fecha de la transferencia" value={day} onChangeText={setDay} disabled={busy} />
      </View>
      <View style={{ flexGrow: 1, flexBasis: 250, maxWidth: '100%', minWidth: 0 }}>
        <Field required style={{ minHeight: 54, marginTop: 1 }} editable={!busy} placeholder="Ej. Bizum o referencia bancaria" label="Referencia de la transferencia"
          value={reference} onChangeText={setReference} />
      </View>
    </View>
    {balanceChanged ? <Text error>El saldo ha cambiado. Revisa los pagos registrados y vuelve a indicar el importe solo si es un pago distinto.</Text>
      : error ? <Text error>{error}</Text> : null}
    <View style={workflow.actionEnd}>
      <Button glyph="checkmark-circle-outline" loading={busy} disabled={busy || balanceChanged || !reference.trim() || !amount} onPress={() => void save()}>{compact ? (isOrigin ? 'Guardar cobro' : 'Guardar pago') : (isOrigin ? 'Registrar cobro recibido' : 'Declarar transferencia realizada')}</Button>
    </View>
  </>;
}
