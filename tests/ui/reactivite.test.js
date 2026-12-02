// Reactivite : etat pousse en direct (/api/events), faders envoyes dans l'ordre, cadence Art-Net plafonnee
// usage : node tests/ui/reactivite.test.js [dossier de l'application]
const H = require('./harness');
const { chromium } = require('playwright');
const fx = (i, a) => ({ id: 'f' + i, name: 'Spot ' + i, universe: 0, address: a, layout: 'D,R,G,B,L,0' });
const T = H.create({ port: 18880, capPort: 16466, config: { fixtures: [fx(1, 1), fx(2, 7)] } });
const { sleep, ok } = T;
const post = body => fetch(`http://127.0.0.1:${T.port}/api/state`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

(async () => {
  await T.ready();
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(`http://127.0.0.1:${T.port}/`); await sleep(2000);
  ok(await pg.evaluate(() => Date.now() - lastLive < 3000), 'flux en direct ouvert');
  // un autre appareil change l'etat : l'ecran suit sans attendre l'interrogation (1 s avant)
  const t0 = Date.now(); await post({ blackout: true });
  await pg.waitForFunction(() => state.blackout === true, null, { timeout: 3000, polling: 10 }).catch(() => { });
  const dt = Date.now() - t0;
  ok(dt < 500, 'changement fait ailleurs affiche en ' + dt + ' ms');
  await post({ blackout: false }); await sleep(300);
  // rafale de fader : un seul envoi a la fois, la derniere valeur gagne
  await pg.evaluate(async () => { for (let i = 0; i <= 80; i++) { queue({ master: 100 + i }); await new Promise(r => setTimeout(r, 3)); } });
  await sleep(800);
  ok((await T.state()).state.master === 180, 'rafale de fader : la derniere valeur est celle du serveur');
  // cadence Art-Net : meme sous une rafale, pas plus de 44 trames par seconde
  T.clear(); const t1 = Date.now();
  await pg.evaluate(async () => { for (let i = 0; i < 300; i++) { queue({ master: i % 255 }); await new Promise(r => setTimeout(r, 3)); } });
  const n = T.frames.length, secs = (Date.now() - t1) / 1000;
  ok(n <= Math.ceil(44 * secs) + 2, `cadence Art-Net plafonnee (${n} trames en ~${secs.toFixed(1)} s)`);
  ok(errs.length === 0, 'aucune erreur JS ' + errs.join(' | '));
  await b.close(); await T.finish();
})().catch(e => T.fail(e));
