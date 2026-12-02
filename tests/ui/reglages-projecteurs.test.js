// Reglages > Projecteurs : liste, groupes, reassignation, conflit, test des canaux, enregistrement
// usage : node tests/ui/reglages-projecteurs.test.js [dossier de l'application]
const H = require('./harness');
const { chromium } = require('playwright');
const fx = (i, n, a, g, pos) => ({ id: 'f' + i, name: n, universe: 0, address: a, layout: 'D,R,G,B,L,0', groups: g, pos });
const T = H.create({ port: 18810, capPort: 16457, config: { fixtures: [
  fx(1, 'Face jardin', 1, ['Faces'], [0.3, 0.8]), fx(2, 'Face cour', 7, ['Faces'], [0.7, 0.8]), fx(3, 'Contre 1', 13, ['Contres'], [0.3, 0.4]), fx(4, 'Contre 2', 16, ['Contres'], [0.7, 0.4])] } });
const { sleep, ok } = T;

(async () => {
  await T.ready();
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await pg.goto(`http://127.0.0.1:${T.port}/#reglages/fixtures`); await sleep(1200);
  ok((await pg.locator('.fx-row:not(.th)').count()) === 4, 'liste : 4 projecteurs');
  ok(!(await pg.locator('.alert').isHidden().catch(() => true)), 'bandeau de conflit (Contre 1 / Contre 2)');
  // selection multiple + groupe
  await pg.click('.fx-row:nth-child(2) .ck'); await pg.click('.fx-row:nth-child(3) .ck'); await sleep(100);
  ok((await pg.locator('.fmulti').count()) === 1, 'fiche multi');
  await pg.click('.fx-groups .chipbtn:has-text("+ Groupe")'); await sleep(200);
  await pg.fill('dialog[open] input[type=text]', 'Scene'); await pg.click('dialog[open] button:has-text("Créer")'); await sleep(300);
  ok((await pg.locator('.fx-groups .chipbtn:has-text("Scene")').count()) === 1, 'groupe cree et affecte');
  // reassigner : Contre 1 et Contre 2 en 40
  await pg.click('.fx-row.th ~ .fx-row:nth-child(4) .ck').catch(() => { });
  // corriger le conflit
  await pg.click('.alert button:has-text("Corriger")'); await sleep(300);
  ok((await pg.locator('dialog.assign').count()) === 1, 'dialogue reassigner');
  await pg.fill('dialog.assign input[aria-label="Première adresse"]', '40'); await pg.press('dialog.assign input[aria-label="Première adresse"]', 'Tab'); await sleep(200);
  await pg.click('dialog.assign button:has-text("Appliquer")'); await sleep(300);
  ok((await pg.locator('.alert').count()) === 0, 'plus de conflit apres reassignation');
  // glisser un spot sur le plan (grille 40)
  const st = await pg.locator('.fx-stage').boundingBox(), d = await pg.locator('.fx-stage .fxdot').nth(0).boundingBox();
  await pg.mouse.move(d.x + d.width / 2, d.y + 14); await pg.mouse.down(); await pg.mouse.move(st.x + st.width * 0.2, st.y + st.height * 0.2, { steps: 6 }); await pg.mouse.up(); await sleep(200);
  ok(await pg.locator('.fx-row:not(.th)').first().isVisible(), 'plan : glisser ne casse rien');
  // test des canaux : valeurs envoyees puis arret
  await pg.click('.fx-row:nth-child(2) .main'); await pg.click('.fx-actions button:has-text("Tester")'); await sleep(300);
  const sl = pg.locator('dialog.test input[type=range]').nth(1); await sl.fill('200'); await sleep(500);
  const hot = T.frames.slice(-3).some(f => f.includes(200)); ok(hot, 'test : 200 envoye sur le projecteur');
  await pg.click('dialog.test button:has-text("Arrêter et fermer")'); T.clear(); await sleep(4000);
  ok(!T.frames.slice(-3).some(f => f.includes(200)), 'test arrete a la fermeture');
  // enregistrer
  await pg.click('.fx-actions button:has-text("Enregistrer")'); await sleep(800);
  const snap = await (await fetch(`http://127.0.0.1:${T.port}/api/state`)).json();
  ok(snap.config.groups.includes('Scene') && snap.config.fixtures.every(f => f.model), 'enregistre : groupes et modeles');
  // ajouter un projecteur dont le modele n'existe pas encore : le modele se cree sans quitter l'ajout
  await pg.evaluate(() => addDialog()); await sleep(400);
  await pg.locator('dialog[open] button', { hasText: '+ Autre modèle' }).click(); await sleep(400);
  ok(await pg.locator('dialog[open]').count() === 2, 'nouveau modele ouvert par-dessus l\'ajout');
  await pg.keyboard.type('edx'); await sleep(600); await pg.keyboard.press('Enter'); await sleep(600);
  await pg.locator('dialog[open] .lib-mode').first().click(); await sleep(300);
  await pg.locator('dialog[open] button', { hasText: 'Créer et choisir' }).click(); await sleep(400);
  ok(await pg.locator('dialog[open]').count() === 1 && /EDX-4/.test(await pg.locator('dialog[open] .pick button[aria-pressed=true]').innerText()), 'retour a l\'ajout, modele cree choisi');
  await pg.fill('dialog[open] input[aria-label="Quantité"]', '2'); await pg.press('dialog[open] input[aria-label="Quantité"]', 'Tab'); await sleep(300);
  await pg.locator('dialog[open] button', { hasText: /^Ajouter 2$/ }).click(); await sleep(400);
  await pg.click('.fx-actions button:has-text("Enregistrer")'); await sleep(800);
  const snap2 = await (await fetch(`http://127.0.0.1:${T.port}/api/state`)).json();
  const edx = snap2.config.models.find(m => m.source && m.source.ofl === 'eurolite/edx-4');
  ok(!!edx && snap2.config.fixtures.filter(f => f.model === edx.id).length === 2, 'enregistre ensemble : le modele et ses 2 projecteurs');
  ok(errs.length === 0, 'aucune erreur JS ' + errs.join(' | '));
  await b.close(); await T.finish();
})().catch(e => T.fail(e));
