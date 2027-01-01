import React, { useState } from 'react';
import { openPrivateDocument } from '../../utils/openPrivateDocument';
import { View, useWindowDimensions } from 'react-native';
import type { NetworkPaymentsSummary } from '../../services/professionalNetworkService';
import { formatMadridDateKey } from '../../utils/madridTime';
import { money, ReferralCard as Card, ReferralText as Text } from '../referrals/ReferralElements';
import { WorkflowButton as Button, WorkflowFigures, WorkflowHeading, WorkflowHint, WorkflowSelect, workflow } from '../referrals/WorkflowUI';
import type { CollaborationRun } from './CollaborationAgreement';
import { CollaborationTransferForm } from './CollaborationTransferForm';

type Props = {
  collaborationId: string;
  isOrigin: boolean;
  partner?:string;
  payments: NetworkPaymentsSummary;
  agreementLabel?: string;
  busy: boolean;
  run: CollaborationRun;
  onRefresh: () => Promise<void>;
  onReview: (periodId: string) => void;
};

export function NetworkPayments({ partner, collaborationId, payments, agreementLabel, isOrigin, busy, run, onRefresh, onReview }: Props) {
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
  const [exportError,setExportError]=useState(false);
  const amounts = [
    ...(payments.generatedCents==null ? [] : [{label:'Generado',amount:payments.generatedCents}]),
    ...(payments.closedBaseCents==null?[]:[{label:'En periodos cerrados',amount:payments.closedBaseCents}]),
    ...(payments.outstandingCents==null ? [] : [{label:payments.outstandingCents<0?'A compensar':'Pendiente de confirmar o pagar',amount:Math.abs(payments.outstandingCents)}]),
    { label: balanceCents < 0 ? 'Saldo a compensar' : isOrigin ? 'Facturado por cobrar' : 'Facturado por pagar', amount: Math.abs(balanceCents) },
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
        subtitle={[partner && (isOrigin ? partner+' te paga' : 'Pagas a '+partner),agreementLabel].filter(Boolean).join(' · ') || undefined} />
      {reviewPeriodId && <Button size="small" variant="outline" disabled={busy} onPress={() => onReview(reviewPeriodId)}>
        Revisar liquidación
      </Button>}
    </View>
    {payments.unbilledBaseCents!=null && payments.unbilledBaseCents!==0 && <WorkflowHint>El pendiente incluye {money(payments.unbilledBaseCents)} de base sin factura aceptada. El total definitivo tendrá en cuenta los impuestos y ajustes de la factura.</WorkflowHint>}
    <WorkflowFigures items={amounts.map(({ label, amount }) => ({ label, value: money(amount) }))} />
    <View style={[workflow.footer, { gap: 14 }]}>
      <Button size="small" variant="outline" glyph="download-outline" onPress={async()=>{
        setExportError(false);
        const csv=['Reparto;Sentido;Concepto;EUR',...amounts.map(item=>[
          collaborationId,isOrigin?'Cobro':'Pago',item.label,(item.amount/100).toFixed(2).replace('.',','),
        ].join(';'))].join('\r\n');
        try {await openPrivateDocument(new TextEncoder().encode('\uFEFF'+csv).buffer,'red','saldo-'+collaborationId+'.csv','text/csv;charset=utf-8');}
        catch {setExportError(true);}
      }}>Exportar saldo</Button>
      {exportError && <Text error>No se pudo exportar el saldo. Vuelve a intentarlo.</Text>}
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
