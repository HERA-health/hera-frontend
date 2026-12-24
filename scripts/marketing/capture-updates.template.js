async (page) => {
  // Run after login-professional in the isolated local marketing demo.
  if (new URL(page.url()).origin !== 'http://localhost:8088')
    throw new Error('Las capturas requieren la demo local.');
  const button = (name) => page.getByRole('button', { name, exact: true }).first();
  const settle = async () => {
    await page.waitForTimeout(1200);
    if (await button('Omitir guía').isVisible()) await button('Omitir guía').click();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
  };
  const capture = async (name, x, y, width, height) =>
    page.screenshot({
      path: '__CAPTURE_OUTPUT__/' + name + '.png',
      clip: { x, y, width, height },
      scale: 'device',
      animations: 'disabled',
    });
  await page.setViewportSize({ width: 1600, height: 1000 });
  await settle();
  if (await button('Cerrar novedades').isVisible()) await button('Cerrar novedades').click();
  await button('Abrir el Asistente HERA').click();
  await page.getByText('¿Cómo bloqueo vacaciones?', { exact: true }).waitFor();
  await settle();
  await capture('asistente', 519, 245, 562, 242);
  await button('Cerrar el Asistente HERA').click();
  await button('Navegar a Editar perfil').click();
  await settle();
  await page.getByText('Reseñas', { exact: true }).first().click();
  await page
    .getByText(/Agradezco la cercanía/)
    .first()
    .waitFor();
  await settle();
  const reviews = await page
    .getByText(/Opiniones recibidas en HERA/)
    .first()
    .boundingBox();
  await capture('resenas', Math.round(reviews.x) - 13, Math.round(reviews.y) - 15, 499, 166);
};
