export const professionalSceneCss = `
/* The first screen pairs HERA’s public profile with a week from the same practice. */
.pro-page .pro-hero h1 { font-size:clamp(38px,3.8vw,60px); max-width:22ch; line-height:1.04 }
.pro-software .pro-hero { align-items:center }
.pro-hero-copy .pro-terms { vertical-align:middle }
.pro-page .pro-hero-copy>p { max-width:50ch }
.portrait-verification svg,.scene-appointment svg { width:18px; height:18px; flex:none; fill:currentColor }
.professional-portrait { display:grid; grid-template-columns:minmax(115px,.72fr) minmax(0,1.3fr); gap:clamp(18px,2.1vw,32px); padding:clamp(18px,2vw,32px); align-items:center }
.professional-portrait>img { width:100%; height:clamp(168px,15vw,220px); object-fit:cover; object-position:50% 34%; border-radius:12px 52px 12px 12px }
.portrait-verification { display:inline-flex; align-items:center; gap:6px; color:var(--pub-link); font:13px/1.35 HeraSans-Bold,sans-serif }
.professional-portrait strong { display:block; font:clamp(27px,2.6vw,41px)/1.12 HeraDisplay,Georgia,serif; margin-top:9px; letter-spacing:-.03em }
.pro-page .professional-portrait p { margin:4px 0 0; font-size:15px; line-height:1.45 }
.pro-page .professional-portrait .portrait-description { margin:14px 0 }
.portrait-terms { display:flex; flex-wrap:wrap; justify-content:space-between; gap:4px 12px; border-top:1px solid var(--pub-border); padding-top:10px; font-size:13px }
.pro-page label:has(input:focus-visible) { outline:3px solid var(--pub-focus); outline-offset:3px }
.pro-page .calendar-scene { margin:0; padding:14px 18px }
.calendar-heading,.scene-appointment { display:flex; align-items:center; gap:8px }
.calendar-heading { justify-content:space-between; font-size:13px; color:var(--pub-muted); margin-bottom:10px }
.calendar-heading strong { font:18px/1.3 HeraSans-Bold,sans-serif; color:var(--pub-text) }
.week-days,.week-slots { display:grid; grid-template-columns:37px repeat(5,minmax(0,1fr)) }
.week-days { border-bottom:1px solid var(--pub-border) }
.week-days>div { text-align:center; font-size:12px; line-height:18px }
.week-days b { display:block; width:24px; line-height:24px; margin:2px auto 5px }
.current-day { color:var(--pub-on-action); background:var(--pub-action); border-radius:50% }
.week-slots { grid-template-rows:repeat(3,40px); position:relative }
.week-hours { grid-column:1; grid-row:1/4; display:grid; grid-template-rows:repeat(3,1fr); font-size:10px; color:var(--pub-muted); padding-top:5px }
.week-paper { grid-column:2/7; grid-row:1/4; background-image:linear-gradient(to right,var(--pub-border) 1px,transparent 1px),linear-gradient(to top,var(--pub-border) 1px,transparent 1px); background-size:20% 100%,100% 33.333% }
.week-slot { position:relative; margin:2px; min-width:0; cursor:pointer }
.week-slot input,.feature-options input,.preview-switch input { position:absolute; width:1px; height:1px; opacity:0 }
.week-slot>span { display:flex; height:100%; padding:2px 6px; flex-direction:column; justify-content:center; border-radius:3px; border-left:3px solid var(--pub-link); background:var(--pub-sage); transition:background .16s ease,color .16s ease }
.week-slot:has(:checked)>span { color:var(--pub-on-action); background:var(--pub-action) }
.week-slot b,.week-slot small { font:12px/1.23 HeraSans-Bold,sans-serif; overflow:hidden; text-overflow:ellipsis }
.week-slot small { font:11px/1.2 HeraSans,sans-serif }
.scene-appointment { background:var(--pub-warm); text-decoration:none; padding:8px 11px; border-radius:8px; margin-top:8px }
.slot-detail { display:none }
.slot-detail small,.slot-detail strong { display:block; font-size:13px; line-height:1.4 }
.slot-detail small { font-size:12px; color:var(--pub-muted) }
.zoom-hint { margin-left:auto; font-size:13px; text-decoration:underline; white-space:nowrap }
.preview-switch,.feature-options { display:flex; align-items:center; flex-wrap:wrap; gap:16px; border:0; padding:0; margin:0 }
.preview-switch { margin:5px 16px 8px; border-bottom:1px solid var(--pub-border) }
.preview-switch label,.feature-options label { position:relative; display:inline-flex; align-items:center; min-height:42px; cursor:pointer; padding:3px 1px; border-bottom:2px solid transparent; color:var(--pub-muted); font:14px/1.3 HeraSans,sans-serif }
.preview-switch label:has(:checked),.feature-options label:has(:checked) { color:var(--pub-link); border-color:currentColor; font-family:HeraSans-Bold,sans-serif }
:is(.directory-views,.demo-window) [data-example="second"],.directory-views:has(.preview-switch input[value="1"]:checked) [data-example="first"],.demo-window:has(.preview-switch input[value="1"]:checked) [data-example="first"],.ledger:has(.preview-switch input[value="1"]:checked) [data-paid="true"] { display:none }
.directory-views:has(.preview-switch input[value="1"]:checked) [data-example="second"],.demo-window:has(.preview-switch input[value="1"]:checked) [data-example="second"] { display:block }
.directory-views .preview-switch { margin:0 0 12px }
.pro-session-note { padding:15px 20px; background:var(--pub-sage); border-left:3px solid var(--pub-link); margin:12px }
.pro-session-note span,.invoice-row small { display:block; font-size:13px; color:var(--pub-muted) }
.ledger { padding:8px 20px 16px }
.ledger .preview-switch { margin:2px 0 }
.invoice-row { display:grid; grid-template-columns:minmax(0,1fr) auto 76px; gap:10px; align-items:center; padding:7px 0; border-bottom:1px solid var(--pub-border); font-size:14px }
.invoice-row em { font-style:normal; font-size:12px; text-align:center; background:var(--pub-warm); border-radius:4px; padding:3px }
.invoice-row[data-paid="true"] em { background:var(--pub-sage) }
.pro-choices .choice-card:hover .choice-directory,.pro-choices .choice-card:hover .choice-calendar { transform:translateY(-3px) }
.choice-directory,.choice-calendar { transition:transform .2s ease-out }
.practice-tasks { padding:clamp(25px,4vw,60px) 0; border-top:1px solid var(--pub-border) }
.practice-tasks>header { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; column-gap:18px }
.practice-tasks h2 { margin:6px 0 16px }
.feature-options { border-bottom:1px solid var(--pub-border); margin:0 0 24px; column-gap:26px }
.feature-options label { font-size:16px }
.feature-panel { display:none; grid-template-columns:minmax(0,.84fr) minmax(0,1.16fr); align-items:center; gap:clamp(30px,5vw,85px) }
.feature-panel h3 { font:clamp(26px,2.5vw,38px)/1.14 HeraDisplay,Georgia,serif; margin:8px 0 15px }
.feature-panel p { margin-bottom:12px; max-width:54ch }
.catalog-heading { padding:clamp(24px,4vw,48px) 0 16px; max-width:760px }
.catalog-heading>a { color:var(--pub-link); text-underline-offset:4px; font-size:14px }
.pro-features main .feature-group h2 { font-size:clamp(24px,2.2vw,32px); margin:0 0 12px; padding:0 10px 12px; border-bottom:1px solid var(--pub-border) }
.pro-features main .feature-grid { gap:28px 20px; margin-bottom:40px }
.pro-features main .pro-feature:hover,.pro-features main .pro-feature:focus-visible { background:var(--pub-surface); box-shadow:0 2px 10px #142c2012 }
.pro-page .features-link { margin:18px 0; text-decoration:underline; text-underline-offset:4px }
.practice-tasks .features-link { margin:0 0 12px }
.pro-section[id] { scroll-margin-top:96px }
@media(max-width:1039px) { .pro-tour-step { scroll-margin-top:148px } }
:is(.feature-options,.preview-switch) label:has(:focus-visible) { outline:2px solid var(--pub-link); outline-offset:2px }
.pro-example { --inset:clamp(16px,2vw,28px); font:16px/1.45 HeraSans,sans-serif }
.pro-example .pro-window-title { padding-inline:var(--inset); background:var(--pub-sage) }
.pro-example .preview-switch { margin:6px var(--inset) 0; gap:0 18px }
.pro-example .preview-switch label { font-size:15px; flex-shrink:1 }
.pro-example .example-body { padding:18px var(--inset) var(--inset); margin:0 }
.example-body b,.example-body strong { font-family:HeraSans-Bold,sans-serif; font-weight:400 }
.pro-page .example-body p { max-width:none; font-size:15px; margin:4px 0 14px }
.example-score { display:flex; gap:18px; align-items:center; margin-bottom:14px }
.example-score strong { font:46px/1.1 HeraDisplay,Georgia,serif; color:var(--pub-link) }
.example-score .rating-star { width:30px; height:30px; fill:var(--pub-link); margin-right:-8px }
.example-score span { font-size:14px; color:var(--pub-muted) }
.example-score b { display:block; font-size:16px; color:var(--pub-text) }
.source-row { display:flex; justify-content:space-between; gap:8px; border-top:1px solid var(--pub-border); padding:10px 0; font-size:15px }
.pro-page .example-body .example-result { background:var(--pub-sage); border-radius:10px; margin:12px 0 0; padding:12px 15px; font-size:14px; color:var(--pub-text) }
.referral-steps { list-style:none; counter-reset:step }
.referral-steps li { position:relative; padding:6px 0 6px 46px; counter-increment:step }
.referral-steps li+li { margin-top:10px }
.referral-steps li::before { content:counter(step); display:grid; place-items:center; position:absolute; left:0; top:6px; width:32px; height:32px; border-radius:50%; background:var(--pub-sage); color:var(--pub-link); font-family:HeraSans-Bold,sans-serif }
.referral-steps span { display:block; color:var(--pub-muted); font-size:15px }
@media(max-width:1050px) {
  .pro-features main .feature-grid { grid-template-columns:repeat(2,minmax(0,1fr)) }
}
@media(max-width:760px) {
  .pro-dialog .pro-zoom { overflow:auto; max-height:65dvh; overscroll-behavior:contain }
  .pro-zoom img:not([src*="/directory-mobile-"]) { min-width:1000px; max-height:none }
  .pro-dialog .pro-zoom img[src*="/assistant-"] { min-width:min(1000px,235vw) }
  .pro-dialog .pro-pan-hint { display:block; margin-bottom:8px; font-size:14px }
}
@media(min-width:761px) { .pro-dialog .pro-pan-hint { display:none } }
@media(max-width:600px) {
  .pro-features main .feature-grid { grid-template-columns:1fr }
  .pro-features main .feature-group h2 { margin-bottom:6px }
  .pro-example .preview-switch { gap:0 10px; flex-wrap:nowrap }
  .pro-example .preview-switch label { font-size:14px; padding-block:8px }
  .demo-controls button[data-view] { font-size:13px; padding-inline:clamp(5px,2vw,12px) }
}
@media(max-width:365px) {
  .pro-hero-copy .pro-actions .secondary,.pro-hero-copy .pro-terms { font-size:13px }
  .demo-controls { gap:4px }
  .demo-controls button[data-view] { padding-inline:5px }
}
/* Keep prices and safeguards readable before any interaction or hydration. */
.pro-page .pro-offer { grid-column:1/-1; display:grid; grid-template-columns:auto auto; justify-content:start; margin:18px 0 0; border-block:1px solid var(--pub-border); padding:12px 0; gap:clamp(12px,2vw,32px) }
.pro-offer div+div { border-left:1px solid var(--pub-border); padding-left:clamp(12px,2vw,32px) }
.pro-offer dt { color:var(--pub-muted); font:14px/1.4 HeraSans-Bold,sans-serif }
.pro-offer dd { margin:2px 0 0; font-size:14px; line-height:1.45 }
.pro-offer dd:last-child { color:var(--pub-muted); font-size:13px }
.pro-hero-copy .pro-offer strong { white-space:nowrap; font:clamp(25px,2.1vw,34px)/1.2 HeraDisplay,Georgia,serif }
.pro-software .pro-hero { padding-bottom:24px; row-gap:24px }
.pro-offer dd>span { white-space:nowrap }
.trust-strip { grid-column:1/-1; display:flex; flex-wrap:wrap; align-items:center; gap:8px 26px; background:var(--pub-sage); border-radius:12px; padding:14px 22px; margin-bottom:0; text-decoration:none; line-height:1.4 }
.trust-strip span { display:inline-flex; align-items:center; gap:8px; font-family:HeraSans-Bold,sans-serif }
.trust-strip svg,.trust-symbol svg { width:23px; height:23px; flex:none }
.trust-strip svg:not([stroke]),.trust-symbol svg:not([stroke]) { fill:currentColor }
.trust-strip b { margin-left:auto; font-size:14px; text-decoration:underline }
.clinical-trust { padding:clamp(22px,3vw,44px); border-radius:20px; background:var(--pub-sage); scroll-margin-top:100px }
.clinical-trust h2 { margin:6px 0 23px }
.trust-facts { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:12px }
.trust-facts article { border-radius:14px; padding:clamp(16px,1.8vw,26px); background:var(--pub-surface) }
.trust-facts .trust-law { background:var(--pub-action); color:var(--pub-on-action) }
.trust-facts .trust-law p { color:inherit }
.trust-symbol { display:inline-grid; place-items:center; width:42px; height:42px; border-radius:12px; background:var(--pub-sage); color:var(--pub-link) }
.trust-facts h3 { margin:16px 0 8px; font:20px/1.2 HeraSans-Bold,sans-serif }
.trust-facts p { margin:0; font-size:15px; line-height:1.5 }
.trust-law a,.trust-links a { display:inline-flex; align-items:center; min-height:42px; font-size:14px }
.trust-links { display:flex; flex-wrap:wrap; gap:4px 20px; margin-top:10px }
@media(max-width:980px) { .trust-facts { grid-template-columns:repeat(2,minmax(0,1fr)) } }
@media(max-width:600px) {
  .pro-page .pro-offer { margin:10px 0 6px; padding:10px 0; grid-template-columns:minmax(0,1fr) minmax(0,1.15fr); gap:9px }
  .pro-offer dd>span { display:block; font-size:12px }
  .pro-offer dt,.pro-offer dd { font-size:13px }
  .pro-offer dd:last-child { font-size:12px }
  .pro-software .pro-hero { row-gap:14px }
  .trust-strip { order:1; padding:10px 12px; gap:6px 14px; font-size:14px }
  .trust-strip span { gap:5px; font-size:12px }
  .trust-strip svg { width:16px; height:16px }
  .trust-strip b { font-size:12px; margin-left:0 }
  .trust-facts { grid-template-columns:1fr }
  .trust-facts article { display:grid; grid-template-columns:38px 1fr; gap:4px 12px }
  .trust-symbol { grid-row:1/3; width:36px; height:36px }
  .trust-facts h3 { margin:0; font-size:17px }
  .trust-facts p,.trust-law a { grid-column:2 }
}
.tour-pager { display:flex; align-items:center; gap:10px; justify-content:space-between; font-size:12px; color:var(--pub-muted); margin-bottom:12px }
.tour-pager div { display:flex; gap:6px }
.tour-pager a { display:inline-grid; place-items:center; width:40px; height:40px; background:var(--pub-sage); color:var(--pub-text); border-radius:8px; text-decoration:none }
.pro-dialog img { aspect-ratio:auto 8/5 }
.pro-dialog img[src*="/directory-desktop-"] { aspect-ratio:auto 1440/526 }
.pro-dialog img[src*="/directory-mobile-"] { aspect-ratio:auto 340/874 }
@media(max-width:760px) {
  .pro-page .pro-hero h1 { font-size:clamp(31px,9vw,44px); line-height:1.07 }
  .professional-portrait { grid-template-columns:minmax(86px,.76fr) minmax(0,1.24fr); gap:14px; padding:15px }
  .professional-portrait>img { height:150px; border-top-right-radius:34px }
  .professional-portrait strong { font-size:26px; margin-top:6px }
  .pro-page .professional-portrait p { font-size:14px }
  .portrait-terms,.portrait-verification { font-size:12px }
  .pro-page .calendar-scene { padding:10px 8px }
  .week-days,.week-slots { grid-template-columns:28px repeat(5,minmax(0,1fr)) }
  .week-slot>span { padding:2px 3px }
  .week-slot b { font-size:11px }
  .feature-panel { grid-template-columns:minmax(0,1fr) }
  .feature-panel { gap:15px }
  .feature-options { gap:2px 16px; margin-bottom:12px }
  .feature-options label { font-size:14px }
}

.directory-sample { height:clamp(145px,16vw,225px); border-radius:14px; padding:16px }
@media(max-width:600px) {
  .professional-portrait { grid-template-columns:90px minmax(0,1fr); grid-template-areas:"photo identity" "bio bio" "terms terms"; gap:12px 16px; padding:18px }
  .portrait-copy { display:contents }
  .professional-portrait>img { grid-area:photo; height:106px; border-top-right-radius:30px }
  .portrait-identity { grid-area:identity }
  .professional-portrait .portrait-description { grid-area:bio }
  .pro-page .professional-portrait .portrait-description { margin:0 }
  .portrait-terms { grid-area:terms; padding-top:9px }
}
`;
