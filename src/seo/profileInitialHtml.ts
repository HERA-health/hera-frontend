import { getProfessionalTypeLabel } from '../constants/professionalTypes';
import { PROFESSIONAL_LANGUAGE_OPTIONS } from '../constants/professionalMatchingOptions';
import { languageFlags } from '../constants/languageFlags';
import { darkTheme, lightTheme } from '../constants/theme';
import { getCloudinaryProfileImageUrl, getProfileLanguages } from '../screens/specialist-profile/profilePresentation';
import { publicAvailabilityLabel, publicModalityLabel, publicProfileExcerpt, publicProfilePrice } from '../screens/specialist-profile/public/publicProfilePresentation';
import { landingIcons } from './landingIcons';
import { directoryIcons } from './directoryIcons';
import type { PublicProfile } from './publicData';
import { escapeHtml, pageFrame, safeImage, specialtyLabel } from './publicHtml';

function colors(theme: typeof lightTheme) {
  return `--pf-text:${theme.textPrimary};--pf-secondary:${theme.textSecondary};--pf-primary:${theme.primary};--pf-muted:${theme.secondaryMuted};--pf-card:${theme.bgCard};--pf-border:${theme.borderLight}`;
}

// This is the anonymous public profile while the interactive screen mounts.
// Reserve the same columns and action space even if the portrait is still downloading.
export const profileInitialCss = `
.seo-page.profile-page{${colors(lightTheme)};color:var(--pf-text)}
html[data-hera-theme=dark] .seo-page.profile-page{${colors(darkTheme)}}
@media(prefers-color-scheme:dark){html:not([data-hera-theme=light]) .seo-page.profile-page{${colors(darkTheme)}}}
.seo-page.profile-page>.sitebar{position:fixed;inset:0 0 auto;z-index:5}
.seo-page.profile-page>.seo-main{padding:78px 0 64px}
.pf-back a,.pf-share,.pf-action{display:inline-flex;align-items:center;min-height:44px;gap:8px;text-decoration:none}
.profile-page .pf-back a,.profile-page .pf-share,.profile-page .pf-action{color:var(--pf-primary)}
.pf-back{height:52px;font:13px "HeraSans-Bold",sans-serif}
.pf-back svg{width:17px;height:17px;transform:rotate(180deg)}
.pf-layout{display:grid;align-items:start;gap:32px}
/* Match text antialiasing inside the interactive screen's composited scroll view. */
.pf-hero{display:grid;grid-template-columns:200px minmax(0,1fr);grid-template-rows:auto auto 1fr;align-items:start;column-gap:28px;min-width:0;transform:translateZ(0)}
.pf-portrait{grid-column:1;grid-row:1/4;display:grid;place-items:center;width:100%;aspect-ratio:4/5;overflow:hidden;border-radius:20px;background:var(--pf-muted);font:72px "HeraDisplay",serif}
.pf-portrait img{display:block;width:100%;height:100%;object-fit:cover}
.pf-identity,.pf-facts{grid-column:2;min-width:0}
.pf-identity{padding-top:4px}
.pf-heading{display:flex;align-items:flex-start;gap:8px}
.pf-identity .pf-heading h1{flex:1;min-width:0;font:38px/46px "HeraDisplay",serif;letter-spacing:-.6px;margin:0;color:var(--pf-text);overflow-wrap:break-word;white-space:pre-wrap}
.pf-identity .pf-heading h1 span{font-family:"HeraSans",sans-serif;font-size:20px;color:var(--pf-secondary)}
.pf-share{width:44px;height:44px;flex:none;margin-left:auto;justify-content:center}
.pf-share svg{width:19px;height:19px}
.pf-badge{font:12px "HeraSans-Bold",sans-serif;color:var(--pf-primary)}
.pf-identity .pf-role{margin:6px 0 0;color:var(--pf-secondary);font:15px/22px "HeraSans",sans-serif}
.pf-facts{font:13px/20px "HeraSans",sans-serif;color:var(--pf-secondary)}
.pf-trust{display:flex;flex-wrap:wrap;align-items:center;gap:0 12px;margin:10px 0 8px;font-size:12px}
.pf-trust summary{display:flex;align-items:center;gap:6px;cursor:pointer;background:var(--pf-muted);color:var(--pf-primary);border-radius:24px;padding:8px 12px;min-height:44px;font:13px "HeraSans-Bold",sans-serif}
.pf-trust summary::-webkit-details-marker{display:none}
.pf-trust svg,.pf-facts svg{width:16px;height:16px;vertical-align:middle}
.pf-facts .pf-review,.pf-facts .pf-modality,.pf-languages,.pf-languages span{display:flex;align-items:center;gap:6px}
.pf-review{min-height:44px}.pf-facts .pf-modality{gap:8px}.pf-modality svg{width:17px;color:var(--pf-primary)}
.pf-languages{flex-wrap:wrap;gap:8px 16px}.pf-languages span{gap:7px}.pf-languages img{width:24px;height:18px;border-radius:3px}
.pf-facts p{margin:8px 0}
.pf-facts .pf-excerpt{margin:16px 0 0;max-width:640px;white-space:pre-line;font:15px/24px "HeraSans",sans-serif}
.pf-action{font:13px "HeraSans-Bold",sans-serif}
.pf-chips{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:7px;margin-top:18px}
.pf-chips span{background:var(--pf-card);border-radius:8px;padding:7px 12px;font:12px/19px "HeraSans-Bold",sans-serif}
.pf-summary{background:var(--pf-card);border:1px solid var(--pf-border);border-radius:20px;padding:16px;display:grid;gap:10px;font:14px/21px "HeraSans",sans-serif}
.pf-summary small{display:block;color:var(--pf-primary);font:10px/16px "HeraSans-Bold",sans-serif;letter-spacing:1.3px}
.profile-page .pf-summary h2{margin:3px 0 0;font:26px/34px "HeraDisplay",serif;letter-spacing:normal}
.pf-summary strong{font:28px/34px "HeraSans-Bold",sans-serif}
.pf-summary .pf-next{display:flex;align-items:center;gap:10px;border-top:1px solid var(--pf-border);padding-top:12px;font-family:"HeraSans-Bold",sans-serif}
.pf-next svg{width:19px;height:19px;color:var(--pf-primary)}
.pf-summary .seo-button{font-size:13px;min-height:44px;padding:10px 12px}
.pf-content{margin-top:32px}.pf-content section{margin-bottom:24px}
@media(min-width:1200px){.pf-layout{grid-template-columns:minmax(0,1fr) 420px}.pf-hero{grid-template-columns:240px minmax(0,1fr)}.pf-chips{display:none}}
@media(width < 768px){.pf-hero{grid-template-columns:120px minmax(0,1fr);grid-template-rows:auto;column-gap:16px}.pf-portrait{grid-row:1;border-radius:16px;font-size:40px}.pf-identity{padding:0}.pf-heading{flex-wrap:wrap}.pf-identity .pf-heading h1{min-width:100px;font-size:28px;line-height:35px;letter-spacing:-.4px}.pf-facts{grid-column:1/-1}}
`;

const shareIcon = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="18" cy="5" r="3"/><circle cx="5" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8 10.5 7.3-4m-7.3 7 7.3 4"/></svg>';

export function profileHtml(data: PublicProfile, bookingHref?: string, optionId?: string | null): string {
  const name = data.user.name;
  const avatar = data.user.avatar ?? data.avatar;
  const photo = avatar ? safeImage(getCloudinaryProfileImageUrl(avatar, 600, 750)) : '';
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  const areas = [...data.matchingProfile.specialties ?? [], ...data.matchingProfile.customSpecialties ?? []].map(specialtyLabel);
  const modalities = [data.offersOnline && 'Online', data.offersInPerson && 'Presencial', data.offersPhone && 'Teléfono'].filter(Boolean);
  const languages = getProfileLanguages({ languagesSpoken: data.languagesSpoken, languages: [data.matchingProfile.language ?? []].flat() });
  const languageItems = languages.map(label => {
    const code = PROFESSIONAL_LANGUAGE_OPTIONS.find(item => item.label === label)?.value;
    const flag = code && languageFlags[code];
    return `<span>${flag ? `<img alt="" width="24" height="18" src="/assets/language-flags/${flag}.svg">` : directoryIcons['globe-outline']}${escapeHtml(label)}</span>`;
  }).join('');
  const excerpt = publicProfileExcerpt(data.description);
  const options = data.publicOptions ?? [];
  const option = options.find(item => item.optionId === optionId) ?? options[0];
  const duration = option?.durationMinutes ?? data.slotDuration;
  const services = options.map(item => `<li><strong>${escapeHtml(item.serviceName?.trim() || 'General')}</strong> · ${escapeHtml(publicModalityLabel(item.modality))} · ${item.durationMinutes} min · ${publicProfilePrice(item.priceCents / 100)}</li>`).join('');
  const education = (data.education ?? []).map(item => [item.degree.trim(), item.institution.trim()].filter(Boolean).join(' · ')).filter(Boolean);
  const number = data.collegiateNumber?.trim();
  const verification = data.verificationStatus === 'VERIFIED'
    ? `<details><summary>${landingIcons['shield-checkmark-outline']}${number ? `Col. ${escapeHtml(number)}` : 'Verificado'}${landingIcons['chevron-down']}</summary>Colegiación revisada por HERA${number ? ` · N.º de colegiado: ${escapeHtml(number)}` : ''}</details>`
    : number ? `Col. ${escapeHtml(number)}` : '';
  const reviews = data.reviewCount == null ? '' : data.reviewCount > 0
    ? `${directoryIcons.star} ${data.rating?.toFixed(1).replace('.', ',') ?? ''} · ${data.reviewCount} ${data.reviewCount === 1 ? 'opinión' : 'opiniones'}`
    : directoryIcons['star-outline'] + (data.googleReviewSource ? 'Opiniones' : 'Aún sin reseñas');
  const modalityIcon = data.offersInPerson && data.officeCity ? directoryIcons['location-outline'] : data.offersPhone && !data.offersOnline ? directoryIcons['call-outline'] : landingIcons['videocam-outline'];
  const shareUrl = 'https://www.health-hera.com/especialista/' + encodeURIComponent(data.publicSlug || data.id);
  return pageFrame(`<nav class="pf-back" aria-label="Volver al directorio"><a href="/especialistas">${landingIcons['arrow-forward']}Todos los especialistas</a></nav>
    <div class="pf-layout"><section class="pf-hero">
      <div class="pf-portrait">${photo ? `<img src="${photo}" width="600" height="750" fetchpriority="high" alt="Fotografía de ${escapeHtml(name)}">` : escapeHtml(initials)}</div>
      <div class="pf-identity">${data.subscriptionBadge === 'HORIZONTE' ? '<div class="pf-badge">Horizonte · Presencia destacada</div>' : ''}
        <div class="pf-heading"><h1>${escapeHtml(name)}${data.age != null ? `<span> ·&nbsp;${data.age}&nbsp;años</span>` : ''}</h1>
          <a class="pf-share" aria-label="Compartir perfil por correo" href="mailto:?body=${encodeURIComponent(shareUrl)}">${shareIcon}</a></div>
        <p class="pf-role">${escapeHtml(getProfessionalTypeLabel(data.professionalType, data.professionalTypeLabel))}</p></div>
      <div class="pf-facts"><div class="pf-trust">${verification}${reviews ? `<span class="pf-review">${reviews}</span>` : ''}${data.yearsInPractice ? `<span>${data.yearsInPractice} ${data.yearsInPractice === 1 ? 'año' : 'años'} de experiencia</span>` : ''}</div>
        ${modalities.length ? `<p class="pf-modality">${modalityIcon} ${escapeHtml([...modalities, data.offersInPerson && data.officeCity?.trim()].filter(Boolean).join(' · '))}</p>` : ''}
        ${languages.length ? `<p class="pf-languages" role="group" aria-label="Idiomas: ${escapeHtml(languages.join(', '))}">${languageItems}</p>` : ''}
        ${excerpt ? `<p class="pf-excerpt">${escapeHtml(excerpt)}</p>` : ''}
        ${excerpt !== data.description.trim().replace(/\s+/g, ' ') ? `<a class="pf-action" href="#presentacion">Leer presentación completa ${landingIcons['chevron-down']}</a>` : ''}</div>
      ${areas.length ? `<div class="pf-chips">${areas.slice(0, 3).map(area => `<span>${escapeHtml(area)}</span>`).join('')}${areas.length > 3 ? `<a class="pf-action" href="#especialidades">Ver todas (+${areas.length - 3})</a>` : ''}</div>` : ''}
    </section><aside class="pf-summary"><div><small>UN ESPACIO PARA TI</small><h2>Tu próxima sesión</h2></div>
      <div><strong>${publicProfilePrice(option ? option.priceCents / 100 : data.pricePerSession)}</strong> ${duration ? `· sesión de ${duration} min` : 'por sesión'}</div>
      ${option ? `<div>${escapeHtml(option.serviceName ?? 'General')} · ${escapeHtml(publicModalityLabel(option.modality))}</div>` : ''}
      <div class="pf-next">${landingIcons['calendar-outline']}${escapeHtml(publicAvailabilityLabel(data.nextAvailable))}</div>
      ${data.firstVisitFree ? `<div>Primera sesión gratuita${data.firstVisitDurationMinutes ? ` · ${data.firstVisitDurationMinutes} min` : ''}</div>` : ''}
      ${bookingHref && modalities.length ? `<a class="seo-button" href="${escapeHtml(bookingHref)}">Consultar horarios</a>` : ''}</aside></div>
    <div class="pf-content">${data.description.trim() ? `<section id="presentacion"><h2>Conoce su forma de trabajar</h2><p class="seo-bio">${escapeHtml(data.description)}</p></section>` : ''}
    ${areas.length ? `<section id="especialidades"><h2>Especialidades</h2><p>${escapeHtml(areas.join(' · '))}</p></section>` : ''}
    <section><h2>Servicios y tarifas</h2>${services ? `<ul>${services}</ul>` : `<p>${publicProfilePrice(data.pricePerSession)} por sesión${data.slotDuration ? ` · ${data.slotDuration} min` : ''}</p>`}</section>
    ${education.length ? `<section><h2>Formación</h2><ul>${education.map(label => `<li>${escapeHtml(label)}</li>`).join('')}</ul></section>` : ''}</div>`, 'profile');
}
