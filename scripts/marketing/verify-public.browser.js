async (page) => {
  const browser = page.context().browser();
  const results = [];
  for (const width of [320, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 } });
    try {
      const current = await context.newPage();
      await current.goto("http://localhost:8088/software-para-psicologos");
      await current.locator("#hera-public-html").waitFor({ state: "detached" });
      await current.goto("http://localhost:8088/profesionales/recorrido#tour-record");
      await current.locator("#hera-public-html").waitFor({ state: "detached" });
      await current.locator("#tour-record").waitFor({ state: "visible" });
      const privacy = current.getByRole("button", { name: "Rechazar estadísticas de uso" });
      if (await privacy.isVisible()) await privacy.click();
      await current.reload();
      await current.locator("#hera-public-html").waitFor({ state: "detached" });
      await current.locator("#tour-record").waitFor({ state: "visible" });
      const nav = current.getByRole("navigation", { name: "Pantallas del recorrido" });
      await nav.getByRole("link", { name: /Facturación/ }).click();
      await current.locator("#tour-billing").waitFor({ state: "visible" });
      await current.reload();
      await current.locator("#hera-public-html").waitFor({ state: "detached" });
      await current.locator("#tour-billing").waitFor({ state: "visible" });
      await current.goBack();
      if (!current.url().endsWith("/software-para-psicologos"))
        throw new Error("The screen selector should not add page history entries.");
      await current.goForward();
      await current.locator("#hera-public-html").waitFor({ state: "detached" });
      await current.locator("#tour-billing").waitFor({ state: "visible" });
      if (await current.locator(".pro-tour-step:visible").count() !== 1)
        throw new Error("The tour must show exactly one selected screen.");
      const geometry = await current.evaluate(() => ({
        headingTop: document.querySelector("#tour-billing h2").getBoundingClientRect().top,
        headingLeft: document.querySelector("#tour-billing h2").getBoundingClientRect().left,
        navRight: document.querySelector(".pro-tour-nav").getBoundingClientRect().right,
        navBottom: document.querySelector(".pro-tour-nav").getBoundingClientRect().bottom,
        overflow: document.documentElement.scrollWidth > innerWidth,
      }));
      if (geometry.overflow || (width >= 1040 ? geometry.headingLeft < geometry.navRight : geometry.headingTop < geometry.navBottom))
        throw new Error("Tour navigation obscures content: " + JSON.stringify(geometry));
      await current.getByRole("link", { name: "Ampliar: Facturación", exact: true }).click();
      await current.getByRole("dialog").waitFor();
      const original = await current.getByRole("link", { name: "Abrir imagen a tamaño completo" }).getAttribute("href");
      if (!original.endsWith("/billing-light-1600.webp")) throw new Error("Wrong full-size capture.");
      if (width === 320 && !await current.locator(".pro-zoom").evaluate(el => el.scrollWidth > el.clientWidth))
        throw new Error("The mobile capture must be large enough to pan.");
      await current.keyboard.press("Escape");
      await current.getByRole("dialog").waitFor({ state: "hidden" });
      for (const step of ["reviews", "assistant", "network"]) {
        await nav.locator('a[href="#tour-' + step + '"]').click();
        const panel = current.locator("#tour-" + step);
        await panel.locator("a[data-capture]").click();
        const enlarged = current.locator(".pro-dialog[open] img");
        await enlarged.evaluate(image => image.decode());
        const valid = await enlarged.evaluate((image, id) =>
          image.src.endsWith("/" + id + "-light-1600.webp") &&
          image.naturalWidth === 1600 && image.naturalHeight === 1000, step);
        if (!valid) throw new Error("Missing full application capture for " + step);
        await current.keyboard.press("Escape");
        await current.locator(".pro-dialog").waitFor({ state: "hidden" });
      }
      results.push({ width, directLink: true, reload: true, history: true, imageDialog: true });
    } finally {
      await context.close();
    }
  }
  // A reader can scroll and open a FAQ while the application bundle is delayed.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  try {
    const current = await context.newPage();
    let catalogRequests = 0;
    current.on("request", req => {
      if (new URL(req.url()).pathname.endsWith("/subscriptions/plans")) catalogRequests++;
    });
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    await current.route("**/_expo/static/js/web/**", async (request) => { await gate; await request.continue(); });
    await current.goto("http://localhost:8088/software-para-psicologos", { waitUntil: "commit" });
    const question = current.locator("#hera-public-html .pro-faq summary").first();
    await question.waitFor();
    const publicOffer = await current.locator("#hera-public-html .pro-offer").innerText();
    if (!publicOffer.includes("€") || !publicOffer.includes("de prueba gratuita"))
      throw new Error("Missing catalog offer in the initial document");
    await current.evaluate(() => document.fonts.ready);
    await current.locator('#hera-public-html .feature-options label').nth(3).click();
    await question.click();
    const before = await question.evaluate((element) => element.getBoundingClientRect().y);
    release();
    await current.locator("#hera-public-html").waitFor({ state: "detached" });
    const after = await current.locator(".pro-faq summary").first().evaluate((element) => element.getBoundingClientRect().y);
    const open = await current.locator(".pro-faq details").first().evaluate((element) => element.open);
    if (Math.abs(before - after) > 2 || !open) throw new Error("Initial reader position or expanded FAQ was lost: " + JSON.stringify({before, after, open}));
    const mountedOffer = await current.locator(".pro-mounted .pro-offer").innerText();
    if (publicOffer !== mountedOffer || catalogRequests !== 0)
      throw new Error("The app must reuse the exact offer delivered in the HTML");
    const taskState = await current.locator('.pro-mounted .feature-options input:checked').inputValue();
    if (taskState !== "3" || !await current.locator('.feature-panel[data-feature="3"]').isVisible()) throw new Error("Initial feature selection was lost");
    if (!await current.locator('.feature-panel:visible a[data-capture="reviews"]').isVisible())
      throw new Error("The selected review screenshot was lost");
    results.push({ taskState, catalogRequests, delayedJavaScript: true, scrollPreserved: true, faqPreserved: true });
  } finally {
    await context.close();
  }
  return results;
}
