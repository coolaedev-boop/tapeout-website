// Shows the built site.
//   node serve.mjs          on this computer only: http://localhost:4173
//   node serve.mjs --lan    on your own network too, over https, so phones and tablets get everything a real site gets
import http from 'node:http'; import https from 'node:https'; import net from 'node:net'; import os from 'node:os'; import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, 'public'), lan = process.argv.includes('--lan'), port = +process.argv.slice(2).find(a => /^\d+$/.test(a)) || 4173;
const types = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', mp4: 'video/mp4', m4a: 'audio/mp4', woff2: 'font/woff2', zip: 'application/zip', txt: 'text/plain', xml: 'application/xml', wasm: 'application/wasm' };
const text = f => fs.existsSync(path.join(root, f)) ? fs.readFileSync(path.join(root, f), 'utf8') : '';
// On your own network, what a phone reports and how long each file takes goes to .local/log.txt.
const log = t => { if (lan) try { fs.appendFileSync(path.join(here, '.local', 'log.txt'), `${new Date().toLocaleTimeString()} ${t}\n`); } catch { /* only a note */ } };
function answer(q, s) {
  if (lan && q.method === 'POST' && q.url === '/__log') { let t = ''; q.on('data', d => { if (t.length < 4000) t += d; }); q.on('end', () => { log(`${q.socket.remoteAddress} ${t.replace(/[\x00-\x1f]+/g, ' ').slice(0, 2000)}`); s.writeHead(204); s.end(); }); return; }
  const from = Date.now(); s.on('close', () => log(`  ${q.socket.remoteAddress} ${s.statusCode} ${q.url} ${Date.now() - from} ms${s.writableFinished ? '' : ' CUT OFF'}`));
  const go = Object.fromEntries(text('_redirects').split('\n').filter(Boolean).map(l => l.split(' ')));
  let p;
  try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); }
  catch { s.writeHead(400); return s.end(); }
  if (!p.startsWith('/') || p.startsWith('//') || /[\\\x00-\x1f]/.test(p) || p.split('/').some(x => x === '..' || x.startsWith('.'))) { s.writeHead(400); return s.end(); }
  const block = p.startsWith('/play/') ? '/play/*' : p.startsWith('/manual/') ? '/manual/*' : '/*';
  const csp = text('_headers').split('\n').slice(text('_headers').split('\n').indexOf(block) + 1).find(line => line.startsWith('  Content-Security-Policy:'))?.split(': ')[1];
  if (Object.hasOwn(go, p)) { s.writeHead(302, { Location: go[p] }); return s.end(); }
  let f = path.join(root, p), code = 200; if (f !== root && !f.startsWith(root + path.sep)) { s.writeHead(403); return s.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) { if (!p.endsWith('/')) { s.writeHead(301, { Location: p + '/' }); return s.end(); } f = path.join(f, 'index.html'); }
  if (!fs.existsSync(f) || path.basename(f)[0] === '_' && !p.includes('/_framework/')) { f = path.join(root, '404.html'); code = 404; }
  const h = { 'Content-Type': types[path.extname(f).slice(1)] || 'application/octet-stream', 'Cache-Control': p.includes('/_framework/') ? 'public, max-age=31536000, immutable' : 'no-store', 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': csp, 'X-Content-Type-Options': 'nosniff' };
  if (fs.existsSync(f + '.br') && /\bbr\b/.test(q.headers['accept-encoding'] ?? '')) { h['X-Size'] = fs.statSync(f).size; f += '.br'; h['Content-Encoding'] = 'br'; h.Vary = 'Accept-Encoding'; } else h['Accept-Ranges'] = 'bytes';
  const n = fs.statSync(f).size, r = h['Content-Encoding'] ? null : /bytes=(\d*)-(\d*)/.exec(q.headers.range || '');
  if (r && code === 200) { const a = r[1] ? +r[1] : Math.max(0, n - +r[2]), b = r[1] && r[2] ? Math.min(+r[2], n - 1) : n - 1; if (a > b || a >= n || (!r[1] && !r[2])) { s.writeHead(416, { 'Content-Range': 'bytes */' + n }); return s.end(); } s.writeHead(206, { ...h, 'Content-Range': `bytes ${a}-${b}/${n}`, 'Content-Length': b - a + 1 }); return fs.createReadStream(f, { start: a, end: b }).pipe(s); }
  s.writeHead(code, { ...h, 'Content-Length': n }); fs.createReadStream(f).pipe(s);
}
http.createServer(answer).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
if (lan) {
  const mine = Object.values(os.networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)).map(a => a.address), at = f => path.join(here, '.local', f);
  // A certificate of this computer's own. A browser warns about it once, because nobody else vouches for it.
  const names = [...mine.map(a => 'IP:' + a), 'DNS:localhost'].join(',');
  if (!fs.existsSync(at('for.txt')) || fs.readFileSync(at('for.txt'), 'utf8') !== names) {
    fs.mkdirSync(at(''), { recursive: true, mode: 0o700 });
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '365', '-subj', '/CN=Tapeout test site', '-addext', 'subjectAltName=' + names, '-addext', 'extendedKeyUsage=serverAuth', '-keyout', at('key.pem'), '-out', at('cert.pem')], { stdio: 'ignore' });
    fs.chmodSync(at('key.pem'), 0o600); fs.writeFileSync(at('for.txt'), names);
  }
  const safe = https.createServer({ key: fs.readFileSync(at('key.pem')), cert: fs.readFileSync(at('cert.pem')) }, answer), plain = http.createServer((q, s) => { s.writeHead(302, { Location: `https://${q.headers.host}${q.url}` }); s.end(); });
  // One port for both: a browser that starts without https is sent on.
  const door = net.createServer({ pauseOnConnect: false }, c => { c.on('error', () => c.destroy()); c.once('readable', () => { const first = c.read(1); if (!first) return c.destroy(); c.unshift(first); (first[0] === 22 ? safe : plain).emit('connection', c); }); });
  for (const a of mine) net.Server.prototype.listen.call(a === mine[0] ? door : net.createServer(c => door.emit('connection', c)), port + 1, a, () => console.log(`https://${a}:${port + 1}   only on your own network`));
}
