export const reviewProviders = ['GOOGLE', 'DOCTORALIA', 'MUNDOPSICOLOGOS'] as const;
type BuiltInProvider = typeof reviewProviders[number];
export type ReviewChoice = BuiltInProvider | 'CUSTOM';
export const maxCustomSources = 3;
export const providerNames: Record<ReviewChoice, string> = {
  GOOGLE: 'Google',
  DOCTORALIA: 'Doctoralia',
  MUNDOPSICOLOGOS: 'MundoPsicologos',
  CUSTOM: 'Otra plataforma',
};

export type ReviewScore = { rating: number; reviewCount: number };
export type ReviewSource = (
  | { provider: BuiltInProvider; customName?: never }
  | { provider: `CUSTOM_${string}`; customName: string }
) & {
  url: string;
  declaredAt: string | null;
  rating: number | null;
  reviewCount: number | null;
};

export function sourceName(source: ReviewSource) {
  return source.customName === undefined ? providerNames[source.provider] : source.customName;
}

export function sourceLink(source: ReviewSource, profile: boolean) {
  const label = (profile && source.rating === null ? 'Ver opiniones en ' : '') + sourceName(source);
  // The API returns canonical HTTPS URLs without credentials. A profile path may include an @handle.
  const domain = source.customName ? source.url.split('/', 3)[2] : undefined;
  return { label, domain, accessibilityLabel: domain ? label + ', ' + domain : label };
}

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
