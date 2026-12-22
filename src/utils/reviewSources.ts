export const reviewProviders = ['GOOGLE', 'DOCTORALIA', 'MUNDOPSICOLOGOS'] as const;
export type ReviewProvider = typeof reviewProviders[number];
export const providerNames: Record<ReviewProvider, string> = {
  GOOGLE: 'Google',
  DOCTORALIA: 'Doctoralia',
  MUNDOPSICOLOGOS: 'MundoPsicologos',
};

export type ReviewScore = { rating: number; reviewCount: number };
export type ReviewSource = {
  provider: ReviewProvider;
  url: string;
  declaredAt: string | null;
  rating: number | null;
  reviewCount: number | null;
};

export const formatRating = (rating: number) => rating.toFixed(1).replace('.', ',');
export const sourceDate = (date: string) => new Date(date).toLocaleDateString('es-ES', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Madrid',
});

// Preview only. Match the public API's weighted average in tenths, including ties.
export function previewReviewScore(hera: ReviewScore, sources: Pick<ReviewSource, 'rating' | 'reviewCount'>[]): ReviewScore {
  let reviewCount = hera.reviewCount;
  let points = Math.round(hera.rating * 10) * reviewCount;
  for (const source of sources) {
    if (source.rating === null || source.reviewCount === null) continue;
    reviewCount += source.reviewCount;
    points += Math.round(source.rating * 10) * source.reviewCount;
  }
  return reviewCount === hera.reviewCount ? hera : { rating: Math.round(points / reviewCount) / 10, reviewCount };
}

export function reviewLabel(data: {
  rating: number | null;
  reviewCount: number | null;
  combinedReviews?: ReviewScore;
  reviewSources?: ReviewSource[];
}, kind: 'opiniones' | 'reseñas' = 'reseñas') {
  if (data.reviewCount === null) return 'Valoraciones no públicas';
  const { rating, reviewCount } = data.combinedReviews ?? data;
  if (!reviewCount || rating === null) return data.reviewSources?.length ? 'Opiniones en Google' : 'Aún sin reseñas';
  const noun = reviewCount === 1 ? (kind === 'opiniones' ? 'opinión' : 'reseña') : kind;
  const external = reviewCount - data.reviewCount;
  const origin = !external ? '' : !data.reviewCount ? (external === 1 ? ' externa' : ' externas')
    : ' (' + external + (external === 1 ? ' externa)' : ' externas)');
  return formatRating(rating) + ' · ' + reviewCount + ' ' + noun + origin;
}
