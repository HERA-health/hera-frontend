import { ParticipantName } from './ProfessionalIdentity';
import { agreementShare } from './agreementShare';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { AppNavigationProp } from '../../constants/types';
import * as service from '../../services/collaborationService';
import {
  ReferralCard as Card,
  ReferralText as Text,
  dateTime,
  money,
  styles,
} from '../referrals/ReferralElements';
import {
  WorkflowButton as Button,
  WorkflowHeading,
  WorkflowHint,
  WorkflowMetric,
  WorkflowSelect,
  workflow,
} from '../referrals/WorkflowUI';
import { useTheme } from '../../contexts/ThemeContext';

export function CollaborationOverview({
  collaboration,
  onTab,
}: {
  collaboration: service.Collaboration;
  onTab: (key: string) => void;
}) {
  const navigation = useNavigation<AppNavigationProp>();
  const { theme } = useTheme();
  const [wide, setWide] = useState(false);
  const [detail, setDetail] = useState<{
    stats: service.NetworkMetrics;
    sessions: service.CollaborationSession[];
    periods: service.CollaborationPeriod[];
  }>();
  const [error, setError] = useState(false),
    [attempt, setAttempt] = useState(0),
    [selected, setSelected] = useState('');
  useEffect(() => {
    let current = true;
    setDetail(undefined);
    setError(false);
    void Promise.all([
      service.getNetworkMetrics({ agreementId: collaboration.id, detail: '1' }),
      service.listSessions(collaboration.id, 0),
      service.listPeriods(collaboration.id, 0),
    ])
      .then(([stats, sessions, periods]) => {
        if (current) {
          setDetail({ stats, sessions: sessions.items, periods: periods.items });
          setSelected(periods.items[0]?.id ?? '');
        }
      })
      .catch(() => {
        if (current) setError(true);
      });
    return () => {
      current = false;
    };
  }, [collaboration.id, attempt]);
  if (error)
    return (
      <Card>
        <Text error>No se pudo cargar el resumen de la colaboración.</Text>
        <Button onPress={() => setAttempt((n) => n + 1)}>Reintentar</Button>
      </Card>
    );
  if (!detail) return <ActivityIndicator accessibilityLabel="Cargando resumen de colaboración" />;
  const totals = detail.stats.totals.find((t) => t.role === collaboration.role);
  const version = collaboration.versions.find(
    (v) =>
      v.status === 'ACCEPTED' &&
      Date.parse(v.validFrom) <= Date.now() &&
      (!v.validUntil || Date.parse(v.validUntil) > Date.now()),
  );
  const selectedPeriod = detail.periods.find((p) => p.id === selected);
  const rowStyle = [workflow.footer, { borderTopWidth: 1, borderColor: theme.borderLight, paddingTop: 9 }];
  const patients = (
    <Card style={wide && { flex: 2 }}>
      <WorkflowHeading title="Pacientes derivados" />
      {detail.stats.cases?.map((c) => (
        <View key={c.referralId} style={rowStyle}>
          <View style={{ flex: 1, minWidth: 150 }}>
            <Text>{c.patientName ? <ParticipantName>{c.patientName}</ParticipantName> : 'Referencia · ' + c.referralId.slice(-8)}</Text>
            <WorkflowHint>
              {dateTime(c.startedAt)} · {c.active ? 'Activa' : 'Finalizada'}
            </WorkflowHint>
          </View>
          <WorkflowHint>
            {c.sessions} {c.sessions === 1 ? 'sesión' : 'sesiones'} · {money(c.generatedCents)} de comisión
          </WorkflowHint>
          <Button
            size="small"
            variant="outline"
            onPress={() => navigation.navigate('Referrals', { id: c.referralId })}
          >
            Ver detalle
          </Button>
        </View>
      ))}
      {!detail.stats.cases?.length && <WorkflowHint>Aún no hay pacientes incorporados.</WorkflowHint>}
      <Button size="small" variant="ghost" style={{ marginTop: 'auto' }} onPress={() => onTab('patients')}>
        Ver todos los pacientes
      </Button>
    </Card>
  );
  const sessions = (
    <Card style={wide && { flex: 2 }}>
      <WorkflowHeading title="Últimas sesiones" />
      {detail.sessions.slice(0, 5).map((s) => (
        <View key={s.id} style={rowStyle}>
          <View style={{ flex: 1, minWidth: 150 }}>
            <Text>{s.patientName ? <ParticipantName>{s.patientName}</ParticipantName> : 'Referencia · ' + s.referralId.slice(-8)}</Text>
            <WorkflowHint>
              {dateTime(s.date)} · Sesión {s.sessionNumber}
            </WorkflowHint>
          </View>
          <Text>{money(s.currentPriceCents ?? s.bookedPriceCents)}</Text>
          <WorkflowHint>{money(s.originAmountCents)} de comisión</WorkflowHint>
        </View>
      ))}
      {!detail.sessions.length && <WorkflowHint>Las citas vinculadas aparecerán aquí.</WorkflowHint>}
      <Button size="small" variant="ghost" style={{ marginTop: 'auto' }} onPress={() => onTab('sessions')}>
        Ver todas las sesiones
      </Button>
    </Card>
  );
  const conditions = (
    <Card style={wide && { flex: 1 }}>
      <WorkflowHeading title="Condiciones vigentes" />
      {version ? (
        <>
          <Text>
            Versión {version.number} ·{' '}
            {collaboration.role === 'ORIGIN' ? <>Tú derivas a <ParticipantName>{collaboration.recipient.name}</ParticipantName></>
              : <><ParticipantName>{collaboration.origin.name}</ParticipantName> deriva y tú atiendes</>}
          </Text>
          <WorkflowHint>
            {agreementShare(version)}
          </WorkflowHint>
          <Text>{version.settlementMode === 'SESSION' ? 'Liquidación por sesión' : 'Liquidación mensual'}</Text>
        </>
      ) : (
        <WorkflowHint>No hay una versión aceptada para estas fechas.</WorkflowHint>
      )}
      <Button size="small" variant="outline" style={{ marginTop: 'auto' }} onPress={() => onTab('agreement')}>
        Ver condiciones
      </Button>
    </Card>
  );
  const settlement = (
    <Card style={wide && { flex: 1 }}>
      <WorkflowHeading title="Liquidación del periodo" />
      {selectedPeriod ? (
        <>
          <WorkflowSelect
            label="Periodo de liquidación"
            value={selected}
            options={detail.periods.map((p) => ({
              value: p.id,
              label: p.month + (p.groupKey && p.groupKey !== 'MONTHLY' ? ' · Sesión ' + p.groupKey.slice(-6) : ' · Mensual'),
            }))}
            onSelect={setSelected}
          />
          <Text>
            {money(selectedPeriod.amountCents)} ·{' '}
            {
              {
                OPEN: 'Abierta',
                SUBMITTED: 'En revisión',
                DISPUTED: 'Con discrepancia',
                CLOSED: 'Liquidada',
              }[selectedPeriod.status]
            }
          </Text>
          <Button
            size="small"
            onPress={() =>
              navigation.navigate('Collaborations', {
                id: collaboration.id,
                tab: 'periods',
                periodId: selected,
              })
            }
          >
            Revisar liquidación
          </Button>
        </>
      ) : (
        <WorkflowHint>Aún no se han generado liquidaciones.</WorkflowHint>
      )}
    </Card>
  );
  return (
    <>
      <View style={styles.row}>
        <WorkflowMetric label="Pacientes incorporados" value={totals?.patients ?? 0} icon="people-outline" />
        <WorkflowMetric label="Sesiones realizadas" value={totals?.sessions ?? 0} icon="calendar-outline" />
        <WorkflowMetric
          label={collaboration.role === 'ORIGIN' ? 'Comisión generada' : 'Importe por atención'}
          value={
            collaboration.role === 'ORIGIN'
              ? money(totals?.generatedCents ?? 0)
              : totals?.recipientCents === null
                ? '—'
                : money(totals?.recipientCents ?? 0)
          }
          icon="wallet-outline"
        />
        <WorkflowMetric
          label="Comisión pendiente de liquidar"
          value={money((totals?.generatedCents ?? 0) - (totals?.settledCents ?? 0))}
          icon="time-outline"
        />
      </View>
      <View onLayout={event => setWide(event.nativeEvent.layout.width >= 860)} style={{ gap: 16 }}>
        {wide ? (
          <>
            <View style={{ flexDirection: 'row', gap: 16 }}>{patients}{conditions}</View>
            <View style={{ flexDirection: 'row', gap: 16 }}>{sessions}{settlement}</View>
          </>
        ) : (
          <>{patients}{sessions}{conditions}{settlement}</>
        )}
      </View>
    </>
  );
}
