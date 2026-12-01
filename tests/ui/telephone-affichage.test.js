// Telephone : page Ambiances, groupes, pas de debordement horizontal
// usage : node tests/ui/telephone-affichage.test.js [dossier de l'application]
const H = require('./harness');
const { chromium } = require('playwright');
const fx = (i, n, a, g, pos) => ({ id: 'f' + i, name: n, universe: 0, address: a, layout: 'D,R,G,B,L,0', groups: g, pos });
const T = H.create({ port: 18850, capPort: 19850, config: { fixtures: [fx(1, 'Face jardin', 1, ['Faces'], [0.3, 0.8]), fx(2, 'Face cour', 7, ['Faces'], [0.7, 0.8])] } });
const { sleep, ok } = T;

(async () => {
  await sleep(1200);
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
  ok(errs.length === 0, 'aucune erreur JS ' + errs.join('|'));
  await b.close(); await T.finish();
})().catch(e => T.fail(e));
