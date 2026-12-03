import { publicContactEmail, publicContactHref } from "../constants/publicFooter";

export const professionalContactHtml = `<a class="pro-mail" href="${publicContactHref}" aria-label="Escribir al equipo de HERA por correo" title="${publicContactEmail}">
  <span class="pro-mail-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/></svg></span>
  <span class="pro-mail-copy"><small>Equipo HERA</small><strong>Escríbenos</strong></span>
</a>`;

export const professionalContactCss = `
a.pro-mail { position:fixed; z-index:12; right:max(18px,env(safe-area-inset-right)); bottom:calc(16px + env(safe-area-inset-bottom)); display:inline-flex; align-items:center; gap:9px; padding:6px 16px 6px 6px; border:1px solid var(--pub-border); border-radius:40px; background:var(--pub-surface); color:var(--pub-text); text-decoration:none; box-shadow:0 4px 20px rgb(23 50 39 / 16%); font-family:HeraSans,sans-serif }
.pro-mail-icon { width:38px; height:38px; display:grid; place-items:center; background:var(--pub-action); color:var(--pub-on-action); border-radius:50% }
.pro-mail-icon svg { width:20px; height:20px }
.pro-mail-copy small,.pro-mail-copy strong { display:block; line-height:1.2 }
.pro-mail-copy small { font-size:11px; color:var(--pub-muted) }
.pro-mail-copy strong { font:15px/1.2 HeraSans-Bold,sans-serif }
.pro-mail:hover strong { text-decoration:underline }
.pro-mail:focus-visible { outline:3px solid var(--pub-focus); outline-offset:3px }
@media(max-width:600px) {
  a.pro-mail { right:max(10px,env(safe-area-inset-right)); bottom:calc(10px + env(safe-area-inset-bottom)); padding:4px; gap:0 }
  .pro-mail-copy { display:none }
}
`;
