import api from './api';
import { invalidateSpecialistsCache } from './specialistsService';
import type { ReviewProvider, ReviewScore, ReviewSource } from '../utils/reviewSources';

const endpoint = '/specialists/me/review-sources';

export async function listReviewSources() {
  return (await api.get<{ sources: ReviewSource[] }>(endpoint)).data.sources;
}

export async function saveReviewSource(provider: ReviewProvider, declaration: ReviewScore & { url: string; confirmed: true }) {
  const saved = (await api.put<{ source: ReviewSource }>(endpoint + '/' + provider, declaration)).data.source;
  invalidateSpecialistsCache();
  return saved;
}

export async function deleteReviewSource(provider: ReviewProvider) {
  await api.delete(endpoint + '/' + provider);
  invalidateSpecialistsCache();
}
