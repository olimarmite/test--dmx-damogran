// Migration d'un ancien config.json, plan (grille, guides, selection multiple), groupes, reassignation, ajout depuis le reseau
// usage : node tests/ui/plan-migration-adresses.test.js [dossier de l'application]
const H = require('./harness');
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const old = (i, n, a, x, y) => ({ id: 'f' + i, name: n, universe: 0, address: a, layout: 'D,R,G,B,L,0', x, y });
const T = H.create({ port: 18870, capPort: 19870, config: { grid: { cols: 12, rows: 7 }, fixtures: [old(1, 'Alpha', 1, 3, 5), old(2, 'Bravo', 7, 9, 5), old(3, 'Charlie', 13, 3, 1), old(4, 'Delta', 19, 9, 1)] } });
const { sleep, ok } = T;
const api = async p => (await (await fetch(`http://127.0.0.1:${T.port}${p}`)).json());
const D = pg => pg.evaluate(() => JSON.parse(JSON.stringify(draft.fixtures.map(f => ({ n: f.name, a: f.address, u: f.universe, p: f.pos, g: f.groups, m: f.model })))));

(async () => {
  await sleep(1200);
  // --- migration
  const cfg = (await api('/api/state')).config;
  ok(cfg.models.length === 1 && cfg.fixtures.every(f => f.model === cfg.models[0].id), 'migration : un modele pour 4 projecteurs');
  ok(Math.abs(cfg.fixtures[0].pos[0] - 3.5 / 12) < 1e-3 && Math.abs(cfg.fixtures[0].pos[1] - 5.5 / 7) < 1e-3, 'migration : case (3,5) -> position libre ' + cfg.fixtures[0].pos);
  ok(cfg.fixtures.every(f => f.layout === 'D,R,G,B,L,0') && Array.isArray(cfg.groups), 'migration : layout conserve, groupes vides');
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(`http://127.0.0.1:${T.port}/#plan`); await sleep(1000);
  const sp = await pg.locator('#grid .spot').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]; }));
  ok(sp[1][0] > sp[0][0] && sp[2][1] < sp[0][1], 'plan : positions migrees respectees ' + JSON.stringify(sp));
  // --- reglages : snap, guides, multi
  await pg.goto(`http://127.0.0.1:${T.port}/#reglages/fixtures`); await sleep(1200);
  const stage = await pg.locator('.fx-stage').boundingBox();
  const dot = async i => (await pg.locator('.fx-stage .fxdot').nth(i).boundingBox());
  let d0 = await dot(0);
  await pg.mouse.move(d0.x + d0.width / 2, d0.y + 14); await pg.mouse.down();
  await pg.mouse.move(stage.x + stage.width * 0.5 + 3, stage.y + stage.height * 0.5 + 2, { steps: 6 });
  ok((await pg.locator('.fx-stage .guides i').count()) >= 1, 'guides : ligne d\'alignement / centre pendant le glisser');
  await pg.mouse.up(); await sleep(200);
  let ds = await D(pg); const [px, py] = ds[0].p;
  ok(Math.abs(px * 16 - Math.round(px * 16)) < 1e-3 || Math.abs(px - 0.5) < 1e-3, 'accroche a la grille de 40 (x) ' + px);
  ok(Math.abs(py * 9 - Math.round(py * 9)) < 1e-3 || Math.abs(py - 0.5) < 1e-3, 'accroche a la grille de 40 (y) ' + py);
  // glisser plusieurs : coche Alpha et Bravo (cases), glisse Bravo
  await pg.locator('.fx-row:not(.th) .ck').nth(1).click(); await pg.locator('.fx-row:not(.th) .ck').nth(2).click(); await sleep(150);
  const before = await D(pg); d0 = await dot(1);
  await pg.mouse.move(d0.x + d0.width / 2, d0.y + 14); await pg.mouse.down(); await pg.mouse.move(d0.x + d0.width / 2 - 120, d0.y + 14 + 40, { steps: 6 }); await pg.mouse.up(); await sleep(200);
  const after = await D(pg);
  const dx1 = after[1].p[0] - before[1].p[0], dx2 = after[2].p[0] - before[2].p[0];
  ok(Math.abs(dx1) > 0.01 && Math.abs(dx1 - dx2) < 1e-3, 'glisser une selection : les deux suivent (dx ' + dx1.toFixed(3) + ' / ' + dx2.toFixed(3) + ')');
  ok(Math.abs(after[3].p[0] - before[3].p[0]) < 1e-6, 'le projecteur non choisi ne bouge pas');
  // clavier sur le plan
  await pg.locator('.fx-stage .fxdot').nth(3).focus(); const p3 = (await D(pg))[3].p[0]; await pg.keyboard.press('ArrowRight'); await sleep(150);
  ok((await D(pg))[3].p[0] > p3, 'fleche droite deplace d\'un cran');
  // groupes : creer, affecter, renommer, supprimer
  await pg.locator('.fx-row:not(.th) .main').nth(0).click();
  await pg.click('.fx-groups .chipbtn:has-text("+ Groupe")'); await pg.fill('dialog[open] input[type=text]', 'Faces'); await pg.click('dialog[open] button:has-text("Créer")'); await sleep(200);
  ok((await D(pg))[0].g.includes('Faces'), 'groupe cree et affecte');
  await pg.click('.fx-groups button:has-text("Gérer")'); await sleep(150);
  await pg.fill('dialog[open] input[aria-label="Nom du groupe Faces"]', 'Avant'); await pg.press('dialog[open] input[aria-label="Nom du groupe Avant"], dialog[open] input', 'Tab').catch(() => { }); await sleep(250);
  ok((await D(pg))[0].g.includes('Avant'), 'groupe renomme sur les projecteurs');
  await pg.click('dialog[open] button:has-text("Supprimer")'); await sleep(200);
  ok(!(await D(pg))[0].g.includes('Avant'), 'groupe supprime');
  await pg.click('dialog[open] button:has-text("Terminé")'); await sleep(150);
  // reassigner : tout cocher, ordre par nom, 1re adresse libre
  await pg.click('.fx-chips button:has-text("Tout cocher")'); await sleep(150);
  await pg.click('.fx-actions button:has-text("Réassigner")'); await sleep(200);
  await pg.selectOption('dialog[open] select', 'name'); await pg.fill('dialog[open] input[aria-label="Première adresse"]', '100'); await pg.press('dialog[open] input[aria-label="Première adresse"]', 'Tab'); await sleep(200);
  await pg.click('dialog[open] button:has-text("Appliquer")'); await sleep(250);
  ds = await D(pg); const by = Object.fromEntries(ds.map(x => [x.n, x.a]));
  ok(by.Alpha === 100 && by.Bravo === 106 && by.Charlie === 112 && by.Delta === 118, 'reassigner par nom a partir de 100 : ' + JSON.stringify(by));
  // ajouter : « sur le reseau » avec des projecteurs RDM simules
  await pg.evaluate(() => { window.__poll = poll; poll = async () => { }; }); await sleep(2000);
  await pg.evaluate(() => { discovery = { running: false, phase: '', error: '', nodes: [{ ip: '10.0.0.5' }], devices: [{ universe: 0, address: 300, footprint: 6, layout: 'D,R,G,B,L,0', layout_sure: true, label: 'RDM A', model: 'Spot', manufacturer: 'ETC', uid: 'u1', personality_name: 'Dir' }, { universe: 0, address: 320, footprint: 3, layout: 'R,G,B', layout_sure: false, label: 'RDM B', model: 'Par', manufacturer: 'X', uid: 'u2' }] }; });
  await pg.click('button:has-text("+ Ajouter")'); await pg.click('dialog[open] .tabs button:has-text("Sur le réseau")'); await sleep(200);
  ok((await pg.locator('dialog[open] .pick button').count()) === 2, 'reseau : 2 projecteurs trouves');
  await pg.locator('dialog[open] .pick button').nth(0).click(); await pg.locator('dialog[open] .pick button').nth(1).click();
  await pg.click('dialog[open] button:has-text("Ajouter 2")'); await sleep(300);
  ds = await D(pg);
  const nm = await pg.evaluate(() => draft.models.map(m => m.layout));
  ok(ds.length === 6 && ds[4].a === 300 && ds[5].a === 320 && ds[4].m === ds[0].m && nm.includes('R,G,B') && nm.length === 2, 'reseau : modele existant reutilise, nouveau modele cree ' + JSON.stringify(nm));
  await pg.evaluate(() => { poll = window.__poll; });
  // enregistrer puis recharger
  await pg.click('.fx-actions button:has-text("Enregistrer")'); await sleep(900);
  const saved = (await api('/api/state')).config;
  ok(saved.fixtures.length === 6 && saved.fixtures[0].address === 100 && saved.models.length === 2, 'enregistrement : adresses, projecteurs, modeles');
  await pg.reload(); await sleep(1200);
  ok((await pg.locator('.fx-row:not(.th)').count()) === 6, 'apres rechargement : 6 projecteurs');
  const cf = JSON.parse(fs.readFileSync(path.join(T.dst, 'config.json'), 'utf8'));
  ok(cf.fixtures.length === 6 && cf.fixtures.every(f => f.model && f.layout), 'config.json ecrit avec modeles et layouts');
  // conflit detecte puis corrige par le bandeau
  await pg.locator('.fx-row:not(.th) .main').nth(1).click(); await pg.fill('.f3 input[type=number] >> nth=1', '100'); await pg.press('.f3 input[type=number] >> nth=1', 'Tab'); await sleep(200);
  ok(await pg.locator('.alert').isVisible(), 'conflit d\'adresse : bandeau visible');
  await pg.click('.alert button:has-text("Corriger")'); await sleep(200);
  await pg.click('dialog[open] button:has-text("Prendre la prochaine adresse libre")'); await pg.click('dialog[open] button:has-text("Appliquer")'); await sleep(300);
  ok((await pg.locator('.alert').count()) === 0, 'conflit corrige');
  ok(errs.length === 0, 'aucune erreur JS ' + errs.join(' | '));
  await b.close(); await T.finish();
})().catch(e => T.fail(e));
