// Regie : couleurs, blancs, ambiances, GO, clavier, effets, identification, reseau, testeur, console Art-Net
// usage : node tests/ui/regie-reglages-console.test.js [dossier de l'application]
const H = require('./harness');
const { chromium } = require('playwright');
const dgram = require('dgram');
const fx = (i, n, a, g) => ({ id: 'f' + i, name: n, universe: 0, address: a, layout: 'D,R,G,B,L,0', groups: g });
const T = H.create({ port: 18860, capPort: 16462, config: { fixtures: [fx(1, 'A', 1, ['Faces']), fx(2, 'B', 7, ['Faces']), fx(3, 'C', 13, ['Contres']), fx(4, 'D', 19, ['Contres'])] } });
const { sleep, ok } = T;
const last = () => T.last();
const settle = async (ms = 450) => { T.clear(); await sleep(ms); return T.last(); };   // attend un instant puis rend la derniere image envoyee
const st = async () => (await (await fetch(`http://127.0.0.1:${T.port}/api/state`)).json());

(async () => {
  await sleep(1200);
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.goto(`http://127.0.0.1:${T.port}/`); await sleep(1000);
  // --- spots, couleurs
  await pg.click('#selAll'); await sleep(150);
  ok((await pg.locator('#cards .card.sel').count()) === 4, 'tout cocher');
  await pg.click('#swatches button[aria-label="Rouge"]'); let f = await settle();
  ok(f[0] === 255 && f[1] === 255 && f[2] === 0 && f[6] === 255, 'rouge sur tous les spots ' + f.slice(0, 7));
  await pg.click('#quickWhites button:has-text("Chaud")'); f = await settle();
  ok(f[1] > 0 && f[2] > 0 && f[4] > 0, 'blanc chaud (R G L) ' + f.slice(0, 6));
  await pg.evaluate(() => { const t = document.getElementById('tint'); t.value = 60; t.dispatchEvent(new Event('input')); }); f = await settle();
  ok(f[1] > 0, 'correction vert/rose appliquee');
  await pg.evaluate(() => { const t = document.getElementById('selDim'); t.value = 128; t.dispatchEvent(new Event('input')); }); f = await settle();
  ok(f[0] === 128 && f[6] === 128, 'luminosite des spots cochés = 128');
  await pg.locator('#selRaw .fader').first().focus(); await pg.keyboard.press('Home'); f = await settle();
  ok(f[1] === 0, 'fader rouge au clavier (Home = 0)');
  await pg.click('#swatches button[aria-label="Bleu"]'); await settle();
  // --- carre + hex deja testes ; blackout / master
  await pg.click('#blackout'); f = await settle(); ok(f[0] === 0 && f[6] === 0, 'blackout : dimmers a 0');
  await pg.click('#blackout'); f = await settle(); ok(f[0] > 0, 'rallumer');
  await pg.evaluate(() => { const m = document.getElementById('master'); m.value = 64; m.dispatchEvent(new Event('input')); }); f = await settle();
  ok(f[0] > 0 && f[0] < 100, 'lumiere generale 64/255 -> ' + f[0]);
  await pg.evaluate(() => { const m = document.getElementById('master'); m.value = 255; m.dispatchEvent(new Event('input')); }); await settle();
  // --- ambiances
  await pg.click('#sceneNew'); await pg.fill('#sceneName', 'Bleue'); await pg.click('#sceneDlgBtns button:has-text("Enregistrer")'); await sleep(500);
  await pg.click('#swatches button[aria-label="Vert"]'); await sleep(300);
  await pg.click('#sceneNew'); await pg.fill('#sceneName', 'Verte'); await pg.click('#sceneDlgBtns button:has-text("Enregistrer")'); await sleep(500);
  ok((await pg.locator('#sceneList .tile').count()) === 2, '2 ambiances enregistrees');
  await pg.selectOption('#fades', '0'); await sleep(300);
  await pg.click('#sceneList .tile:nth-child(1) .pick'); f = await settle(600);
  ok(f[3] > 200 && f[2] < 100, 'rappel de « Bleue » : B allume ' + f.slice(0, 6));
  await pg.click('#goBtn'); f = await settle(600); ok(f[2] > 200 && f[3] < 5, 'GO -> « Verte » : G allume ' + f.slice(0, 6));
  await pg.evaluate(() => document.activeElement.blur()); await pg.keyboard.press('Space'); f = await settle(600); ok(f[3] > 200, 'Espace = GO (retour a « Bleue »)');
  await pg.evaluate(() => document.activeElement.blur()); await pg.keyboard.press('2'); f = await settle(600); ok(f[2] > 200, 'touche 2 = « Verte »');
  await pg.evaluate(() => document.activeElement.blur()); await pg.keyboard.press('b'); f = await settle(); ok(f[0] === 0, 'touche B = blackout'); await pg.evaluate(() => document.activeElement.blur()); await pg.keyboard.press('b'); await settle();
  // --- effets
  await pg.selectOption('#fxSel', 'party'); await sleep(300);
  const a = (await settle(300)).slice(0, 12), c = (await settle(900)).slice(0, 12);
  ok(JSON.stringify(a) !== JSON.stringify(c), 'effet « C\'est la fête » : la lumiere bouge');
  ok(await pg.locator('#fxSpeedRow').isVisible(), 'vitesse visible pendant un effet');
  await pg.selectOption('#fxSel', ''); await sleep(300);
  // --- identification
  await pg.click('#identify'); T.clear(); await sleep(900);
  ok(T.frames.some(x => x[1] === 255 && x[2] === 255 && x[4] === 255), 'identifier : clignotement plein');
  await sleep(2800);
  // --- reseau
  await pg.goto(`http://127.0.0.1:${T.port}/#reglages/network`); await sleep(900);
  await pg.fill('#cfgFps', '20'); await pg.click('#saveNet'); await sleep(800);
  ok((await st()).config.fps === 20 && (await st()).config.fixtures.length === 4, 'reseau : fps enregistre, projecteurs intacts');
  await pg.fill('#rawAddr', '100'); await pg.evaluate(() => { const r = document.getElementById('rawVal'); r.value = 77; r.dispatchEvent(new Event('input')); }); f = await settle(500);
  ok(f[99] === 77, 'testeur de canal : canal 100 = 77');
  await pg.click('#rawStop'); f = await settle(500); ok(f[99] === 0, 'testeur arrete');
  // --- clavier
  await pg.goto(`http://127.0.0.1:${T.port}/#reglages/keys`); await sleep(500);
  await pg.uncheck('#keysOn'); await pg.goto(`http://127.0.0.1:${T.port}/#spots`); await sleep(900);
  const before = (await st()).state.active_scene; await pg.evaluate(() => document.activeElement.blur()); await pg.keyboard.press('Space'); await sleep(600);
  ok((await st()).state.active_scene === before, 'clavier coupe : Espace ne fait rien');
  ok(await pg.locator('#goKey').isHidden(), 'rappel des raccourcis masque');
  // --- console : paquets Art-Net de la console (univers 1, fader 1 -> luminosite du spot A)
  const pkt = v => { const h = Buffer.alloc(18 + 2); h.write('Art-Net\0', 0, 'latin1'); h.writeUInt16LE(0x5000, 8); h.writeUInt16BE(14, 10); h.writeUInt16LE(1, 14); h.writeUInt16BE(2, 16); h[18] = v; return h; };
  const u = dgram.createSocket('udp4'); u.send(pkt(0), 6454, '127.0.0.1'); await sleep(300); u.send(pkt(200), 6454, '127.0.0.1'); await sleep(600); u.close();
  ok((await st()).state.fixtures.f1.dim === 200, 'console : fader 1 (200) -> luminosite du spot A = ' + (await st()).state.fixtures.f1.dim);
  await pg.goto(`http://127.0.0.1:${T.port}/#reglages/console`); await sleep(1500);
  ok((await pg.locator('#strips .strip').count()) === 10, 'console : 10 faders dessines');
  await pg.click('#learnBtn'); ok((await pg.locator('#learnBtn').getAttribute('aria-pressed')) === 'true', 'apprendre un fader actif');
  ok(errs.length === 0, 'aucune erreur JS ' + errs.join(' | '));
  await b.close(); await T.finish();
})().catch(e => T.fail(e));
