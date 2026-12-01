// Open a local preview profile with a portrait, then run with playwright-cli run-code.
async page => {
  const url = new URL(page.url());
  if (url.origin !== 'http://localhost:8088' || !url.pathname.startsWith('/especialista/')) {
    throw new Error('Abre una ficha del preview local antes de comprobar su cabecera.');
  }
  const results = [];
  for (const width of [390, 1440]) {
    for (const slow of [false, true]) {
      const context = await page.context().browser().newContext({ viewport: { width, height: 900 } });
      try {
        const tab = await context.newPage();
        if (slow) {
          const cdp = await context.newCDPSession(tab);
          await cdp.send('Network.enable');
          await cdp.send('Network.emulateNetworkConditions', {
            offline: false, latency: 120, downloadThroughput: 350000, uploadThroughput: 150000,
          });
          await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 });
        }
        await tab.addInitScript(() => {
          const frames = window.profileHeaderFrames = [];
          const measure = () => {
            const initial = document.querySelector('#hera-public-html');
            const layer = initial || document.querySelector('#root');
            const nodes = [
              layer?.querySelector('header'), layer?.querySelector('h1'),
              layer?.querySelector('.pf-portrait, [aria-label^="Fotografía de"]'),
            ];
            if (nodes.every(node => node && node.getBoundingClientRect().height > 0)) {
              const rects = nodes.flatMap(node => {
                const { x, y, width, height } = node.getBoundingClientRect();
                return [x, y, width, height];
              });
              frames.push({ initial: Boolean(initial), rects });
            } else if (frames.length) {
              frames.push({ empty: true });
            }
            requestAnimationFrame(measure);
          };
          requestAnimationFrame(measure);
        });
        await tab.goto(url.href, { waitUntil: 'commit' });
        await tab.locator('#root [aria-label="Compartir perfil"]').waitFor();
        await tab.evaluate(() => document.fonts.ready);
        const frames = await tab.evaluate(() => new Promise(resolve => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.profileHeaderFrames)));
        }));
        const first = frames[0];
        if (!first?.initial || !frames.some(frame => frame.initial === false) ||
            frames.some(frame => frame.empty || frame.rects.some((v, i) => Math.abs(v - first.rects[i]) > 1))) {
          throw new Error('Cambió la geometría de la cabecera (' + width + ' px, red lenta ' + slow + ')');
        }
        results.push({ width, slow, frames: frames.length });
      } finally {
        await context.close();
      }
    }
  }
  return results;
}
