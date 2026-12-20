import { z } from 'zod';
import { api } from './api';
import type { MetricsFilters } from './adminMetricsTypes';

const report = z.discriminatedUnion('enabled', [
  z.object({ enabled: z.literal(false) }),
  z.object({
    enabled: z.literal(true),
    catalog: z.array(z.object({ campaign: z.string(), name: z.string(), status: z.string(), patient: z.boolean() })),
    campaign: z.string().nullable(),
    from: z.string(),
    to: z.string(),
    through: z.string().nullable(),
    firstDay: z.string().nullable(),
    refreshedAt: z.string().nullable(),
    failure: z.string().nullable(),
    stale: z.boolean(),
    privateEnabled: z.boolean(),
    booking: z.boolean(),
    payment: z.boolean(),
    spend: z.object({ cents: z.number(), clicks: z.number(), impressions: z.number() }).nullable(),
    metrics: z.record(z.string(), z.number().nullable()).nullable().optional(),
    computedAt: z.string().nullable().optional(),
    previous: z.boolean().optional(),
  }),
]);
export type CampaignReport = z.infer<typeof report>;
export async function getCampaignReport(
  { preset, from, to }: MetricsFilters,
  campaign: string | undefined,
  signal: AbortSignal
) {
  const response = await api.get<{ data: unknown }>('/admin/metrics/campaigns', {
    params: { preset, from, to, campaign },
    signal,
    timeout: 15000,
  });
  return report.parse(response.data.data);
}

export const spendPer = (cents: number, count: number | null | undefined) =>
  count && count > 0 ? cents / count : null;
export const percentage = (n: number | null | undefined, base: number | null | undefined) =>
  n != null && base && base > 0 ? (100 * n) / base : null;
export const balance = (commission: number | null | undefined, spend: number) =>
  commission == null ? null : commission - spend;
