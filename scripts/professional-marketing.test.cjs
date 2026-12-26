const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
require("./prepare-web.cjs").compilePublicHtml();
const {
  professionalPages,
  marketingCaptures,
} = require("../.seo-build/seo/professionalContent");
const {
  directoryCapturePath,
  professionalHtml,
  professionalTourHtml,
} = require("../.seo-build/seo/professionalPresentation");
const {
  publicThemeBoot,
  publicHeaderHtml,
} = require("../.seo-build/seo/publicNavigation");
test("nine distinct professional intents with crawlable actions and a single main heading", () => {
  assert.equal(Object.keys(professionalPages).length, 9);
  const titles = new Set();
  for (const [id, page] of Object.entries(professionalPages)) {
    const html = professionalHtml(id, "/profile-example.webp");
    assert.match(html, /href="\/register\?userType=PROFESSIONAL"/);
    for (const [, asset] of html.matchAll(/--shot-(?:light|dark):url\('([^']+)'\)/g))
      assert.ok(fs.existsSync("public" + asset), "Missing detail " + asset);
    if (id === "directory") {
      assert.ok(html.includes('href="/especialistas"') && html.includes("Cómo aparecer en el directorio"));
      assert.match(html, /data-capture="directory"/);
      for (const layout of ["desktop", "mobile", "detail"])
        for (const mode of ["light", "dark"])
          assert.ok(fs.existsSync("public" + directoryCapturePath(layout, mode)));
    }
    else if (id === "features") assert.match(html, /class="feature-grid"/);
    else if (id === "assistant") assert.match(html, /href="\/legal\/hera-ia"/);
    else if (id !== "software") assert.ok(html.includes(`href="/profesionales/recorrido#tour-${id === "patients" ? "record" : id}"`));
    assert.equal((html.match(/<h1>/g) || []).length, 1);
    assert.ok(html.includes(page.heading));
    if (id === "software") {
      assert.match(html, /Consulta las tarifas y la prueba en planes/);
      assert.doesNotMatch(html, /€.+mes \+ IVA|\d+ mes(?:es)? de prueba gratuita/);
      assert.match(html, /href="#proteccion-de-datos"/);
      assert.ok(html.includes('href="/legal/condiciones-profesionales"') && html.includes('href="/legal/privacidad"'));
    }
    assert.doesNotMatch(html, /mailto:/);
    titles.add(page.title);
    if (id !== "features") assert.match(html, /Datos de demostración/);
    if (["agenda", "patients", "billing", "software"].includes(id)) assert.match(html, /width="1600" height="1000"/);
    assert.match(html, /href="\/planes"/);
    assert.doesNotMatch(html, /software-clinicas-psicologia/);
    for (const href of [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]))
      assert.ok(href.startsWith("/") || href.startsWith("#") || href === "mailto:herahealthtech@gmail.com");
  }
  assert.equal(titles.size, 9);
});
test("professional features point to published pages and existing examples", () => {
  const { featureGroups } = require("../.seo-build/constants/professionalNavigation");
  const { publicBarHtml } = require("../.seo-build/seo/publicBar");
  const header = publicBarHtml("professional", false);
  const catalog = professionalHtml("features", "");
  assert.doesNotMatch(header + catalog, /en desarrollo|en construcción|previsto|próximamente|undefined/i);
  assert.match(header, /href="\/funcionalidades"/);
  const pages = new Map(Object.entries(professionalPages).map(([id,p]) => [p.path, professionalHtml(id,"")]));
  pages.set("/profesionales/recorrido", professionalTourHtml());
  for (const { items } of featureGroups) {
    for (const { href, catalogOnly } of items) {
      assert.ok(catalog.includes('href="' + href + '"'), href);
      if (!catalogOnly) assert.ok(header.includes('href="' + href + '"'), href);
      const [path,id] = href.split("#");
      assert.ok(pages.has(path), path);
      if (id) assert.ok(pages.get(path).includes('id="' + id + '"'), href);
    }
  }
  const main = pages.get("/software-para-psicologos");
  assert.equal((main.match(/class="feature-panel"/g) || []).length, 6);
  for (const id of ["reviews", "assistant", "network"]) {
    assert.ok(main.includes('href="' + professionalPages[id].path + '"'));
    for (const html of [main, pages.get(professionalPages[id].path)]) {
      assert.ok(html.includes('data-capture="' + id + '"'));
      assert.doesNotMatch(html, /\/novedades\/(asistente|resenas)\.png/);
    }
    assert.ok(pages.get("/profesionales/recorrido").includes('id="tour-' + id + '"'));
  }
});
test("patient navigation respects the destinations available in the active stack", () => {
  const { publicBarHtml } = require("../.seo-build/seo/publicBar");
  const header = (hasLanding, hasQuestionnaire) =>
    publicBarHtml("patient", true, "directory", { hasLanding, hasQuestionnaire });
  assert.doesNotMatch(header(false, false), /href="(?:\/\?section=|\/cuestionario)/);
  assert.match(header(false, true), /href="\/cuestionario"/);
  assert.match(header(true, true), /href="\/\?section=howItWorks"/);
  assert.match(header(false, false), /href="\/software-para-psicologos"/);
});

test("all published product captures are accounted for after either export", () => {
  const dir = "public/marketing/product/";
  const manifest = JSON.parse(fs.readFileSync(dir + "manifest.json", "utf8"));
  assert.deepEqual(manifest.files.map(entry => entry.file).sort(),
    fs.readdirSync(dir).filter(name => name.endsWith(".webp")).sort());
  for (const entry of manifest.files) {
    const bytes = fs.readFileSync(dir + entry.file);
    assert.equal(entry.bytes, bytes.length, entry.file);
    assert.equal(entry.sha256, require("node:crypto").createHash("sha256").update(bytes).digest("hex"), entry.file);
  }
});

test("tour covers the eleven actual product areas and uses dedicated marketing assets", () => {
  assert.deepEqual(
    marketingCaptures.map((x) => x.id),
    [
      "home",
      "agenda",
      "patients",
      "record",
      "documents",
      "billing",
      "availability",
      "statistics",
      "reviews",
      "assistant",
      "network",
    ],
  );
  const html = professionalTourHtml();
  assert.ok(!html.includes("/onboarding/"));
  assert.ok(!html.includes("autoplay"));
  assert.ok(!html.includes('class="pro-breadcrumb"'));
  assert.match(html, /class="pro-tour-workspace"/);
  for (const shot of marketingCaptures) {
    const start = html.indexOf(`<section class="pro-tour-step" id="tour-${shot.id}"`);
    assert.notEqual(start, -1);
    const panel = html.slice(start, html.indexOf("</section>", start));
    assert.ok(panel.includes('data-capture="' + shot.id + '"'));
    assert.match(panel, /width="1600" height="1000"/);
    assert.doesNotMatch(panel, /pro-example|preview-switch/);
    for (const theme of ["light", "dark"]) {
      for (const size of [960, 1600]) {
        const image = `/marketing/product/${shot.id}-${theme}-${size}.webp`;
        assert.ok(panel.includes(image) && fs.existsSync("public" + image), image);
      }
    }
    assert.ok(panel.includes(shot.heading) && panel.includes(shot.detail));
    assert.ok(panel.includes(`href="${professionalPages[shot.relatedPage].path}"`));
  }
});
test("theme initializes before mounting from preference or system; audiences have distinct navigation", () => {
  assert.match(publicThemeBoot, /localStorage/);
  assert.match(publicThemeBoot, /matchMedia/);
  const header = publicHeaderHtml();
  assert.match(header, /Funcionalidades/);
  assert.match(header, /class="pub-moon"><svg\b/);
  assert.match(header, /class="pub-sun"><svg\b/);
  const rewrites = JSON.parse(fs.readFileSync("vercel.json", "utf8")).rewrites;
  assert.ok(
    !rewrites.some(
      (x) =>
        x.source === "/planes" &&
        x.destination === "/api/public-page?path=/planes",
    ),
  );
});
