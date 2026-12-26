async page => {
  await page.setViewportSize({width:1440,height:900});
  await page.goto('http://localhost:8088/software-para-psicologos');
  await page.getByRole('link',{name:'Acceder',exact:true}).waitFor();
  await page.locator('.pro-mounted').waitFor();
  const consent=page.getByRole('button',{name:'Rechazar estadísticas de uso'});
  if(await consent.isVisible())await consent.click();
  const origin=await page.evaluate(()=>performance.timeOrigin);
  const documents=[];
  const onRequest=request=>{
    if(request.isNavigationRequest() && request.frame()===page.mainFrame())documents.push(request.url());
  };
  page.on('request',onRequest);
  const results=[];
  async function navigate(label) {
    const bar=page.locator('.sitebar:visible');
    const link=bar.getByRole('link',{name:label,exact:true});
    if (!await link.isVisible()) await bar.locator('summary:visible',{hasText:'Funcionalidades'}).click();
    await link.click();
  }
  try {
    for(const [label,path,heading] of [
      ['Ver todas las funcionalidades','/funcionalidades','Todo lo que puedes hacer con HERA'],
      ['Reseñas','/resenas-para-psicologos','Tus valoraciones, en un mismo perfil.'],
      ['Asistente HERA','/ia-para-psicologos','De tus apuntes a un borrador que tú revisas.'],
      ['Derivaciones','/derivaciones-entre-psicologos','Sigue cada derivación junto a tu red.'],
      ['Directorio','/perfil-en-el-directorio-para-psicologos','Así ven tu perfil quienes buscan psicólogo.'],
      ['Agenda','/agenda-para-psicologos','Mira quién viene hoy y prepara tu próxima sesión.'],
      ['Pacientes e historia clínica','/gestion-pacientes-psicologos','Retoma cada sesión donde la dejaste.'],
      ['Facturación','/facturacion-para-psicologos',null],
      ['HERA por dentro','/profesionales/recorrido','Así se trabaja con HERA'],
      ['Planes y precios','/planes','Planes para tu consulta de psicología.'],
      ['Software para psicólogos','/software-para-psicologos',null],
    ]) {
      const start=Date.now();
      await navigate(label);
      await page.waitForURL(url=>url.pathname===path);
      if(heading)await page.getByRole('heading',{name:heading,exact:true}).waitFor();
      await page.getByRole('link',{name:'Acceder',exact:true}).waitFor();
      results.push({path,interactiveMs:Date.now()-start});
      const canonical=await page.locator('link[rel="canonical"]').getAttribute('href');
      if(!canonical.endsWith(path))throw new Error('Wrong canonical: '+canonical);
      const schema=await page.locator('#hera-page-schema').allTextContents();
      if (path === '/planes' ? schema.length > 0 : schema.length !== 1 || JSON.parse(schema[0]).url !== canonical)
        throw new Error('Structured data mismatches the visible page: '+path);
    }
    const menu = page.locator('.sitebar:visible .sitebar-wide .sitebar-group');
    await menu.locator('summary').click();
    await menu.locator('.features-all').focus();
    await page.keyboard.press('Tab');
    if (await menu.locator('.sitebar-sheet').isVisible()) throw new Error('Menu obscures keyboard navigation');
    for (const [label,hash] of [
      ['Reservas','reservas'], ['Liquidaciones','liquidaciones'],
      ['Disponibilidad','tour-availability'], ['Estadísticas','tour-statistics'], ['Colaboraciones','tour-network'],
    ]) {
      await navigate(label);
      await page.waitForURL(url => url.hash === '#' + hash && !url.searchParams.has('vista'));
      const target = page.locator('.pro-mounted #' + hash + ':visible');
      await target.waitFor();
      const bounds = await target.boundingBox();
      if (!bounds || bounds.y < 74 || bounds.y > 170) throw new Error('Target out of view: ' + hash);
      await page.goBack();
      await page.waitForURL(url => url.pathname === '/software-para-psicologos');
      await page.goForward();
      await target.waitFor();
      if (new URL(page.url()).hash !== '#' + hash) throw new Error('Forward lost the selected view: ' + hash);
      await page.goBack();
      await page.waitForURL(url => url.pathname === '/software-para-psicologos');
    }
    await navigate('Ver todas las funcionalidades');
    await page.locator('main a[href$="#bonos"]:visible').click();
    await page.waitForURL(url => url.hash === '#bonos');
    await page.locator('#bonos:visible').waitFor();
    await page.goBack();
    await page.waitForURL(url => url.pathname === '/funcionalidades');
    // Product-specific links keep the current document and open the matching panel.
    for (const [label, step] of [['Agenda','agenda'],['Pacientes e historia clínica','record'],['Facturación','billing'],['Reseñas','reviews'],['Derivaciones','network']]) {
      await navigate(label);
      await page.locator(`.pro-hero a[href$="#tour-${step}"]:visible`).click();
      await page.locator(`#tour-${step}:visible`).waitFor();
      await page.waitForURL(url=>url.hash==='#tour-'+step);
      await page.goBack();
      await page.locator('.pro-hero:visible').waitFor();
    }
    await navigate('Software para psicólogos');
    // The body CTA must use the same navigation as the header.
    await page.getByRole('link',{name:'Ver HERA por dentro',exact:true}).first().click();
    await page.getByRole('heading',{name:'Así se trabaja con HERA'}).waitFor();
    await page.goBack();
    await page.waitForURL(url=>url.pathname==='/software-para-psicologos');
    await page.locator('.pro-hero').getByRole('link',{name:'Ver planes y condiciones',exact:true}).first().click();
    await page.getByRole('heading',{name:'Planes para tu consulta de psicología.'}).waitFor();
    await page.getByRole('button',{name:'Crear mi cuenta profesional',exact:true}).click();
    await page.waitForURL(url=>url.pathname==='/register' && url.searchParams.get('userType')==='PROFESSIONAL');
    if(await page.evaluate(()=>performance.timeOrigin)!==origin || documents.length)
      throw new Error('Internal navigation reloaded the application: '+JSON.stringify(documents));
    return {transitions:results,documentReloads:documents.length,bodyLinks:true,back:true,canonicals:true};
  }finally{page.off('request',onRequest);}
}
