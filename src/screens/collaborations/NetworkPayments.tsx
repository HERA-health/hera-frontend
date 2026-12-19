import React, { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import type { NetworkPaymentsSummary } from '../../services/professionalNetworkService';
import { formatMadridDateKey } from '../../utils/madridTime';
import { money, ReferralCard as Card, ReferralText as Text } from '../referrals/ReferralElements';
import { WorkflowButton as Button, WorkflowHeading, WorkflowHint, WorkflowSelect, workflow } from '../referrals/WorkflowUI';
import type { CollaborationRun } from './CollaborationAgreement';
import { CollaborationTransferForm } from './CollaborationTransferForm';

type Props = {
  collaborationId: string;
  isOrigin: boolean;
  payments: NetworkPaymentsSummary;
  agreementLabel?: string;
  busy: boolean;
  run: CollaborationRun;
  onRefresh: () => Promise<void>;
  onReview: (periodId: string) => void;
};

export function NetworkPayments({ collaborationId, payments, agreementLabel, isOrigin, busy, run, onRefresh, onReview }: Props) {
  const { width } = useWindowDimensions();
  const [selected, setSelected] = useState('');
  const [notice, setNotice] = useState('');
  const { invoices, balanceCents, pendingDeclaredCents, confirmedReceivedCents, blockedReason, reviewPeriodId } = payments;
  const multiple = invoices.length > 1;
  const invoice = invoices.find(item => item.invoiceId === selected);
  const target = invoice ?? (invoices.length === 1 ? invoices[0] : undefined);
  const [editing, setEditing] = useState('');
  const entering = !!target && editing === target.invoiceId && target.availableCents > 0;
  const register = isOrigin ? 'Registrar cobro recibido' : 'Declarar transferencia realizada';
  const review = isOrigin ? 'Revisar pago recibido' : 'Ver pago declarado';
  const invoiceLabel = (item: NetworkPaymentsSummary['invoices'][number]) => {
    const amount = multiple ? money(item.availableCents + item.pendingCents) + ' · ' : '';
    return 'Factura ' + item.invoiceNumber + ' · ' + amount + formatMadridDateKey(item.month + '-01', { month: multiple ? 'short' : 'long', year: 'numeric' });
  };
  const amounts = [
    { label: balanceCents < 0 ? 'A compensar' : isOrigin ? 'Pendiente de cobrar' : 'Pendiente de pagar', amount: Math.abs(balanceCents) },
    { label: 'Por confirmar', amount: pendingDeclaredCents },
    { label: isOrigin ? 'Cobrado' : 'Pago confirmado', amount: confirmedReceivedCents },
  ];

  const actions = target && <View style={[workflow.actions, { width: width >= 820 ? 238 : undefined, justifyContent: 'flex-end' }]}>
    {entering && <Button variant="ghost" size="small" disabled={busy} onPress={() => setEditing('')}>Cancelar</Button>}
    {!entering && target.pendingCents > 0 && <Button disabled={busy} size="small" onPress={() => onReview(target.periodId)}>{review}</Button>}
    {!entering && target.availableCents > 0 && !blockedReason && <Button disabled={busy} size="small"
      variant={target.pendingCents ? 'outline' : 'primary'} onPress={() => { setNotice(''); setEditing(target.invoiceId); }}>
      {register}
    </Button>}
  </View>;

  return <Card>
    <View style={workflow.footer}>
      <WorkflowHeading icon="wallet-outline" title={isOrigin ? 'Tus cobros' : 'Tus pagos'}
        subtitle={agreementLabel ?? (multiple ? 'Total de las facturas aceptadas del acuerdo' : undefined)} />
      {reviewPeriodId && <Button size="small" variant="outline" disabled={busy} onPress={() => onReview(reviewPeriodId)}>
        Revisar liquidación
      </Button>}
    </View>
    <View style={[workflow.footer, { gap: 14 }]}>
      <View style={{ flex: 1, flexBasis: 390, flexDirection: width < 500 ? 'column' : 'row', gap: 10 }}>
        {amounts.map(({ label, amount }) => <View key={label} style={width < 500 ? workflow.footer : { flex: 1, gap: 4 }}>
          <WorkflowHint>{label}</WorkflowHint><Text title>{money(amount)}</Text>
        </View>)}
      </View>
      {!multiple && actions}
    </View>
    {multiple && <View style={[workflow.footer, { alignItems: 'flex-end' }]}>
      <View style={{ flex: 1, flexBasis: 280 }}>
        <WorkflowSelect label="Factura" value={invoice?.invoiceId ?? ''} disabled={busy}
          options={[{ value: '', label: 'Elige una factura' }, ...invoices.map(item => ({ value: item.invoiceId, label: invoiceLabel(item) }))]}
          onSelect={value => { setSelected(value); setEditing(''); setNotice(''); }} />
      </View>
      {actions}
    </View>}
    {target && !multiple && <WorkflowHint>{invoiceLabel(target)}</WorkflowHint>}
    {target && entering && target.pendingCents > 0 && <WorkflowHint>
      Ya hay un pago de {money(target.pendingCents)} por confirmar. Registra aquí solo un pago distinto.
    </WorkflowHint>}
    {notice ? <Text>{notice}</Text> : null}
    {blockedReason ? <WorkflowHint>Hay ajustes o facturas pendientes de revisión. Revisa la liquidación antes de registrar otro pago.</WorkflowHint>
      : reviewPeriodId ? <WorkflowHint>El saldo solo incluye facturas aceptadas. Hay una liquidación o factura pendiente de revisión.</WorkflowHint> : null}
    {target && entering && <CollaborationTransferForm key={target.invoiceId} collaborationId={collaborationId}
      invoiceId={target.invoiceId} isOrigin={isOrigin} availableCents={target.availableCents} busy={busy} run={run}
      compact onResult={async saved => {
        if (saved) {
          setEditing('');
          setNotice(isOrigin ? 'Cobro registrado.' : 'Pago declarado. Tu colaborador debe confirmar la recepción.');
        }
        await onRefresh();
      }} />}
  </Card>;
}
