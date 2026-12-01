// Banc d'essai commun des tests d'interface : copie l'application dans un dossier temporaire, lui donne une config
// de test (Art-Net vers 127.0.0.1), la lance, ecoute ce qu'elle envoie et compte les verifications.
// usage d'un test : node tests/ui/xxx.test.js [dossier de l'application]   (par defaut : le depot)
const { spawn, execSync } = require('child_process');
const dgram = require('dgram');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function create({ config, port, capPort, python = process.env.PYTHON || 'python3' }) {
  const src = path.resolve(process.argv[2] || ROOT);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'dmxtest_')), dst = path.join(work, 'app');
  execSync(`cp -r "${src}" "${dst}" && rm -rf "${dst}/.git" "${dst}/tests" "${dst}/config.json" "${dst}/state.json"`);
  fs.writeFileSync(path.join(dst, 'config.json'), JSON.stringify(Object.assign({ target_ip: '127.0.0.1', port: capPort, fps: 30 }, config)));
  let frames = [];
  const cap = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  cap.on('message', d => { if (d[8] === 0 && d[9] === 0x50 && d[14] === 0) frames.push([...d.slice(18, 18 + 130)]); });   // ArtDmx, univers 0
  cap.bind(capPort, '127.0.0.1');
  const srv = spawn(python, ['damogran.py', '--no-browser', '--port', String(port)], { cwd: dst, stdio: 'ignore' });
  let fails = 0;
  const T = {
    port, dst, sleep, python,
    get frames() { return frames; },
    clear() { frames = []; },
    last() { return frames[frames.length - 1] || []; },
    ok(cond, msg) { console.log((cond ? 'OK   ' : 'FAIL ') + msg); if (!cond) fails++; },
    async ready() {   // attend que le serveur reponde (au lieu d'une pause fixe)
      for (let i = 0; i < 100; i++) { try { await fetch(`http://127.0.0.1:${port}/api/state`); return; } catch (e) { await sleep(100); } }
      throw new Error('le serveur ne repond pas');
    },
    url: p => `http://127.0.0.1:${port}${p || '/'}`,
    state: async () => (await fetch(`http://127.0.0.1:${port}/api/state`)).json(),
    async finish() {
      srv.kill(); cap.close(); fs.rmSync(work, { recursive: true, force: true });
      console.log(fails ? 'ECHECS : ' + fails : 'TOUT OK');
      process.exit(fails ? 1 : 0);
    },
    fail(e) { console.error(e); srv.kill(); process.exit(2); },
  };
  return T;
}
module.exports = { create, sleep, ROOT };
