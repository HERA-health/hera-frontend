import { fixedAmount } from './agreementShare';
import { ReferralPagination } from '../referrals/ReferralControls';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { WorkflowButton as Button, WorkflowHeader, WorkflowDetailHeader, WorkflowHeading, WorkflowFigures, WorkflowNotice, WorkflowEmpty, WorkflowBadge, WorkflowHint, workflow } from '../referrals/WorkflowUI';
import { getErrorMessage } from '../../constants/errors';
import * as service from '../../services/collaborationService';
import { openPrivateDocument } from '../../utils/openPrivateDocument';
import { formatMadridDateKey } from '../../utils/madridTime';
import { ReferralCard as Card, ReferralText as Text, ReferralField as Field, dateTime, money, styles } from '../referrals/ReferralElements';
import { CollaborationTransferForm } from './CollaborationTransferForm';
import { type CollaborationRun } from './CollaborationAgreement';
import { CollaborationInvoiceForm } from './CollaborationInvoiceForm';

const periodLabel = { OPEN: 'Preliminar', SUBMITTED: 'Pendiente de aceptación', DISPUTED: 'Con discrepancia', CLOSED: 'Liquidada · cerrada por ambos' };
const invoiceLabel = { UPLOADING: 'Subida pendiente', READY: 'Pendiente de revisión', FAILED: 'Subida fallida', ACCEPTED: 'Factura aceptada', CORRECTION_REQUESTED: 'Corrección solicitada' };
const transferLabel = { DECLARED: 'Declarada · recepción pendiente', CONFIRMED: 'Recepción confirmada', DISPUTED: 'Recepción en discrepancia', WITHDRAWN: 'Declaración retirada' };
const transferBlockMessage = {
  PENDING_ADJUSTMENTS: 'Hay ajustes negativos pendientes que afectan a las facturas aceptadas. Quien atendió al paciente debe presentar la liquidación y quien lo derivó debe cerrarla. Después, revisad si hace falta una factura rectificada.',
  INVOICE_CORRECTION_REQUIRED: 'Los ajustes cerrados han reducido la base que respaldaba las facturas aceptadas. Quien derivó al paciente debe adjuntar la factura rectificada. Quien lo atendió debe revisarla y aceptarla.',
  INVOICE_REVIEW_PENDING: 'Hay una nueva versión de una factura aceptada. Quien derivó al paciente debe completar la subida o la corrección. Quien lo atendió debe aceptar el documento actualizado.',
};
function PeriodDetail({ collaboration, id, busy, run, onBack, onSelect, onBilling }: { onBilling?: (month: string, periodId: string) => void; collaboration: service.Collaboration; id: string; busy: boolean; run: CollaborationRun; onBack: () => void; onSelect: (id: string) => void }) {
  const [detail, setDetail] = useState<service.CollaborationPeriodDetail | null>(null); const [page, setPage] = useState(0); const [error, setError] = useState(''); const [loading, setLoading] = useState(true); const [reason, setReason] = useState(''); const [uploading, setUploading] = useState(false); const [issuing, setIssuing] = useState(false);
  const [invoiceDetail, setInvoiceDetail] = useState<(service.CollaborationInvoice & { fiscal: service.CollaborationFiscalMetadata }) | null>(null);
  const generation = useRef(0); const originPays=!!detail?.groupKey?.startsWith('A:');
  const isOrigin = (collaboration.role === 'ORIGIN') !== originPays;
  const payee = originPays ? collaboration.recipient : collaboration.origin;
  const payer = originPays ? collaboration.origin : collaboration.recipient;
  const load = useCallback(async () => { const current = ++generation.current; setLoading(true); setError(''); try { const data = await service.getPeriod(collaboration.id, id, page); if (current === generation.current) setDetail(data); } catch (err) { if (current === generation.current) setError(getErrorMessage(err, 'No se pudo consultar la liquidación.')); } finally { if (current === generation.current) setLoading(false); } }, [collaboration.id, id, page]);
  useEffect(() => { void load(); return () => { generation.current++; }; }, [load]);
  const mutate = async (action: service.FinanceAction) => {
    if (await run(action, key => service.decideFinance(collaboration.id, action, key))) { setReason(''); setInvoiceDetail(null); }
    await load();
  };
  const latestAccepted = detail?.invoices.find(invoice => invoice.status === 'ACCEPTED');
  const nextStep = detail?.status === 'SUBMITTED'
    ? (isOrigin ? 'Revisa los importes y acepta la liquidación o indica qué debe corregirse.' : 'Tu colaborador tiene la liquidación pendiente de revisión.')
    : detail?.status !== 'CLOSED'
      ? (isOrigin ? 'Puedes consultar el desglose mientras tu colaborador prepara la liquidación.' : 'Revisa los importes y presenta la liquidación a tu colaborador.')
      : !detail.invoices.length
        ? (isOrigin ? 'La liquidación está cerrada. Ya puedes emitir la factura para tu colaborador.' : 'La liquidación está cerrada. Tu colaborador puede preparar la factura.')
        : 'Consulta la factura y su estado de revisión. Los pagos y cobros registrados aparecen junto a ella.';
  const reservedCents = detail?.invoices.reduce((total, invoice) => total + invoice.transfers.reduce((reserved, transfer) => reserved + (transfer.status === 'WITHDRAWN' ? 0 : transfer.amountCents), 0), 0) ?? 0;
  const availableCents = Math.max(0, Math.min((latestAccepted?.payableCents ?? 0) - reservedCents, detail?.transferBalance?.availableToDeclareCents ?? 0));
  if ((uploading || issuing) && detail) return <CollaborationInvoiceForm generate={issuing} collaboration={collaboration} period={detail} busy={busy} run={run} onCancel={() => { setUploading(false); setIssuing(false); }} onDone={async () => { setUploading(false); setIssuing(false); await load(); }} />;
  return <>
    <WorkflowDetailHeader secondary backLabel="Volver a liquidaciones" onBack={onBack}
      title={detail ? 'Liquidación · ' + formatMadridDateKey(detail.month + '-01', { month: 'long', year: 'numeric' }) : 'Liquidación'}
      refresh={{ onPress: () => void load(), loading, disabled: busy, label: 'Actualizar liquidación' }} />
    {error ? <Text error>{error}</Text> : null}
    {detail ? <><Card>
      <View style={workflow.footer}>
        <WorkflowHeading icon="wallet-outline" title={money(detail.amountCents)} subtitle={payer.name + ' paga a ' + payee.name} />
        <WorkflowBadge label={periodLabel[detail.status]} tone={detail.status === 'CLOSED' ? 'success' : 'pending'} />
      </View>
      {detail.sessions !== undefined && <WorkflowFigures items={[
        { label: 'Sesiones', value: String(detail.sessions) },
        ...(detail.recognizedBaseCents != null ? [
          { label: 'Base repartida', value: money(detail.recognizedBaseCents) },
          { label: 'Por atención', value: money(detail.recipientCents ?? 0) },
        ] : []),
      ]} />}
      <WorkflowNotice>{nextStep}</WorkflowNotice>
      <WorkflowHint>{detail.groupKey && !detail.groupKey.endsWith('MONTHLY') ? 'Liquidación por sesión.' : 'Periodo mensual de Madrid.'} Los ajustes de un periodo cerrado se registran en el siguiente periodo abierto.</WorkflowHint>
      <View style={workflow.actions}>
        {onBilling && <Button glyph="receipt-outline" variant="secondary" onPress={() => onBilling(detail.month, detail.id)}>Ver en Facturación</Button>}
        <Button glyph="download-outline" variant="outline" disabled={busy || loading || !!error}
          onPress={() => void run({ action: 'DOWNLOAD_SETTLEMENT', periodId: id }, async () =>
            openPrivateDocument(await service.downloadSettlement(collaboration.id, id), `settlement-${id}`, `liquidacion-${detail.month}.pdf`, 'application/pdf'))}>
          Descargar liquidación PDF
        </Button>
      </View>
      <WorkflowHint>Resumen generado por HERA con todos los movimientos. No sustituye la factura de {payee.name} a {payer.name}.{detail.status !== 'CLOSED' ? ' Se descargará como documento provisional.' : ''}</WorkflowHint>
      {detail.discrepancy && <WorkflowNotice icon="alert-circle-outline">Discrepancia: {detail.discrepancy}</WorkflowNotice>}
      {detail.transferBalance ? <>
        <WorkflowHeading title="Pagos de facturas aceptadas" icon="swap-horizontal-outline" />
        <WorkflowFigures items={[
          {label:'Disponible para transferir', value: money(detail.transferBalance.balanceCents)},
          {label:'Recepción confirmada', value: money(detail.transferBalance.confirmedReceivedCents)},
          {label:'Pendiente de confirmación', value: money(detail.transferBalance.pendingDeclaredCents)},
          {label:'Puedes registrar', value: money(detail.transferBalance.availableToDeclareCents)},
        ]} />
        <WorkflowHint>Los pagos registrados por quien paga quedan pendientes hasta que quien los recibe confirme la recepción.</WorkflowHint>
        {detail.transferBalance.blockedReason ? <Card>
          <Text title>Revisa los ajustes antes de registrar otro pago</Text>
          <Text>{transferBlockMessage[detail.transferBalance.blockedReason]}</Text>
          <Text>Los documentos y las transferencias anteriores se conservan. La base de colaboración y el total fiscal se revisan por separado.</Text>
          {detail.transferBalance.reviewPeriods.filter(period => period.id !== id).map(period => <Button key={period.id} variant="outline" disabled={busy} onPress={() => onSelect(period.id)}>Revisar periodo {period.month}</Button>)}
        </Card> : null}
        {detail.transferBalance.balanceCents < 0 ? <Text>El importe recibido de más se tendrá en cuenta en los próximos pagos.</Text> : null}
      </> : null}
      {detail.amountCents < 0 ? <Text>Este ajuste se descontará de las próximas liquidaciones.</Text> : null}
      {!isOrigin && ['OPEN', 'DISPUTED'].includes(detail.status) ? <Button loading={busy} onPress={() => void mutate({ action: 'SUBMIT_PERIOD', periodId: id, revision: detail.revision })}>Presentar {money(detail.amountCents)} a {payee.name}</Button> : null}
      {isOrigin && detail.status === 'SUBMITTED' ? <><Button loading={busy} onPress={() => void mutate({ action: 'ACCEPT_PERIOD', periodId: id, revision: detail.revision, amountCents: detail.amountCents })}>Aceptar y cerrar {money(detail.amountCents)}</Button><Field label="Motivo de discrepancia con la liquidación" multiline value={reason} onChangeText={setReason} /><Button variant="outline" disabled={busy || !reason.trim()} onPress={() => void mutate({ action: 'DISPUTE_PERIOD', periodId: id, revision: detail.revision, reason })}>Señalar discrepancia</Button></> : null}
      {isOrigin && detail.status === 'CLOSED' && ((detail.documentable?.baseCents ?? 0) > 0 || detail.invoices.some(invoice => invoice.status === 'ACCEPTED')) ? <><Text>Importe a facturar antes de impuestos: {money(detail.documentable!.baseCents)} · Compensación aplicada: {money(detail.documentable!.offsetCents)}.</Text><View style={workflow.actions}>{!detail.invoices.length ? <Button onPress={() => setIssuing(true)}>Emitir factura en HERA</Button> : null}<Button variant="outline" onPress={() => setUploading(true)}>Adjuntar factura externa o nueva versión</Button></View></> : null}
    </Card>
    {detail.entries.length > 0 && <WorkflowHeading title="Movimientos de la liquidación" icon="list-outline" />}
    {detail.entries.map(entry => (
      <Card key={entry.id}>
        <View style={workflow.footer}>
          <WorkflowHeading title={'Referencia ' + entry.snapshot.attribution.referralId.slice(-8)}
            subtitle={dateTime(entry.createdAt) + (entry.splitHidden ? '' : ' · Sesión ' + entry.snapshot.sessionId.slice(-8))} />
          {!entry.splitHidden && <WorkflowBadge label={entry.snapshot.version?.fixedFeeCents == null
            ? entry.snapshot.originShareBps / 100 + ' % por derivar' : 'Fijo por atención hasta ' + fixedAmount(entry.snapshot.version.fixedFeeCents)} />}
        </View>
        {entry.splitHidden ? <Text>Por atención {money(entry.recipientAmountCents ?? 0)}</Text> : <>
          <WorkflowFigures items={[
            {label: 'Por derivar', detail: collaboration.origin.name, value: money(entry.originAmountCents)},
            ...(entry.recipientAmountCents != null ? [{label: 'Por atención', detail: collaboration.recipient.name, value: money(entry.recipientAmountCents)}] : []),
          ]} />
          {entry.serviceBaseCents != null && <WorkflowHint>Base del servicio · {money(entry.serviceBaseCents)}
            {entry.recipientAmountCents != null && ' · Reparto del movimiento · ' + money(entry.originAmountCents + entry.recipientAmountCents)}
          </WorkflowHint>}
          <Text>{entry.movement ? `${entry.movement.kind === 'REFUND' ? 'Devolución' : entry.movement.kind === 'COLLECTION' ? 'Cobro' : 'Corrección'} · ${entry.movement.reference}`
            : entry.reason === 'HERA_COMMISSION' ? 'Reparto tras aplicar la comisión de HERA' : 'Actualización de asistencia o condiciones de la sesión'}</Text>
        </>}
      </Card>
    ))}
    {page > 0 || detail.hasMore ? <ReferralPagination page={page} hasMore={detail.hasMore} loading={loading || busy} onChange={setPage} /> : null}
    {detail.invoices.map((invoice, index) => <Card key={invoice.id}>
      <WorkflowHeading icon="document-text-outline" title={'Factura ' + invoice.invoiceNumber} subtitle={'Documento fiscal · Versión ' + invoice.number} />
      <View style={workflow.actions}>
        <WorkflowBadge label={invoiceLabel[invoice.status]} tone={invoice.status==='ACCEPTED' ? 'success' : 'pending'} />
        {invoice.id === latestAccepted?.id ? <WorkflowBadge label={detail.invoices.flatMap(item => item.transfers).filter(transfer => transfer.status === 'CONFIRMED').reduce((total, transfer) => total + transfer.amountCents, 0) >= invoice.payableCents ? 'Pagada' : detail.invoices.some(item => item.transfers.some(transfer => transfer.status === 'CONFIRMED')) ? 'Cobro parcial' : 'Pendiente de pago'} /> : null}
      </View>
      <WorkflowFigures items={[
        {label:'Base',value:money(invoice.baseCents)}, {label:'Impuestos',value:money(invoice.taxCents)},
        {label:'Retención',value:money(invoice.withholdingCents)}, {label:'Total del documento',value:money(invoice.payableCents)},
      ]} />
      {invoice.responseReason && <Text>{invoice.responseReason}</Text>}
      {isOrigin && invoice.generatedInHera && ['FAILED', 'UPLOADING'].includes(invoice.status) ? <Button disabled={busy} onPress={() => void run({ action: 'RETRY_ISSUED_INVOICE', invoiceId: invoice.id }, async () => { await service.retryIssuedInvoice(collaboration.id, invoice.id); await load(); })}>Reintentar generación del PDF</Button> : null}<View style={styles.row}><Button variant="outline" disabled={busy} onPress={() => void run({ action: 'VIEW_FISCAL', invoiceId: invoice.id }, async () => setInvoiceDetail(await service.getInvoice(collaboration.id, invoice.id)))}>Revisar datos fiscales</Button>{['READY', 'ACCEPTED', 'CORRECTION_REQUESTED'].includes(invoice.status) ? <Button variant="outline" disabled={busy} onPress={() => void run({ action: 'DOWNLOAD_INVOICE', invoiceId: invoice.id }, async () => openPrivateDocument(await service.downloadInvoice(collaboration.id, invoice.id), invoice.id, invoice.fileName, 'application/pdf'))}>Descargar PDF privado</Button> : null}</View>
      {invoiceDetail?.id === invoice.id ? <><Text>Emisor: {invoiceDetail.fiscal.issuerName} · {invoiceDetail.fiscal.issuerTaxId} · {invoiceDetail.fiscal.issuerAddress}</Text><Text>Destinatario: {invoiceDetail.fiscal.recipientName} · {invoiceDetail.fiscal.recipientTaxId} · {invoiceDetail.fiscal.recipientAddress}</Text><Text>{invoiceDetail.fiscal.concept}</Text><Text>{invoiceDetail.fiscal.taxDescription} · {invoiceDetail.fiscal.withholdingDescription}</Text></> : null}
      {!isOrigin && index === 0 && invoice.status === 'READY' ? <><Button loading={busy} onPress={() => void mutate({ action: 'ACCEPT_INVOICE', invoiceId: invoice.id })}>Aceptar este documento fiscal</Button><Field label="Motivo para pedir corrección" multiline value={reason} onChangeText={setReason} /><Button variant="outline" disabled={busy || !reason.trim()} onPress={() => void mutate({ action: 'CORRECT_INVOICE', invoiceId: invoice.id, reason })}>Pedir documento corregido</Button></> : null}
      {invoice.transfers.map(transfer => <Card key={transfer.id}><Text>{money(transfer.amountCents)} · {transferLabel[transfer.status]}</Text><Text>{dateTime(transfer.transferredAt)} · {transfer.reference}{transfer.responseReason ? ` · ${transfer.responseReason}` : ''}</Text>{['DECLARED', 'DISPUTED'].includes(transfer.status) ? <>{isOrigin ? <Button loading={busy} onPress={() => void mutate({ action: 'CONFIRM_TRANSFER', transferId: transfer.id })}>Confirmo la recepción de {money(transfer.amountCents)}</Button> : null}<Field label={isOrigin ? 'Motivo de discrepancia de recepción' : 'Motivo de retirada de la declaración'} multiline value={reason} onChangeText={setReason} /><Button variant="outline" disabled={busy || !reason.trim()} onPress={() => void mutate({ action: isOrigin ? 'DISPUTE_TRANSFER' : 'WITHDRAW_TRANSFER', transferId: transfer.id, reason })}>{isOrigin ? 'Señalar discrepancia' : 'Retirar declaración para corregirla'}</Button></> : null}</Card>)}
      {invoice.id === latestAccepted?.id ?
        <CollaborationTransferForm collaborationId={collaboration.id} invoiceId={invoice.id} isOrigin={isOrigin}
          availableCents={availableCents} visible={!loading && !error && !detail.transferBalance?.blockedReason && availableCents > 0}
          busy={busy} run={run} onResult={load} /> : null}
    </Card>)}</> : null}</>;
}

export function CollaborationPeriods({ collaboration, busy, run, initialPeriod, onBilling }: { onBilling?: (month: string, periodId: string) => void; initialPeriod?: string; collaboration: service.Collaboration; busy: boolean; run: CollaborationRun }) {
  const [selected, setSelected] = useState(initialPeriod ?? ''); const [page, setPage] = useState(0); const [data, setData] = useState<service.Page<service.CollaborationPeriod>>({ items: [], hasMore: false }); const [error, setError] = useState(''); const [loading, setLoading] = useState(true); const generation = useRef(0);
  const load = useCallback(async () => { if (selected) return; const current = ++generation.current; setLoading(true); setError(''); try { const rows = await service.listPeriods(collaboration.id, page); if (generation.current === current) setData(rows); } catch (err) { if (generation.current === current) setError(getErrorMessage(err, 'No se pudieron cargar las liquidaciones.')); } finally { if (generation.current === current) setLoading(false); } }, [collaboration.id, page, selected]);
  useEffect(() => { void load(); return () => { generation.current++; }; }, [load]);
  if (selected) return <PeriodDetail onBilling={onBilling} key={selected} collaboration={collaboration} id={selected} busy={busy} run={run} onBack={() => setSelected('')} onSelect={setSelected} />;
  return <><WorkflowHeader title="Liquidaciones" subtitle="Consulta cuánto corresponde a cada período, revisa las facturas y registra los pagos y cobros." />{loading ? <ActivityIndicator accessibilityLabel="Cargando liquidaciones" /> : null}{error ? <><Text error>{error}</Text><Button onPress={() => void load()}>Reintentar</Button></> : null}{!loading && !error && !data.items.length ? <WorkflowEmpty icon="wallet-outline" title="Aún no hay liquidaciones" description="Las sesiones que generen reparto aparecerán con la periodicidad que acordasteis." /> : null}{data.items.map(period => <Card key={period.id}><View style={workflow.footer}><View style={{gap:6,flex:1,minWidth:160}}><WorkflowHeading icon="calendar-outline" title={formatMadridDateKey(period.month + '-01',{month:'long',year:'numeric'})} /><WorkflowHint>{period.groupKey && !period.groupKey.endsWith('MONTHLY') ? 'Por sesión' : 'Mensual'} · Versión {period.revision}</WorkflowHint></View><Text title>{money(period.amountCents)}</Text><WorkflowBadge label={periodLabel[period.status]} tone={period.status === 'CLOSED' ? 'success' : 'pending'} /><Button size="small" variant="secondary" glyph="documents-outline" onPress={() => setSelected(period.id)}>Revisar liquidación y documentos</Button></View></Card>)}{!error && (data.hasMore || page > 0) ? <ReferralPagination page={page} hasMore={data.hasMore} loading={loading || busy} onChange={setPage} /> : null}</>;
}
