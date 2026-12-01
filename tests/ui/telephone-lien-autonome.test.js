// Telephone : lien autonome (data:) de bout en bout par le relais PeerJS public (reseau reel)
// usage : node tests/ui/telephone-lien-autonome.test.js [dossier de l'application]
const H = require('./harness');
const { chromium } = require('playwright');
const fx = (i, n, a) => ({ id: 'f' + i, name: n, universe: 0, address: a, layout: 'D,R,G,B,L,0' });
const T = H.create({ port: 18840, capPort: 16460, config: { fixtures: [fx(1, 'Face jardin', 1), fx(2, 'Face cour', 7)] } });
const { sleep, ok } = T;

(async () => {
  await T.ready();
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(`http://127.0.0.1:${T.port}/#reglages/phone`); await sleep(1500);
  await pg.click('#rcMode button[data-mode=data]'); await sleep(500);
  ok(await pg.locator('#rcPageRow').isHidden(), 'mode autonome : plus d\'adresse a saisir');
  await pg.click('#rcToggle'); await sleep(6000);
  const st = await pg.locator('#rcStatus').textContent(); console.log('statut:', st);
  const url = await pg.evaluate(() => rcUrl());
  ok(url.startsWith('data:text/html'), 'lien data: genere (' + url.length + ' caracteres)');
  ok(url.includes('#p=damogran-') && url.includes('&k='), 'arguments webrtc dans le fragment');
  ok(/Prête|connecté/.test(st), 'relais joint (reseau)');
  ok(!(await pg.locator('#rcQr').isVisible()), 'mode autonome : pas de QR code (illisible par un iPhone)');
  ok(await pg.locator('#rcLong').isVisible() && await pg.locator('#rcCopy').isVisible(), 'explication + bouton Copier le lien');
  if (/Prête|connecté/.test(st)) {
    const ph = await ctx.newPage(); const perrs = []; ph.on('pageerror', e => perrs.push(e.message));
    await ph.setViewportSize({ width: 390, height: 844 });
    await ph.goto(url); await sleep(9000);
    const fr = ph.frames().length; console.log('T.frames telephone:', fr);
    const iframe = ph.frames().find(f => f !== ph.mainFrame());
    ok(!!iframe, 'interface recue et montee (iframe srcdoc)');
    if (iframe) {
      await iframe.waitForSelector('#blackout', { state: 'attached', timeout: 8000 }).catch(() => { });
      await iframe.evaluate(() => { location.hash = '#spots'; });
      await sleep(500);
      await iframe.evaluate(() => api('/api/state', { master: 100 })); await sleep(700);
      const r = await (await fetch(`http://127.0.0.1:${T.port}/api/state`)).json();
      ok(r.state.master === 100, 'commande du telephone arrivee sur le PC (master=100)');
    }
    ok(perrs.length === 0, 'aucune erreur JS cote telephone ' + perrs.join('|'));
  }
  // meme chose avec la page hebergee (remote/index.html, lien ?p=&k=) : la page de GitHub Pages
  if (/Prête|connecté/.test(st)) {
    const r = await pg.evaluate(() => config.remote);
    const hp = await ctx.newPage(); const herrs = []; hp.on('pageerror', e => herrs.push(e.message));
    await hp.setViewportSize({ width: 390, height: 844 });
    await hp.goto('file://' + require('path').join(H.ROOT, 'remote', 'index.html') + '?p=' + r.id + '&k=' + r.key);
    await hp.waitForFunction(() => document.getElementById('msg').hidden, null, { timeout: 30000 }).catch(() => { });
    const info = await hp.evaluate(() => document.getElementById('msgInfo').textContent);
    console.log('page hebergee :', info);
    ok(/liaison : connecté/.test(info) && await hp.evaluate(() => document.getElementById('msg').hidden), 'page hebergee : connectee au PC et interface montee');
    ok(herrs.length === 0, 'page hebergee : aucune erreur JS ' + herrs.join('|'));
  }
  ok(errs.length === 0, 'aucune erreur JS cote PC ' + errs.join(' | '));
  await b.close(); await T.finish();
})().catch(e => T.fail(e));
