// Panneau de droite (carre de couleur, hex, sections pliables), groupes, plan a positions libres
// usage : node tests/ui/regie-plan-panneau.test.js [dossier de l'application]
const H = require('./harness');
const { chromium } = require('playwright');
const fx = (i, n, a, g, pos) => ({ id: 'f' + i, name: n, universe: 0, address: a, layout: 'D,R,G,B,L,0', groups: g, pos });
const T = H.create({ port: 18800, capPort: 16456, config: { fixtures: [
  fx(1, 'Face jardin', 1, ['Faces'], [0.3, 0.8]), fx(2, 'Face cour', 7, ['Faces'], [0.7, 0.8]), fx(3, 'Contre 1', 13, ['Contres'], [0.3, 0.4]), fx(4, 'Contre 2', 19, ['Contres'], [0.7, 0.4])] } });
const { sleep, ok } = T;

(async () => {
  await sleep(1200);
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await pg.goto(`http://127.0.0.1:${T.port}/`); await sleep(800);
  ok((await pg.locator('#cards .card').count()) === 4, '4 cartes');
  ok(!(await pg.locator('#groupBar').isHidden()), 'barre de groupes visible');
  await pg.click('#groupBar button:has-text("Faces")'); await sleep(200);
  ok((await pg.locator('#cards .card.sel').count()) === 2, 'groupe Faces coche 2 spots');
  // carre de couleur : coin haut droit = saturation max, luminosite max
  const sq = await pg.locator('#sq').boundingBox();
  await pg.mouse.click(sq.x + sq.width - 2, sq.y + 2); await sleep(500);
  const last = T.frames[T.frames.length - 1];
  ok(last[0] >= 250, 'dimmer a fond apres clic carre: ' + last.slice(0, 6));
  await pg.fill('#hex', '#00ff00'); await pg.press('#hex', 'Enter'); await sleep(600);
  const l2 = T.frames[T.frames.length - 1]; ok(l2[2] > 200 && l2[1] < 5, 'hex vert -> G allume: ' + l2.slice(0, 6));
  ok((await pg.locator('#recent button').count()) >= 1, 'couleurs recentes');
  // sections pliables
  await pg.click('details[data-sec=white] summary'); await sleep(100);
  ok(!(await pg.evaluate(() => document.querySelector('details[data-sec=white]').open)), 'section Blanc pliee');
  await pg.reload(); await sleep(800);
  ok(!(await pg.evaluate(() => document.querySelector('details[data-sec=white]').open)), 'pliage memorise');
  // plan
  await pg.click('nav.views a[data-view=plan]'); await sleep(300);
  ok((await pg.locator('#grid .spot').count()) === 4, 'plan : 4 spots');
  const a = await pg.locator('#grid .spot').nth(0).boundingBox(), c = await pg.locator('#grid .spot').nth(2).boundingBox();
  ok(c.y < a.y, 'contre derriere les faces (position libre)');
  ok(errs.length === 0, 'aucune erreur JS ' + errs.join(' | '));
  await pg.click('nav.views a[data-view=spots]'); await sleep(300);
  await b.close(); await T.finish();
})().catch(e => T.fail(e));
