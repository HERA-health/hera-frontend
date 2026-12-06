export const professionalContactCss = `
.pro-contact * { box-sizing:border-box }
.pro-contact button { cursor:pointer }
.pro-contact :focus-visible { outline:3px solid var(--pub-focus); outline-offset:3px }
.pro-contact-trigger { position:fixed; z-index:12; right:max(18px,env(safe-area-inset-right)); bottom:calc(16px + env(safe-area-inset-bottom)); display:inline-flex; align-items:center; gap:9px; padding:6px 16px 6px 6px; border:1px solid var(--pub-border); border-radius:40px; background:var(--pub-surface); color:var(--pub-text); text-align:left; box-shadow:0 4px 20px rgb(23 50 39 / 16%) }
.pro-contact-icon { width:38px; height:38px; display:grid; place-items:center; background:var(--pub-action); color:var(--pub-on-action); border-radius:50% }
.pro-contact-icon svg { width:20px; height:20px }
.pro-contact-trigger small,.pro-contact-trigger strong { display:block }
.pro-contact-trigger small { font:11px/1.2 HeraSans,sans-serif; color:var(--pub-muted) }
.pro-contact-trigger strong { font:15px/1.2 HeraSans-Bold,sans-serif }
.pro-contact-trigger:hover strong { text-decoration:underline }
.pro-contact-dialog { position:fixed; inset:auto max(18px,env(safe-area-inset-right)) calc(16px + env(safe-area-inset-bottom)) auto; margin:0; width:min(440px,calc(100% - 36px)); max-width:none; max-height:calc(100dvh - 32px - env(safe-area-inset-bottom)); padding:0; overflow:auto; overscroll-behavior:contain; border:1px solid var(--pub-border); border-radius:20px; background:var(--pub-surface); color:var(--pub-text); box-shadow:0 18px 56px rgb(19 38 31 / 22%); font:15px/1.45 HeraSans,sans-serif }
.pro-contact-dialog::backdrop { background:rgb(18 32 25 / 40%) }
.pro-contact-panel { padding:24px }
.pro-contact-heading { display:grid; grid-template-columns:1fr 44px; column-gap:12px; align-items:start }
.pro-contact .pro-contact-heading h2 { margin:2px 0 0; font:30px/1.13 HeraDisplay,Georgia,serif; letter-spacing:-.02em; text-wrap:balance }
.pro-contact .pro-contact-heading h2:focus { outline:none }
.pro-contact-close { display:grid; place-items:center; width:44px; height:44px; padding:0; border:1px solid var(--pub-border); border-radius:50%; background:transparent; color:var(--pub-text) }
.pro-contact-close:hover { background:var(--pub-sage) }
.pro-contact-close svg { width:19px; height:19px }
.pro-contact .pro-contact-intro { margin:8px 0 18px; color:var(--pub-muted) }
.pro-contact-fields { display:grid; gap:12px; margin:0; padding:0; border:0; min-width:0 }
.pro-contact-fields label { display:grid; gap:5px; font:14px/1.35 HeraSans-Bold,sans-serif }
.pro-contact-fields input,.pro-contact-fields textarea { display:block; width:100%; min-width:0; min-height:44px; padding:10px 12px; border:1px solid var(--pub-muted); border-color:color-mix(in srgb,var(--pub-muted) 78%,var(--pub-border)); border-radius:9px; background:var(--pub-bg); color:var(--pub-text); font:16px/1.35 HeraSans,sans-serif }
.pro-contact-fields textarea { min-height:88px; resize:vertical }
.pro-contact-fields :is(input,textarea):focus { border-color:var(--pub-focus) }
.pro-contact .pro-contact-note { margin:0; color:var(--pub-muted); font:13px/1.4 HeraSans,sans-serif }
.pro-contact .pro-contact-privacy { margin-top:14px }
.pro-contact-privacy a { color:var(--pub-link); text-decoration:underline; text-underline-offset:3px }
.pro-contact .pro-contact-error { margin:14px 0 0; padding:9px 12px; border-inline-start:3px solid var(--pub-action); background:var(--pub-sage); color:var(--pub-text) }
.pro-contact-action { width:100%; min-height:46px; margin-top:16px; padding:10px 14px; border:1px solid transparent; border-radius:10px; background:var(--pub-action); color:var(--pub-on-action); font:15px/1.4 HeraSans-Bold,sans-serif }
.pro-contact-action:hover:enabled { filter:brightness(.93) }
.pro-contact-action:disabled { opacity:.65; cursor:wait }
.pro-contact-status { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap }
@media(max-width:600px) {
  .pro-contact-trigger { right:max(10px,env(safe-area-inset-right)); bottom:calc(10px + env(safe-area-inset-bottom)); padding:4px 12px 4px 4px; gap:7px }
  .pro-contact-trigger small { display:none }
  .pro-contact-dialog { inset:auto max(8px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left)); margin-inline:auto; width:auto; max-width:440px; max-height:calc(100dvh - 16px - env(safe-area-inset-bottom)) }
  .pro-contact-panel { padding:18px }
  .pro-contact .pro-contact-heading h2 { font-size:27px }
}
`;
