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
  // serveur TURN : ajoute au lien (&t=) et aux options WebRTC du PC
  await pg.goto(`http://127.0.0.1:${T.port}/`); await sleep(800);
  const turn = await pg.evaluate(() => {
    config.remote = { on: true, id: 'damogran-x', key: 'k1', mode: 'hosted', page: 'https://e.x/', turn: { urls: ['turns:a.b:443', 'turn:a.b:443?transport=tcp'], user: 'u', pass: 'p' } };
    const u = new URL(rcUrl()), t = u.searchParams.get('t');
    return { url: u.search, dec: JSON.parse(atob(t.replace(/-/g, '+').replace(/_/g, '/'))), opt: peerOptions(rcTurn()), sans: peerOptions(null) };
  });
  ok(turn.dec.u.length === 2 && turn.dec.n === 'u' && turn.dec.c === 'p' && /^\?p=damogran-x&k=k1&t=/.test(turn.url), 'lien : ?p&k&t= avec le serveur TURN');
  ok(turn.opt.config.iceServers.length === 4 && turn.opt.config.iceServers[3].username === 'u', 'PC : serveur TURN ajoute aux serveurs par defaut');
  ok(turn.sans.config.iceServers.length === 3 && JSON.stringify(turn.sans.config).includes('stun.cloudflare.com'), 'sans TURN : plusieurs STUN + relais PeerJS');
  { const tp = await ctx.newPage(), enc = Buffer.from(JSON.stringify({ u: ['turns:a.b:443'], n: 'u', c: 'p' })).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    await tp.goto('file://' + require('path').join(H.ROOT, 'remote', 'index.html') + '?p=damogran-abc&k=cle123&t=' + enc); await sleep(800);
    const got = await tp.evaluate(() => JSON.parse(localStorage.getItem('damogran.remote')));
    ok(got.t && got.t.u[0] === 'turns:a.b:443' && got.t.n === 'u' && got.t.c === 'p', 'telephone : serveur TURN lu dans le lien');
    await tp.close(); }
  // diagnostic IPv4 / IPv6 des candidats ICE (PC et telephone : meme logique)
  const cands = [{ type: 'host', address: '192.168.1.5' }, { type: 'host', address: '2a01:cb00::1' }, { type: 'host', address: 'abc.local' }, { type: 'srflx', candidate: 'candidate:1 1 udp 1686052607 81.2.3.4 5555 typ srflx' }, { type: 'srflx', candidate: 'candidate:2 1 udp 1686052607 2a01:cb00::2 5555 typ srflx' }];
  const fam = await pg.evaluate(cs => { const c = {}; for (const x of cs) { const t = x.type, f = candFamily(x); (c[t] = c[t] || {})[f] = (c[t][f] || 0) + 1; } return candLine(c); }, cands);
  ok(fam === 'host v4:1 v6:1 mdns:1 · srflx v4:1 v6:1 · relay 0', 'diagnostic PC : candidats par famille (' + fam + ')');
  { const tp = await ctx.newPage(); await tp.goto('file://' + require('path').join(H.ROOT, 'remote', 'index.html') + '?p=damogran-abc&k=cle123'); await sleep(600);
    const l = await tp.evaluate(cs => { const c = {}; for (const x of cs) candCount(c, x); return candLine(c); }, cands);
    ok(l === fam, 'diagnostic telephone : meme resultat (' + l + ')'); await tp.close(); }
  { const tp = await ctx.newPage(); await tp.goto('file://' + require('path').join(H.ROOT, 'remote', 'index.html') + '?p=damogran-abc&k=cle123'); await sleep(600);
    const r = await tp.evaluate(() => ({ oui: ['104.28.42.18', '172.226.208.40', '2a09:bac2:347d:28aa::40d:34', '2a02:26f7:c9d0:6406:0:e000:0:14'].map(viaPrivateRelay), non: ['176.140.58.168', '82.67.251.12', '2a01:e0a:e0b:9680::1', '172.217.1.1'].map(viaPrivateRelay) }));
    ok(r.oui.every(Boolean) && !r.non.some(Boolean), 'relais prive iCloud reconnu a son adresse (' + JSON.stringify(r) + ')');
    await tp.evaluate(() => relayWarn());
    ok(await tp.locator('#msgWarn').isVisible(), 'relais prive iCloud : message affiche');
    await tp.close(); }
  // page telecommande hebergee : l'identifiant et la cle sont lus dans ?p=&k= (ou dans l'ancien #p=&k=), puis retires de l'adresse
  for (const [suffix, nom] of [['?p=damogran-abc&k=cle123', 'query'], ['#p=damogran-abc&k=cle123', 'fragment']]) {
    const rp = await ctx.newPage();
    await rp.goto('file://' + require('path').join(H.ROOT, 'remote', 'index.html') + suffix); await sleep(800);
    const got = await rp.evaluate(() => JSON.parse(localStorage.getItem('damogran.remote') || 'null'));
    ok(got && got.p === 'damogran-abc' && got.k === 'cle123', 'telecommande hebergee : lien en ' + nom + ' lu');
    ok(!/[?#]/.test(await rp.evaluate(() => location.href.replace(/^file:/, ''))), 'telecommande hebergee : cle retiree de la barre d\'adresse (' + nom + ')');
    if (nom === 'query') { await rp.waitForFunction(() => /liaison :/.test(document.getElementById('msgInfo').textContent), null, { timeout: 8000 }).catch(() => { }); const info = await rp.evaluate(() => document.getElementById('msgInfo').textContent); ok(/Salle damogran-abc/.test(info) && /relais :/.test(info) && /liaison :/.test(info), 'message de connexion : salle + statut (' + info + ')'); }
    await rp.close();
  }
  ok(errs.length === 0, 'aucune erreur JS ' + errs.join('|'));
  await b.close(); await T.finish();
})().catch(e => T.fail(e));
