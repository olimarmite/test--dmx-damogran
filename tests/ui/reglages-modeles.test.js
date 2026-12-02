// Reglages > Modeles : cartes, changement de type, + Canal, test, nouveau modele, bibliotheque (embarquee, sans Internet)
// usage : node tests/ui/reglages-modeles.test.js [dossier de l'application]
const H = require('./harness');
const { chromium } = require('playwright');
const fx = (i, n, a, g, pos) => ({ id: 'f' + i, name: n, universe: 0, address: a, layout: 'D,R,G,B,L,0', groups: g, pos });
const T = H.create({ port: 18820, capPort: 16458, config: { fixtures: [fx(1, 'Face jardin', 1, [], [0.3, 0.8]), fx(2, 'Face cour', 7, [], [0.7, 0.8])] } });
const { sleep, ok } = T;
const cfg = async () => (await (await fetch(`http://127.0.0.1:${T.port}/api/state`)).json()).config;

(async () => {
  await T.ready();
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await pg.goto(`http://127.0.0.1:${T.port}/#reglages/models`); await sleep(1200);
  ok((await pg.locator('.md-chan').count()) === 6, '6 cartes de canal');
  // changer le type d'une carte (clic sans glisser) : canal 6 (Vide) -> Ambre
  await pg.click('.md-chan:nth-child(6) .nm', { force: true }); await sleep(200);
  ok(await pg.locator('.typemenu .pop').isVisible(), 'liste de types ouverte');
  await pg.fill('.typemenu input', 'amb'); await pg.click('.typemenu .opts2 button'); await sleep(200);
  ok((await pg.locator('.md-chan:nth-child(6) .nm').textContent()) === 'Ambre', 'canal 6 -> Ambre');
  // glisser : la carte 1 (Dimmer) vers la place 3
  const c1 = await pg.locator('.md-chan').nth(0).boundingBox(), c3 = await pg.locator('.md-chan').nth(2).boundingBox();
  await pg.mouse.move(c1.x + 40, c1.y + 40); await pg.mouse.down(); await pg.mouse.move(c3.x + 50, c3.y + 40, { steps: 8 }); await pg.mouse.up(); await sleep(300);
  const names = await pg.locator('.md-chan .nm').allTextContents();
  ok(names[2] === 'Dimmer' && names[0] === 'Rouge', 'glisser reordonne : ' + names.join(','));
  // + Canal avec recherche
  await pg.click('.md-bar .btn'); await pg.fill('.typemenu input', 'uv'); await pg.click('.typemenu .opts2 button'); await sleep(200);
  ok((await pg.locator('.md-chan').count()) === 7, '+ Canal : 7 cartes');
  // supprimer impossible (utilise)
  ok((await pg.locator('.md-foot .btn.danger').getAttribute('aria-disabled')) === 'true', 'suppression bloquee tant que utilise');
  // test des canaux
  await pg.locator('.md-tg input').nth(1).fill('180'); await sleep(500);
  ok(T.frames.slice(-3).some(f => f.includes(180)), 'test : valeur envoyee');
  await pg.click('nav .btn.quiet, .subnav button[data-pane=fixtures]'); await sleep(4000); T.clear(); await sleep(500);
  ok(!T.frames.slice(-3).some(f => f.includes(180)), 'test arrete en quittant la page');
  await pg.click('.subnav button[data-pane=models]'); await sleep(300);
  // nouveau modele depuis zero
  await pg.click('text=+ Nouveau modèle'); await pg.click('dialog[open] .tabs button:has-text("Partir de zéro")');
  ok((await pg.locator('dialog[open] button:has-text("Créer")').getAttribute('aria-disabled')) === 'true', 'Creer grise sans canal reel');
  // meme editeur que la page Modeles : « + Canal » puis le type (avec son aide)
  await pg.fill('dialog[open] input[type=text]', 'Mon PAR');
  for (const t of ['Dimmer', 'Rouge']) { await pg.click('dialog[open] .md-bar .btn'); await pg.fill('dialog[open] .typemenu input', t); await pg.click('dialog[open] .typemenu .opts2 button'); await sleep(150); }
  ok((await pg.locator('dialog[open] .md-chan .nm').allTextContents()).join(',') === 'Dimmer,Rouge', 'partir de zero : meme editeur de canaux (cartes)');
  await pg.click('dialog[open] button:has-text("Créer")'); await sleep(400);
  ok((await pg.locator('.md-row').count()) === 2, 'modele cree');
  // bibliotheque : suggestions pour un modele fait a la main (D,R,G,B,L,0 = ETC ColorSource, mode Direct)
  // (le modele selectionne est « Mon PAR », qui vient d'etre cree)
  await pg.evaluate(() => { const m = draft.models.find(x => x.id === modelSel); setModelLayout(m, ['D', 'R', 'G', 'B', 'L', '0']); renderModels(); }); await sleep(800);
  const sug = await pg.locator('.md-lib').innerText();
  ok(/exactement ces canaux/.test(sug) && /ColorSource Spot/.test(sug), 'suggestion : ColorSource Spot pour D,R,G,B,L,0');
  const nameBefore = await pg.evaluate(() => draft.models.find(x => x.id === modelSel).name);
  await pg.locator('.md-lib .lib-row', { hasText: 'ColorSource Spot' }).first().locator('button').click(); await sleep(800);
  const linked = await pg.evaluate(() => draft.models.find(x => x.id === modelSel));
  ok(linked.source && linked.source.ofl === 'etc/colorsource-spot' && linked.name === nameBefore, 'Lier : source notee, nom garde');
  ok(/Intensity/.test(await pg.locator('.md-lib').innerText()), 'modele lie : noms des canaux de la bibliotheque');
  // recherche : faute de frappe, filtre nombre de canaux, modes avec leurs noms
  await pg.click('text=+ Nouveau modèle'); await sleep(300);
  await pg.fill('dialog[open] input[type=search]', 'colour souce'); await sleep(700);
  await pg.selectOption('dialog[open] .lib-search select >> nth=0', '6'); await sleep(700);
  ok(await pg.locator('dialog[open] .lib-item', { hasText: 'ColorSource Spot' }).count() >= 1, 'recherche tolerante (faute de frappe) + filtre 6 canaux');
  ok(await pg.evaluate(() => document.activeElement === document.querySelector('dialog[open] .lib-search input')), 'la recherche garde le focus pendant la frappe');
  await pg.locator('dialog[open] .lib-item', { hasText: 'ColorSource Spot' }).first().click(); await sleep(600);
  ok(/Direct/.test(await pg.locator('dialog[open] .lib-mode[aria-checked=true]').innerText()) && await pg.locator('dialog[open] .lib-mode[aria-checked=true] .lib-ch').count() === 6, 'chaque mode avec ses canaux nommes (mode 6 canaux preselectionne)');
  await pg.click('dialog[open] button:has-text("Créer")'); await sleep(400);
  ok((await pg.locator('.md-row').count()) === 3, 'modele de la bibliotheque cree');
  await pg.click('#mdPane button:has-text("Enregistrer")'); await sleep(900);
  const c = await cfg(); ok(c.models.some(m => m.source && m.source.ofl === 'etc/colorsource-spot') && c.models.length >= 2 && c.fixtures.every(f => c.models.find(m => m.id === f.model).layout === f.layout), 'enregistre : modeles et layouts coherents ' + JSON.stringify(c.models.map(m => m.layout)));
  const m1 = c.models.find(m => m.id === c.fixtures[0].model); ok(m1.layout === 'R,G,D,B,L,A,U' || m1.layout.startsWith('R,G,D'), 'layout du modele modifie applique aux projecteurs: ' + c.fixtures[0].layout);
  ok(errs.length === 0, 'aucune erreur JS ' + errs.join(' | '));
  await b.close(); await T.finish();
})().catch(e => T.fail(e));
