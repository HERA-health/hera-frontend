const fs = require('node:fs');
const path = require('node:path');
const { psychologyPages, topicForPath, directoryHref, directoryMetadata } = require('../.seo-build/seo/publicContent');
const { publicProfileSchema, directoryPageSchema } = require('../.seo-build/seo/publicData');
const { injectPublicHtml, psychologyHtml, profilePageMetadata, pageFrame, escapeHtml } = require('../.seo-build/seo/publicHtml');
const { renderPublicMetadata: renderMetadata } = require('../.seo-build/seo/publicHtml');

const { profileHtml, profileInitialCss } = require('../.seo-build/seo/profileInitialHtml');
const { directoryInitialHtml, directoryInitialCss } = require('../.seo-build/seo/directoryInitialHtml');

const { publicThemeBoot } = require('../.seo-build/seo/publicNavigation');
const { patientPageSchema, schemaScript, webPageSchema } = require('../.seo-build/seo/webPageSchema');
let shell;
const getShell = () => shell || (shell = fs.readFileSync(path.join(process.cwd(), 'dist/app-shell.html'), 'utf8'));
const origin = 'https://www.health-hera.com';
const apiOrigin = (process.env.EXPO_PUBLIC_API_URL || 'https://api.health-hera.com/api').replace(/\/$/, '');

// The public response and the SPA use the same validated catalogue and formatter.
async function sendProfessionalSoftware(req, res) {
  const { catalogSchema, catalogOffer } = require('../.seo-build/seo/subscriptionCatalog');
  const { professionalPages } = require('../.seo-build/seo/professionalContent');
  const { professionalHtml, professionalCss } = require('../.seo-build/seo/professionalPresentation');
  const { publicFooterHtml } = require('../.seo-build/seo/publicFooter');
  const page = professionalPages.software;
  let offer;
  try {
    const response = await fetch(apiOrigin + '/subscriptions/plans', {
      headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(4000),
    });
    if (response.ok) offer = catalogOffer(catalogSchema.parse(await response.json()));
  } catch {
    // Serve the rest of the landing during an outage and invite crawlers to retry.
  }
  res.statusCode = offer ? 200 : 503;
  if (offer) res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
  else res.setHeader('Retry-After', '60');
  if (req.method === 'HEAD') return res.end();
  const portrait = JSON.parse(fs.readFileSync(path.join(process.cwd(), '.seo-build/professional-portrait.json'), 'utf8'));
  const schema = webPageSchema(page.title, page.description, origin + page.path);
  const html = renderMetadata(getShell(), { ...page, canonicalPath: page.path }).replace('</head>', () =>
    publicThemeBoot + '<style>' + professionalCss + '</style>' + schemaScript(schema) + '</head>');
  const body = professionalHtml('software', portrait, true, offer) + publicFooterHtml();
  return res.end(injectPublicHtml(html, body, '/subscriptions/plans', offer));
}

async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD'); res.statusCode = 405; return res.end();
  }
  const url = new URL(req.url, origin);
  const route = url.searchParams.get('path') || url.pathname;
  url.searchParams.delete('path');
  // Vercel includes named rewrite captures in the function query. They are
  // routing details, not booking/return parameters to preserve in redirects.
  url.searchParams.delete('profileRef');
  url.searchParams.delete('topic');
  if (route === '/software-para-psicologos') return sendProfessionalSoftware(req, res);
  const send = (status, metadata, body, key, data, initialCss) => {
    res.statusCode = status;
    // Error documents stay useful independently of app/API recovery.
    const template = status >= 400 ? getShell().replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '') : getShell();
    const schema = metadata.indexable !== false
      ? patientPageSchema(metadata.canonicalPath, data?.user?.name, data?.professionalTypeLabel)
      : undefined;
    let html = renderMetadata(template, metadata).replace('</head>', () => publicThemeBoot + schemaScript(schema) + '</head>');
    if (initialCss) {
      html = html.replace('</head>', '<style>' + initialCss + '</style></head>');
    }
    if (profile && status === 200) {
      // Start decoding the embedded faces before the browser lays out the name.
      const profileFonts = '<link rel="stylesheet" href="/assets/profile-header-fonts.css">' +
        '<script>if(document.fonts){for(const family of ["HeraDisplay","HeraSans","HeraSans-Bold"])document.fonts.load("16px "+family).catch(()=>{})}</script>';
      html = html.replace('</head>', profileFonts + '</head>');
    }
    return res.end(req.method === 'HEAD' ? undefined : injectPublicHtml(html, body, key, data));
  };
  const profile = route.match(/^\/(?:especialista|e)\/([^/]{1,120})\/?$/);
  const failure = (status) => {
    const heading = status === 404 ? 'No encontramos esta página' : status === 400 ? 'Revisa los filtros de búsqueda' : 'No hemos podido cargar esta página';
    // Error responses stay usable even if the application cannot start.
    res.setHeader('X-Robots-Tag', 'noindex');
    return send(status, { title: `${heading} · HERA`, description: heading, canonicalPath: route, indexable: false }, pageFrame(`<h1>${heading}</h1><p>${status === 503 ? 'Puedes volver a intentarlo en unos instantes.' : 'Puedes seguir buscando en el directorio.'}</p><a href="/especialistas">Explorar el directorio</a>${status === 503 ? ` · <a href="${escapeHtml(route)}">Volver a intentar</a>` : ''}`, profile ? 'profile' : undefined));
  };
  try {
    const topic = topicForPath(route);
    if (!topic && !profile && route !== '/especialistas') return failure(404);
    let apiPath;
    let params = new URLSearchParams();
    if (profile) apiPath = `/specialists/public/${encodeURIComponent(decodeURIComponent(profile[1]))}`;
    else {
      if (topic) params = new URL(directoryHref(psychologyPages[topic].filters), origin).searchParams;
      else {
        const allowed = new Set(['page', 'professionalType', 'professionalTypes', 'modality', 'specialty', 'approach', 'q', 'language', 'minRating', 'maxPrice', 'minExperienceYears', 'minAge', 'maxAge', 'sort']);
        for (const [key, value] of url.searchParams) if (allowed.has(key)) params.append(key, value);
      }
      apiPath = `/specialists/directory${params.size ? `?${params}` : ''}`;
    }
    const response = await fetch(`${apiOrigin}${apiPath}`, { signal: AbortSignal.timeout(8000), headers: { Accept: 'application/json' }, redirect: 'error' });
    if (response.status === 404 || response.status === 410 || response.status === 403) return failure(profile ? 404 : 503);
    if (response.status === 400) return failure(400);
    if (!response.ok) { res.setHeader('Retry-After', '60'); return failure(503); }
    const envelope = await response.json();
    if (!envelope || envelope.success !== true) return failure(503);
    if (profile) {
      const data = publicProfileSchema.parse(envelope.data);
      const canonicalPath = `/especialista/${encodeURIComponent(data.publicSlug || data.id)}`;
      if (canonicalPath !== route) {
        res.statusCode = 308;
        res.setHeader('Location', `${canonicalPath}${url.searchParams.size ? `?${url.searchParams}` : ''}`);
        return res.end();
      }
      const indexable = data.isPubliclyListed && !!(data.avatar || data.user.avatar) && data.pricePerSession > 0;
      if (!indexable) res.setHeader('X-Robots-Tag', 'noindex, follow');
      // Links with private booking context are handled by the existing app flow.
      const optionId = url.searchParams.get('optionId');
      const bookingHref = url.searchParams.has('intentToken') ? undefined
        : `/reservar/${encodeURIComponent(data.id)}${optionId ? `?optionId=${encodeURIComponent(optionId)}` : ''}`;
      return send(200, { ...profilePageMetadata(data), canonicalPath, indexable }, profileHtml(data, bookingHref, optionId), apiPath, data, profileInitialCss);
    }
    const data = directoryPageSchema.parse(envelope.data);
    if (!topic && data.page > 1 && !data.items.length) return failure(404);
    if (topic) {
      const page = psychologyPages[topic];
      return send(200, { title: page.title, description: page.description, canonicalPath: page.path }, psychologyHtml(page, data), apiPath, data);
    }
    const filtered = [...params.keys()].some(key => key !== 'page');
    const canonicalPath = `/especialistas${data.page > 1 ? `?page=${data.page}` : ''}`;
    if (filtered) res.setHeader('X-Robots-Tag', 'noindex, follow');
    return send(200, { ...directoryMetadata, canonicalPath: filtered ? `/especialistas?${params}` : canonicalPath, indexable: !filtered }, directoryInitialHtml(data, params), apiPath, data, directoryInitialCss);
  } catch {
    res.setHeader('Retry-After', '60');
    return failure(503);
  }
}
module.exports = handler;
