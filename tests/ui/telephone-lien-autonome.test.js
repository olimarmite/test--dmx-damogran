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
    // servie en http comme sur GitHub Pages (en file://, l'origine opaque empeche la page de parler a l'interface)
    const http = require('http'), fs = require('fs');
    const srv = http.createServer((q, s) => { s.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); s.end(fs.readFileSync(require('path').join(H.ROOT, 'remote', 'index.html'))); });
    await new Promise(r => srv.listen(18843, '127.0.0.1', r));
    await hp.goto('http://127.0.0.1:18843/?p=' + r.id + '&k=' + r.key);
    await hp.waitForFunction(() => document.getElementById('msg').hidden, null, { timeout: 30000 }).catch(() => { });
    const info = await hp.evaluate(() => document.getElementById('msgInfo').textContent);
    console.log('page hebergee :', info);
    ok(/liaison : connecté/.test(info) && await hp.evaluate(() => document.getElementById('msg').hidden), 'page hebergee : connectee au PC et interface montee');
    const app = hp.frames().find(f => f !== hp.mainFrame());
    if (app) {
      await app.waitForFunction(() => typeof queue === 'function' && !!state, null, { timeout: 8000 }).catch(() => { });
      // le PC relaie l'etat en direct : un changement fait sur le PC arrive sur le telephone sans attendre l'interrogation
      const t0 = Date.now();
      await fetch(`http://127.0.0.1:${T.port}/api/state`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ master: 77 }) });
      await app.waitForFunction(() => state.master === 77, null, { timeout: 3000, polling: 10 }).catch(() => { });
      const dt = Date.now() - t0; ok(dt < 900, 'telephone : changement fait sur le PC affiche en ' + dt + ' ms (relais en direct)');
      // rafale de fader depuis le telephone : par le canal P2P, la derniere valeur gagne
      await app.evaluate(async () => { for (let i = 0; i <= 60; i++) { queue({ master: 100 + i }); await new Promise(r => setTimeout(r, 4)); } });
      await sleep(1500);
      const m = (await (await fetch(`http://127.0.0.1:${T.port}/api/state`)).json()).state.master;
      ok(m === 160, 'telephone : rafale de fader, derniere valeur arrivee (' + m + ')');
    }
    ok(herrs.length === 0, 'page hebergee : aucune erreur JS ' + herrs.join('|'));
    srv.close();
  }
  ok(errs.length === 0, 'aucune erreur JS cote PC ' + errs.join(' | '));
  await b.close(); await T.finish();
})().catch(e => T.fail(e));
