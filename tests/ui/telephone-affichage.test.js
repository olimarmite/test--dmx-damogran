// Telephone : page Ambiances, groupes, pas de debordement horizontal
// usage : node tests/ui/telephone-affichage.test.js [dossier de l'application]
const H = require('./harness');
const { chromium } = require('playwright');
const fx = (i, n, a, g, pos) => ({ id: 'f' + i, name: n, universe: 0, address: a, layout: 'D,R,G,B,L,0', groups: g, pos });
const T = H.create({ port: 18850, capPort: 19850, config: { fixtures: [fx(1, 'Face jardin', 1, ['Faces'], [0.3, 0.8]), fx(2, 'Face cour', 7, ['Faces'], [0.7, 0.8])] } });
const { sleep, ok } = T;

(async () => {
  await T.ready();
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(`http://127.0.0.1:${T.port}/`); await sleep(1000);
  ok((await pg.evaluate(() => document.body.dataset.view)) === 'ambiances', 'telephone : page Ambiances en premier');
  await pg.goto(`http://127.0.0.1:${T.port}/#spots`); await sleep(500);
  await pg.click('#groupBar button'); await sleep(200);
  ok((await pg.locator('#cards .card.sel').count()) === 2, 'telephone : groupe coche 2 spots');
  const overflow = await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  ok(!overflow, 'pas de debordement horizontal (spots)');
  await pg.goto(`http://127.0.0.1:${T.port}/#reglages/fixtures`); await sleep(900);
  ok(!(await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'pas de debordement horizontal (reglages projecteurs)');
  // page telecommande hebergee : l'identifiant et la cle sont lus dans ?p=&k= (ou dans l'ancien #p=&k=), puis retires de l'adresse
  for (const [suffix, nom] of [['?p=damogran-abc&k=cle123', 'query'], ['#p=damogran-abc&k=cle123', 'fragment']]) {
    const rp = await ctx.newPage();
    await rp.goto('file://' + require('path').join(H.ROOT, 'remote', 'index.html') + suffix); await sleep(800);
    const got = await rp.evaluate(() => JSON.parse(localStorage.getItem('damogran.remote') || 'null'));
    ok(got && got.p === 'damogran-abc' && got.k === 'cle123', 'telecommande hebergee : lien en ' + nom + ' lu');
    ok(!/[?#]/.test(await rp.evaluate(() => location.href.replace(/^file:/, ''))), 'telecommande hebergee : cle retiree de la barre d\'adresse (' + nom + ')');
    if (nom === 'query') { const info = await rp.evaluate(() => document.getElementById('msgInfo').textContent); ok(/Salle damogran-abc/.test(info) && /relais :/.test(info) && /liaison :/.test(info), 'message de connexion : salle + statut (' + info + ')'); }
    await rp.close();
  }
  ok(errs.length === 0, 'aucune erreur JS ' + errs.join('|'));
  await b.close(); await T.finish();
})().catch(e => T.fail(e));
