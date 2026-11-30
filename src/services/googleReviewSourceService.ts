import api, { publicApi } from './api';

export type GoogleReviewSource = { provider: 'GOOGLE'; placeId: string; widgetEnabled: boolean };
const endpoint = '/specialists/me/review-sources/google';

export async function reserveGoogleWidget(placeId: string, publicSpecialistId?: string) {
  if (publicSpecialistId) {
    await publicApi.post('/specialists/public/' + encodeURIComponent(publicSpecialistId) + '/google-reviews/widget', { placeId });
  } else {
    await api.post(endpoint + '/widget');
  }
}

export async function getGoogleReviewSource() {
  return (await api.get<{ source: GoogleReviewSource | null; widgetEnabled: boolean }>(endpoint)).data;
}

export async function resolveGoogleReviewLink(url: string) {
  return (await api.post<{ placeId: string | null }>(endpoint + '/resolve', { url })).data.placeId;
}

export async function linkGoogleReviewSource(placeId: string) {
  return (await api.put<{ source: GoogleReviewSource }>(endpoint, { placeId })).data.source;
}

export async function unlinkGoogleReviewSource() {
  await api.delete(endpoint);
}

export function googlePlaceUrl(placeId: string) {
  const id = encodeURIComponent(placeId);
  return 'https://www.google.com/maps/search/?api=1&query=' + id + '&query_place_id=' + id;
}
