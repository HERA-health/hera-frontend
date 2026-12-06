import { z } from 'zod';
import { api } from './api';

const pointSchema = z.object({
  profileRef: z.string().min(1),
  name: z.string().min(1),
  profession: z.string(),
  city: z.string().min(1),
  country: z.string().min(1),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export type ConsultationPoint = z.infer<typeof pointSchema>;
const responseSchema = z.object({ success: z.literal(true), data: z.array(pointSchema) });

export async function getConsultationPoints(signal: AbortSignal): Promise<ConsultationPoint[]> {
  const response = await api.get<unknown>('/specialists/map', { signal });
  return responseSchema.parse(response.data).data;
}
