const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
require('./prepare-web.cjs').compilePublicHtml();
const handler = require('../api/public-page');
const { publicProfileSchema } = require('../.seo-build/seo/publicData');
const { profilePageMetadata, injectPublicHtml, psychologyBodyHtml } = require('../.seo-build/seo/publicHtml');
const { directoryPresentationCopy, landingEditorial, psychologyPages } = require('../.seo-build/seo/publicContent');
const { landingInitialHtml, landingInitialCss } = require('../.seo-build/seo/landingInitialHtml');
const { landingIcons } = require('../.seo-build/seo/landingIcons');

test('landing first paint retains the actual hero, readable copy and working entry links', () => {
  const body = landingInitialHtml({ photo: '/photo-1024.webp', photos: { small: '/photo-640.webp', large: '/photo-1536.webp' }, icons: landingIcons });
  assert.equal((body.match(/<h1>/g) || []).length, 1);
  assert.ok(body.includes(`<h1>${landingEditorial.headingStart}<span>${landingEditorial.headingEmphasis}</span>${landingEditorial.headingEnd}</h1>`));
  for (const symbol of ['pub-sun', 'pub-moon']) {
    assert.equal(body.split(`class="${symbol}"><svg`).length - 1, 2);
  }
  for (const href of ['/especialistas', '/cuestionario', '/planes', '/register?userType=PROFESSIONAL', '/acceso']) {
    assert.ok(body.includes(`href="${href}"`), href);
  }
  assert.match(body, /aria-label="HERA, inicio"/);
  assert.match(body, /Perfil ficticio, sin relación con la persona de la foto/);
  assert.match(body, /srcset="\/photo-640.webp 640w, \/photo-1024.webp 1024w, \/photo-1536.webp 1536w"/);
  assert.doesNotMatch(body, /seo-home|seo-header|<script|stroke:#000/);
  assert.match(landingInitialCss, /data-hera-theme=dark/);
  assert.match(landingInitialCss, /prefers-color-scheme:dark/);
  assert.ok(landingInitialHtml({ photo: '/photo" onerror="bad', icons: landingIcons }).includes('/photo&quot; onerror=&quot;bad'));
});

const profile = {
  id: 'test-id', publicSlug: 'ana-ejemplo', isPubliclyListed: true, user: { name: 'Ana Ejemplo' },
  avatar: 'https://example.com/photo.webp', specialization: 'Psicología', professionalType: 'PSYCHOLOGIST_HEALTH', professionalTypeLabel: 'Psicólogo/a sanitario/a',
  pricePerSession: 50, offersOnline: true, offersInPerson: false, rating: null, reviewCount: null,
  firstVisitFree: false, description: 'Una presentación clara.', matchingProfile: { specialties: ['anxiety'] }, reviews: [],
};
async function invoke(t, url, response, method = 'GET') {
  let requested;
  t.mock.method(global, 'fetch', async (target, options) => { requested = { target, options }; if (response instanceof Error) throw response; return response; });
  const originalRead = fs.readFileSync;
  t.mock.method(fs, 'readFileSync', (file, ...rest) => {
    const name = String(file).replaceAll('\\', '/');
    if (name.endsWith('dist/app-shell.html')) return originalRead('public/index.html', 'utf8');
    if (name.endsWith('.seo-build/professional-portrait.json')) return JSON.stringify('/assets/example.webp');
    return originalRead(file, ...rest);
  });
  const headers = {}; let html;
  const res = { setHeader(key, value) { headers[key.toLowerCase()] = value; }, end(value) { html = value; } };
  await handler({ method, url }, res);
  return { status: res.statusCode, headers, html, requested };
}
const ok = data => ({ ok: true, status: 200, json: async () => ({ success: true, data }) });
const readSchema = html => JSON.parse(html.match(/<script id="hera-page-schema" type="application\/ld\+json">([^<]+)<\/script>/)[1]);

const softwareRoute = '/software-para-psicologos';
const softwareRewrite = require('../vercel.json').rewrites.find(rule => rule.source === softwareRoute);
function offerCatalog() {
  const plan = (id, monthlyCents) => ({
    id, name: id, monthlyCents, rank: 0, ownPatientLimit: null, storageBytes: 1000, features: [],
    presentation: { description: '', documents: '', supervision: '', templates: '', directoryProfile: '', publications: '', support: '' },
  });
  return {
    version: 'test', enforced: false, currency: 'EUR', taxIncluded: false,
    trial: { unit: 'day', count: 14 }, activityDays: 30, timeZone: 'Europe/Madrid', directoryCommissionsIndependent: true,
    plans: [plan('HORIZONTE', 6500), plan('DIRECTORIO', 300), plan('CALMA', 1825)],
  };
}
const catalogResponse = data => ({ ok: true, json: async () => data });

test('software landing renders the current lowest subscription fee, directory fee and trial in indexable HTML', async t => {
  const catalog = offerCatalog();
  const result = await invoke(t, softwareRewrite.destination, catalogResponse(catalog));
  assert.equal(result.status, 200);
  assert.match(result.headers['cache-control'], /s-maxage=60/);
  assert.ok(result.requested.target.endsWith('/subscriptions/plans'));
  const { html } = result;
  const offer = html.match(/<dl class="pro-offer"[^>]*>([\s\S]*?)<\/dl>/)[1];
  assert.ok(offer.includes('18,25 €') && offer.includes('3 €') && offer.includes('14 días de prueba gratuita'));
  assert.ok(!offer.includes('65,00 €'));
  const body = html.split('id="hera-public-data"')[0];
  assert.equal((body.match(/<h1>/g) ?? []).length, 1);
  assert.ok(html.includes('rel="canonical" href="https://www.health-hera.com' + softwareRoute + '"'));
  assert.doesNotMatch(html, /name="robots" content="noindex/);
  assert.equal(readSchema(html)['@type'], 'WebPage');
  const bootstrap = html.match(/id="hera-public-data" data-key="\/subscriptions\/plans">([^<]+)</)[1];
  assert.deepEqual(JSON.parse(bootstrap), { enforced: false, directoryPrice: '3 €', softwarePrice: '18,25 €', trial: '14 días' });

  assert.match(offer, /Suscripción opcional/);
  catalog.enforced = true;
  catalog.trial = { unit: 'month', count: 2 };
  catalog.plans[0].monthlyCents = 1190;
  const updated = await invoke(t, softwareRoute, catalogResponse(catalog));
  assert.match(updated.html, /11,90 €/);
  assert.doesNotMatch(updated.html, /Suscripción opcional/);
  assert.match(updated.html, /2 meses naturales de prueba gratuita/);
  assert.doesNotMatch(updated.html, /18,25 €|14 días de prueba gratuita/);
  const head = await invoke(t, softwareRoute, catalogResponse(catalog), 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.html, undefined);
});

for (const [problem, response] of [
  ['network error', new Error('unavailable')],
  ['upstream error', { ok: false, status: 500 }],
  ['missing software plans', catalogResponse({ ...offerCatalog(), plans: [offerCatalog().plans[1]] })],
  ['missing directory', catalogResponse({ ...offerCatalog(), plans: [offerCatalog().plans[0]] })],
  ['invalid trial', catalogResponse({ ...offerCatalog(), trial: { count: 0, unit: 'month' } })],
  ['negative fee', catalogResponse({ ...offerCatalog(), plans: [offerCatalog().plans[1], { ...offerCatalog().plans[0], monthlyCents: -1 }] })],
]) {
  test('software landing serves a retryable document without invented prices on ' + problem, async t => {
    const result = await invoke(t, softwareRoute, response);
    assert.equal(result.status, 503);
    assert.equal(result.headers['retry-after'], '60');
    assert.match(result.headers['cache-control'], /no-store/);
    assert.match(result.html, /Consulta las tarifas y la prueba en planes/);
    assert.match(result.html, /href="\/planes"/);
    assert.doesNotMatch(result.html, /id="hera-public-data"|de prueba gratuita<\/dd>|name="robots" content="noindex/);
  });
}

test('direct entry renders one profile heading with the app portrait and age before JavaScript', async t => {
  const { html } = await invoke(t, '/especialista/ana-ejemplo', ok({
    ...profile, age: 42, user: { name: 'Ana & Alba', avatar: 'https://example.com/current.webp' },
  }));
  const body = html.split('id="hera-public-data"')[0];
  assert.equal((body.match(/<h1>/g) ?? []).length, 1);
  assert.match(body, /<h1>Ana &amp; Alba<span> ·&nbsp;42&nbsp;años<\/span><\/h1>/);
  assert.match(body, /class="pf-portrait"><img src="https:\/\/example.com\/current.webp"[^>]+fetchpriority="high"/);
  assert.match(body, /href="\/assets\/profile-header-fonts.css"/);
  const partial = await invoke(t, '/especialista/ana-ejemplo', ok({ ...profile, avatar: null }));
  assert.match(partial.html, /class="pf-portrait">AE<\/div>/);
  assert.match(partial.html, /<h1>Ana Ejemplo<\/h1>/);
  assert.equal(partial.headers['x-robots-tag'], 'noindex, follow');
});

test('public profile renders credentials and actual service options without JavaScript', async t => {
  const result = await invoke(t, '/especialista/ana-ejemplo', ok({
    ...profile, collegiateNumber: 'M-12345', verificationStatus: 'VERIFIED', languagesSpoken: ['es', 'english'],
    offersInPerson: true, officeCity: 'Barcelona', education: [{ id: '1', degree: 'Psicología', institution: 'Universidad', startYear: '', endYear: '' }],
    publicOptions: [{ specialistId: 'test-id', optionId: 'v', modality: 'VIDEO_CALL', serviceName: 'Terapia individual', durationMinutes: 45, priceCents: 5050 }],
  }));
  const body = result.html.split('id="hera-public-data"')[0];
  assert.match(body, /N.º de colegiado: M-12345/);
  assert.match(body, /Idiomas: Español, Inglés/);
  assert.match(body, /Presencial · Barcelona/);
  assert.match(body, /Psicología · Universidad/);
  assert.match(body, /Terapia individual<\/strong> · Videollamada · 45 min · 50,5\s€/);
  assert.match(body, /href="\/reservar\/test-id"/);
  const schema = readSchema(body);
  assert.equal(schema.mainEntity.name, profile.user.name);
  assert.equal(schema.breadcrumb.itemListElement.at(-1).item, schema.url);
  const selected = await invoke(t, '/especialista/ana-ejemplo?optionId=service', ok(profile));
  assert.match(selected.html, /href="\/reservar\/test-id\?optionId=service"/);
  const invitation = await invoke(t, '/especialista/ana-ejemplo?intentToken=private', ok(profile));
  assert.doesNotMatch(invitation.html, /href="\/reservar\//);
  const partial = await invoke(t, '/especialista/ana-ejemplo', ok(profile));
  assert.doesNotMatch(partial.html, /N.º de colegiado:|<p>Idiomas:|<h2>Formación/);
});

test('direct profile entry keeps the first visit duration, highlighted profile and published review source', async t => {
  const source = { provider: 'GOOGLE', url: 'https://maps.app.goo.gl/published-place', rating: 4.9, reviewCount: 17, declaredAt: '2026-12-01T10:00:00.000Z' };
  const data = { ...profile, firstVisitFree: true, firstVisitDurationMinutes: 30, subscriptionBadge: 'HORIZONTE', reviewSources: [source], combinedReviews: { rating: 4.9, reviewCount: 17 }, reviewCount: 0 };
  const { html } = await invoke(t, '/especialista/ana-ejemplo', ok(data));
  assert.match(html, /Primera sesión gratuita · 30 min/);
  assert.match(html, /Horizonte · Presencia destacada/);
  const initial = JSON.parse(html.match(/<script type="application\/json" id="hera-public-data"[^>]*>([^<]*)<\/script>/)[1]);
  assert.equal(initial.firstVisitDurationMinutes, 30);
  assert.equal(initial.subscriptionBadge, 'HORIZONTE');
  assert.deepEqual(initial.reviewSources, [source]);
  assert.match(html, /4,9 · 17 opiniones externas/);
  const hidden = await invoke(t, '/especialista/ana-ejemplo', ok({ ...data, reviewCount: null, firstVisitFree: false }));
  assert.doesNotMatch(hidden.html, /Primera sesión gratuita|published-place|17 opiniones externas|combinedReviews/);
});

test('custom review profiles survive server rendering only when ratings are public', async t => {
  const source = { provider: 'CUSTOM_46e64fdf-f405-4432-9338-2763661aa082', customName: 'Unobravo',
    url: 'https://www.unobravo.com/es/ana', rating: 4.8, reviewCount: 37, declaredAt: '2026-12-20T13:00:00.000Z' };
  const data = { ...profile, reviewSources: [source], combinedReviews: { rating: 4.8, reviewCount: 37 }, reviewCount: 0 };
  const { html } = await invoke(t, '/especialista/ana-ejemplo', ok(data));
  assert.match(html, /4,8 · 37 opiniones externas/);
  assert.match(html, /Unobravo/);
  const hidden = await invoke(t, '/especialista/ana-ejemplo', ok({ ...data, reviewCount: null }));
  assert.doesNotMatch(hidden.html, /unobravo|combinedReviews/i);
});

for (const [slug, specialty] of [['depresion', 'depression'], ['duelo', 'grief'], ['trauma', 'trauma']]) {
  test('renders the specialty page and fetches matching psychologists for ' + slug, async t => {
    const path = '/psicologos/' + slug;
    const empty = { items: [], page: 1, pageSize: 12, total: 0, hasMore: false };
    const result = await invoke(t, path, ok(empty));
    assert.equal(result.status, 200);
    const query = new URL(result.requested.target).searchParams;
    assert.deepEqual(query.getAll('specialty'), [specialty]);
    assert.equal(query.get('professionalTypes'), 'PSYCHOLOGIST_HEALTH,PSYCHOLOGIST_CLINICAL');
    assert.ok(result.html.includes('<h1>' + psychologyPages[slug].heading + '</h1>'));
    assert.ok(result.html.includes('<link rel="canonical" href="https://www.health-hera.com' + path + '"'));
    assert.equal(readSchema(result.html)['@type'], 'CollectionPage');
    assert.match(result.html, /Ahora mismo no hay perfiles disponibles/);
  });
}
test('online selection shows the filtered total and the video price even when another service costs less', async t => {
  const card = { ...profile, name: profile.user.name, yearsInPractice: null, gradientId: null, officeCity: null,
    descriptionExcerpt: null, collegiateNumber: null, specialties: [], publicOptions: [
      { specialistId: profile.id, optionId: 'phone', modality: 'PHONE_CALL', priceCents: 5000, durationMinutes: 45 },
      { specialistId: profile.id, optionId: 'video', modality: 'VIDEO_CALL', priceCents: 6500, durationMinutes: 60 },
    ] };
  const result = await invoke(t, '/psicologos-online', ok({ items: [card], page: 1, pageSize: 12, total: 14, hasMore: true }));
  assert.match(result.html, /14 profesionales de psicología online/);
  assert.match(result.html, /<strong>65 € /);
  assert.equal(readSchema(result.html)['@type'], 'CollectionPage');
});
test('profile HTML has specific metadata, readable content and minimal bootstrap', async t => {
  const result = await invoke(t, '/api/public-page?path=/especialista/ana-ejemplo', ok({ ...profile, email: 'private@example.com', religionCode: 'private', matchingProfile: { specialties: ['anxiety'], privateNotes: 'hidden' } }));
  assert.equal(result.status, 200);
  assert.match(result.html, /<h1>Ana Ejemplo<\/h1>/);
  assert.match(result.html, /Psicología sanitaria · HERA/);
  assert.match(result.html, /Ansiedad/);
  assert.match(result.html, /hera-public-data/);
  assert.doesNotMatch(result.html, /private@example.com|privateNotes|religionCode/);
  assert.match(result.headers['cache-control'], /no-store/);
  assert.equal(result.requested.options.headers.Authorization, undefined);
});
test('missing profiles return actual 404 and temporary failures return 503', async t => {
  assert.equal((await invoke(t, '/api/public-page?path=/especialista/missing', { ok: false, status: 404 })).status, 404);
  assert.equal((await invoke(t, '/api/public-page?path=/especialista/ana-ejemplo', new Error('timeout'))).status, 503);
  assert.equal((await invoke(t, '/api/public-page?path=/especialista/ana-ejemplo', { ok: false, status: 429 })).status, 503);
});
test('unlisted direct profiles remain accessible but noindex', async t => {
  const result = await invoke(t, '/api/public-page?path=/especialista/ana-ejemplo', ok({ ...profile, isPubliclyListed: false }));
  assert.equal(result.status, 200);
  assert.match(result.headers['x-robots-tag'], /noindex/);
  assert.match(result.html, /name="robots" content="noindex, follow"/);
  assert.doesNotMatch(result.html, /id="hera-page-schema"/);
});
test('aliases redirect to the canonical profile and preserve booking parameters', async t => {
  const result = await invoke(t, '/api/public-page?path=/e/test-id&intentToken=abc&optionId=option', ok(profile));
  assert.equal(result.status, 308);
  assert.equal(result.headers.location, '/especialista/ana-ejemplo?intentToken=abc&optionId=option');
});
test('hosting rewrite captures do not leak into canonical profile redirects', async t => {
  const result = await invoke(t, '/api/public-page?path=/e/test-id&profileRef=test-id&intentToken=abc&optionId=option', ok(profile));
  assert.equal(result.status, 308);
  assert.equal(result.headers.location, '/especialista/ana-ejemplo?intentToken=abc&optionId=option');
});
test('all topics request the psychology categories and have distinct readable content', async t => {
  for (const page of Object.values(psychologyPages)) {
    const result = await invoke(t, `/api/public-page?path=${page.path}`, ok({ items: [], page: 1, pageSize: 12, total: 0, hasMore: false }));
    assert.equal(result.status, 200);
    assert.match(result.requested.target, /professionalTypes=PSYCHOLOGIST_HEALTH%2CPSYCHOLOGIST_CLINICAL/);
    assert.ok(result.html.includes(page.heading));
    assert.ok(result.html.includes(page.questions[0].answer));
    assert.match(result.html, /Ahora mismo no hay perfiles/);
  }
});

test('Barcelona uses the city and in-person API filters, original design and unrestricted directory CTA', async t => {
  const card = { ...profile, name: profile.user.name, offersInPerson: true, pricePerSession: 65,
    yearsInPractice: null, gradientId: null, officeCity: 'Barcelona', descriptionExcerpt: null,
    collegiateNumber: null, specialties: ['anxiety'], publicOptions: [
      { specialistId: profile.id, optionId: 'office', modality: 'IN_PERSON', priceCents: 6500, durationMinutes: 60 },
      { specialistId: profile.id, optionId: 'online', modality: 'VIDEO_CALL', priceCents: 9000, durationMinutes: 60 },
    ] };
  const result = await invoke(t, '/api/public-page?path=/psicologos/barcelona', ok({ items: [card], page: 1, pageSize: 12, total: 1, hasMore: false }));
  assert.equal(result.status, 200);
  const params = new URL(result.requested.target).searchParams;
  assert.equal(params.get('city'), 'barcelona');
  assert.equal(params.get('modality'), 'IN_PERSON');
  assert.equal(params.get('professionalTypes'), 'PSYCHOLOGIST_HEALTH,PSYCHOLOGIST_CLINICAL');
  assert.match(result.html, /<title>Psicólogos y psicólogas en Barcelona · HERA<\/title>/);
  assert.match(result.html, /rel="canonical" href="https:\/\/www.health-hera.com\/psicologos\/barcelona"/);
  assert.match(result.html, /class="psychology-hero"/);
  assert.match(result.html, /Presencial · Barcelona/);
  assert.match(result.html, /<strong>65 € /);
  assert.doesNotMatch(result.html, /<strong>Desde /);
  assert.match(result.html, /href="\/especialistas">Ver todos los especialistas/);
  assert.match(result.html, /href="\/cuestionario">Hacer el cuestionario/);
  assert.equal((result.html.match(/class="psychology-card"/g) || []).length, 1);
  assert.doesNotMatch(result.html, /<button[^>]*data-carousel-step/);
  assert.match(result.html, /href="\/psicologos-online"/);
});

test('Madrid renders online-only local offers without suggesting a visit', async t => {
  const card = { ...profile, name: profile.user.name, officeCity: null, yearsInPractice: null,
    gradientId: null, collegiateNumber: null, descriptionExcerpt: null, specialties: [],
    publicOptions: [{ specialistId: profile.id, optionId: 'online', modality: 'VIDEO_CALL', durationMinutes: 60, priceCents: 5000 }] };
  const result = await invoke(t, '/api/public-page?path=/psicologos/madrid', ok({ items: [card], page: 1, pageSize: 12, total: 1, hasMore: false }));
  assert.equal(result.status, 200);
  const params = new URL(result.requested.target).searchParams;
  assert.equal(params.get('city'), 'madrid');
  assert.equal(params.has('modality'), false);
  assert.match(result.html, /Solo online · Madrid/);
  assert.match(result.html, /<strong>50 € /);
  assert.doesNotMatch(result.html, /Presencial · Madrid/);
});

test('Barcelona retains directory and questionnaire actions for empty, loading and failed states', async t => {
  const empty = { items: [], page: 1, pageSize: 12, total: 0, hasMore: false };
  for (const html of [psychologyBodyHtml(psychologyPages.barcelona, empty), psychologyBodyHtml(psychologyPages.barcelona, undefined, true), psychologyBodyHtml(psychologyPages.barcelona)]) {
    assert.match(html, /href="\/especialistas">Ver todos los especialistas/);
    assert.match(html, /href="\/cuestionario">Hacer el cuestionario/);
    assert.doesNotMatch(html, /class="psychology-card"/);
  }
  assert.match(psychologyBodyHtml(psychologyPages.barcelona), /data-retry/);
  const result = await invoke(t, '/api/public-page?path=/psicologos/barcelona', new Error('timeout'));
  assert.equal(result.status, 503);
  assert.match(result.headers['x-robots-tag'], /noindex/);
  assert.equal((await invoke(t, '/api/public-page?path=/psicologos/ciudad-desconocida', ok(empty))).status, 404);
});

test('Catalonia uses the regional filter, shows each municipality and links Barcelona and the full directory', async t => {
  const items = ['Barcelona', 'Mataró', "Móra d’Ebre", 'Tortosa', 'Lleida'].map((city, index) => ({
    ...profile, id: `local-${index}`, publicSlug: `local-${index}`, name: `Perfil ${index}`,
    offersInPerson: true, pricePerSession: 65, yearsInPractice: null, gradientId: null,
    officeCity: city, descriptionExcerpt: null, collegiateNumber: null, specialties: ['anxiety'],
  }));
  const result = await invoke(t, '/api/public-page?path=/psicologos/cataluna', ok({ items, page: 1, pageSize: 12, total: 5, hasMore: false }));
  assert.equal(result.status, 200);
  const params = new URL(result.requested.target).searchParams;
  assert.equal(params.get('region'), 'cataluna');
  assert.equal(params.get('city'), null);
  assert.equal(params.get('modality'), 'IN_PERSON');
  assert.equal(params.get('professionalTypes'), 'PSYCHOLOGIST_HEALTH,PSYCHOLOGIST_CLINICAL');
  assert.match(result.html, /<title>Psicólogos y psicólogas en Cataluña · HERA<\/title>/);
  assert.match(result.html, /rel="canonical" href="https:\/\/www.health-hera.com\/psicologos\/cataluna"/);
  assert.equal((result.html.match(/class="psychology-card"/g) || []).length, 5);
  for (const item of items) assert.ok(result.html.includes(`Presencial · ${item.officeCity}`));
  assert.match(result.html, /href="\/especialistas">Ver todos los especialistas/);
  assert.match(result.html, /href="\/cuestionario">Hacer el cuestionario/);
  assert.match(result.html, /href="\/psicologos\/barcelona">Psicólogos\/as en Barcelona/);
  const empty = { items: [], total: 0, page: 1, pageSize: 12, hasMore: false };
  const body = psychologyBodyHtml(psychologyPages.cataluna, empty);
  assert.match(body, /Ahora mismo no hay perfiles/);
  assert.match(body, /href="\/especialistas">Ver todos los especialistas/);
  assert.doesNotMatch(body, /class="psychology-card"/);
  assert.ok(psychologyBodyHtml(psychologyPages.barcelona, empty).includes('href="/psicologos/cataluna">Psicólogos/as en Cataluña'));
});
test('pagination is self canonical and filtered directory is noindex', async t => {
  const card = { ...profile, user: undefined, name: profile.user.name, yearsInPractice: null, gradientId: null, officeCity: null, descriptionExcerpt: null, collegiateNumber: null, specialties: ['anxiety'] };
  const data = { items: [card], page: 2, pageSize: 12, total: 30, hasMore: true };
  const result = await invoke(t, '/api/public-page?path=/especialistas&page=2', ok(data));
  assert.match(result.html, /canonical" href="https:\/\/www.health-hera.com\/especialistas\?page=2/);
  assert.match(result.html, /href="\/especialistas\?page=3"/);
  const filtered = await invoke(t, '/api/public-page?path=/especialistas&specialty=anxiety', ok({ ...data, page: 1 }));
  assert.match(filtered.headers['x-robots-tag'], /noindex/);
  assert.doesNotMatch(filtered.html, /id="hera-page-schema"/);
  assert.equal(readSchema(result.html).url, 'https://www.health-hera.com/especialistas?page=2');
});

test('directory first response matches the actual screen with compact portraits and safe public content', async t => {
  const card = { ...profile, name: 'Ana <Ejemplo>', yearsInPractice: 5, gradientId: null, officeCity: null,
    descriptionExcerpt: '<script>alert(1)</script>', collegiateNumber: 'M-12345', specialties: ['anxiety'],
    languages: ['spanish'], avatar: 'https://res.cloudinary.com/hera/image/upload/v1/profile.jpg' };
  const result = await invoke(t, '/especialistas', ok({ items: [card], page: 1, pageSize: 12, total: 1, hasMore: false }));
  assert.equal(result.status, 200);
  assert.ok(result.html.includes(`<h1>${directoryPresentationCopy.heading}</h1>`));
  assert.ok(result.html.includes(directoryPresentationCopy.introduction));
  assert.match(result.html, /class="sitebar-brand" href="\/" aria-label="HERA, inicio"/);
  assert.match(result.html, /class="di-card" href="\/especialista\/ana-ejemplo"/);
  assert.match(result.html, /width="112" height="128"/);
  assert.match(result.html, /c_fill,g_auto:faces,w_336,h_384,q_auto:good,f_auto/);
  assert.match(result.html, /Ana &lt;Ejemplo&gt;/);
  assert.match(result.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(result.html, /<script>alert|class="seo-header"|class="seo-card"/);
  assert.match(result.html, /data-hera-theme=dark/);
  assert.match(result.html, /prefers-color-scheme:dark/);
  assert.match(result.html, /data-key="\/specialists\/directory"/);
  assert.match(result.headers['cache-control'], /no-store/);
});

test('initial filtered directory retains crawlable pagination and individual filter removal', async t => {
  const card = { ...profile, name: profile.user.name, yearsInPractice: null, gradientId: null, officeCity: null,
    descriptionExcerpt: null, collegiateNumber: null, specialties: ['anxiety'] };
  const result = await invoke(t, '/especialistas?specialty=anxiety,self-esteem&modality=ONLINE&page=2',
    ok({ items: [card], page: 2, pageSize: 12, total: 30, hasMore: true }));
  assert.match(result.html, /href="\/especialistas\?specialty=anxiety%2Cself-esteem&amp;modality=ONLINE&amp;page=3"/);
  assert.match(result.html, /href="\/especialistas\?modality=ONLINE&amp;specialty=self-esteem" aria-label="Quitar filtro: Ansiedad"/);
  assert.match(result.headers['x-robots-tag'], /noindex/);
  const empty = await invoke(t, '/especialistas?q=Sincoincidencias', ok({ items: [], page: 1, pageSize: 12, total: 0, hasMore: false }));
  assert.equal(empty.status, 200);
  assert.match(empty.html, /No hemos encontrado perfiles con estos criterios/);
  assert.match(empty.html, /href="\/especialistas">Limpiar filtros/);
  assert.doesNotMatch(empty.html, /class="di-card"/);
});
test('HTML and JSON escape hostile public strings; unknown routes never become online pages', async t => {
  const result = await invoke(t, '/api/public-page?path=/especialista/ana-ejemplo', ok({ ...profile, description: '</script><script>alert(1)</script>' }));
  assert.doesNotMatch(result.html, /<script>alert/);
  assert.match(result.html, /\\u003c/);
  const dollars = await invoke(t, '/api/public-page?path=/especialista/ana-ejemplo', ok({ ...profile, user: { name: 'Ana $& $1' } }));
  assert.ok(dollars.html.includes('<h1>Ana $&amp; $1</h1>'));
  assert.ok(dollars.html.includes('<title>Ana $&amp; $1 |'));
  assert.equal(readSchema(dollars.html).mainEntity.name, 'Ana $& $1');
  assert.equal((await invoke(t, '/api/public-page?path=/psicologos/inventado', ok(profile))).status, 404);
  assert.equal((await invoke(t, '/api/public-page?path=/especialista/ana-ejemplo', ok(profile), 'HEAD')).html, undefined);
});
test('server metadata uses the same public profile fields as the client', () => {
  const parsed = publicProfileSchema.parse(profile);
  assert.equal(profilePageMetadata(parsed).title, 'Ana Ejemplo | Psicología sanitaria · HERA');
  assert.equal((injectPublicHtml('<head></head><div id="root"></div>', '<h1>Hola</h1>').match(/<h1>/g) || []).length, 1);
});

test('initial directory preserves experience and age filters for the matching screen', async t => {
  const query = 'minExperienceYears=5&minAge=30&maxAge=60';
  const result = await invoke(t, `/api/public-page?path=/especialistas&${query}`, ok({ items: [], page: 1, pageSize: 12, total: 0, hasMore: false }));
  const forwarded = new URL(result.requested.target).searchParams;
  assert.equal(forwarded.get('minExperienceYears'), '5');
  assert.equal(forwarded.get('minAge'), '30');
  assert.equal(forwarded.get('maxAge'), '60');
  assert.match(result.headers['x-robots-tag'], /noindex, follow/);
  assert.ok(result.html.includes('data-key="/specialists/directory?minExperienceYears=5&amp;minAge=30&amp;maxAge=60"'));
});
