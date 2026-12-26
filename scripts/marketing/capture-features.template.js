async (page) => {
  const origin = "http://localhost:8088";
  const api = "http://127.0.0.1:3046";
  if (new URL(page.url()).origin !== origin ||
      (await (await page.request.get(api + "/health")).json()).environment !== "isolated-marketing") {
    throw new Error("Las capturas requieren el entorno local de demostración.");
  }
  const button = name => page.getByRole("button", { name, exact: true }).filter({ visible: true }).first();
  const text = name => page.getByText(name, { exact: true }).filter({ visible: true }).first();
  const settle = async () => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    for (const label of ["Cerrar novedades", "Omitir guía"]) {
      if (await button(label).isVisible()) await button(label).click();
    }
  };
  await page.setViewportSize({ width: 1600, height: 1000 });
  for (const theme of ["light", "dark"]) {
    const capture = async id => {
      await page.mouse.move(2, 960);
      await settle();
      await page.screenshot({
        path: `__CAPTURE_OUTPUT__/${id}-${theme}.png`,
        animations: "disabled",
        scale: "css",
      });
    };
    await page.evaluate(value => localStorage.setItem("hera_theme_mode", value), theme);
    await page.goto(origin + "/ProfessionalHome");
    await button("Navegar a Inicio").waitFor();
    await settle();
    const localApi = await page.evaluate(() => performance.getEntriesByType("resource")
      .map(entry => new URL(entry.name)).filter(url => url.pathname.startsWith("/api/"))
      .map(url => url.origin));
    if (!localApi.length || localApi.some(url => url !== api && url !== "http://localhost:3046"))
      throw new Error("La aplicación debe utilizar únicamente la API de demostración.");

    await button("Navegar a Editar perfil").click();
    await text("Reseñas").waitFor();
    await settle();
    await text("Reseñas").click();
    await text("directorio.example.test").waitFor();
    await page.getByText(/Agradezco la cercanía/).first().waitFor();
    await capture("reviews");

    await button("Navegar a Agenda").click();
    await page.getByText(/Laura Martín/).filter({ visible: true }).first().waitFor();
    await settle();
    await button("Abrir el Asistente HERA").click();
    await text("¿Cómo bloqueo vacaciones?").click();
    await page.getByText(/Para fechas completas/).first().waitFor();
    await capture("assistant");
    await button("Cerrar el Asistente HERA").click();

    if (!await button("Navegar a Colaboradores").isVisible()) await text("Red profesional").click();
    await button("Navegar a Colaboradores").click();
    await text("Sara Martín Vidal").waitFor();
    await text("Acuerdo activo").waitFor();
    await capture("network");
  }
};
