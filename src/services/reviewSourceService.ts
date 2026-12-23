import api from './api';
import { invalidateSpecialistsCache } from './specialistsService';
import type { ReviewScore, ReviewSource } from '../utils/reviewSources';

const endpoint = '/specialists/me/review-sources';

export async function listReviewSources() {
  return (await api.get<{ sources: ReviewSource[] }>(endpoint)).data.sources;
}

type Declaration = ReviewScore & { url: string; confirmed: true; customName?: string };

export async function saveReviewSource(provider: ReviewSource['provider'] | 'CUSTOM', declaration: Declaration) {
  const response = provider === 'CUSTOM'
    ? await api.post<{ source: ReviewSource }>(endpoint, declaration)
    : await api.put<{ source: ReviewSource }>(endpoint + '/' + provider, declaration);
  invalidateSpecialistsCache();
  return response.data.source;
}

export async function deleteReviewSource(provider: ReviewSource['provider']) {
  await api.delete(endpoint + '/' + provider);
  invalidateSpecialistsCache();
}
