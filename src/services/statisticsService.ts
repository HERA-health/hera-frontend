import { z } from 'zod';
import { api } from './api';
import { getErrorMessage } from '../constants/errors';

export type StatisticsPeriod = { period: 'month' | 'quarter' | 'sixMonths'; year: number; month: number } | { period: 'year'; year: number };
const count = z.number().int().nonnegative();
const kpis = z.object({ income: z.number(), completed: count, newPatients: count, activePatients: count, attendedPatients: count }).strict();
export const statisticsSchema = z.object({
  period: z.object({ period: z.enum(['month', 'quarter', 'sixMonths', 'year']), year: z.number().int(), month: z.number().int().min(1).max(12).optional(),
    timeZone: z.literal('Europe/Madrid'), start: z.iso.datetime(), end: z.iso.datetime(), previousStart: z.iso.datetime(), previousEnd: z.iso.datetime(),
    inProgress: z.boolean(), generatedAt: z.iso.datetime(), currentYear: z.number().int() }).strict(),
  current: kpis, previous: kpis,
  series: z.array(z.object({ key: z.string(), income: z.number(), completed: count, newPatients: count, recurrentPatients: count }).strict()),
  origins: z.object({ directory: count, own: count, referrals: count, other: count }).strict(),
  activity: z.object({ completed: count, pending: count, cancelled: count, noShow: count }).strict(),
  weekdays: z.array(z.object({ day: z.number().int().min(1).max(7), count }).strict()).length(7),
  reviews: z.object({ total: count, average: z.number().min(0).max(5), breakdown: z.array(z.object({ stars: z.number().int().min(1).max(5), count }).strict()).length(5) }).strict(),
}).strict();
export type StatisticsData = z.infer<typeof statisticsSchema>;

const originBreakdownSchema = z.object({
  recent:z.array(z.object({clientId:z.string(),name:z.string(),lastVisit:z.iso.datetime(),sessions:count,origin:z.enum(['own','directory','referrals','other'])})).optional(),
  buckets:z.array(z.string()),rows:z.array(z.object({bucket:z.string(),origin:z.enum(['own','directory','referrals','other']),
    income:z.number(),patients:count,sessions:count,online:count,inPerson:count,phone:count}))
});
export type OriginBreakdown = z.infer<typeof originBreakdownSchema>;
export async function getOriginBreakdown(period:StatisticsPeriod,recent=false):Promise<OriginBreakdown> {
  const response = await api.get('/dashboard/statistics/origins',{params:{...period,...(recent && {recent:'1'})}});
  return originBreakdownSchema.parse(response.data.data);
}

export async function getStatistics(period: StatisticsPeriod): Promise<StatisticsData> {
  try {
    const response = await api.get('/dashboard/statistics', { params: { ...period, schemaVersion: '2' } });
    return statisticsSchema.parse(response.data.data);
  } catch (error: unknown) {
    if (error instanceof z.ZodError) throw new Error('No se pudieron interpretar las estadísticas. Vuelve a intentarlo.');
    throw new Error(getErrorMessage(error, 'No se pudieron cargar las estadísticas'));
  }
}
