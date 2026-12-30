import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const sha = data => crypto.createHash('sha256').update(data).digest('hex');
export function checkSample(play, manual) {
  const file = name => fs.readFileSync(path.join(play, name));
  const manifest = name => JSON.parse(file(name));
  const sample = manifest('sample.json');
  if (sample.edition !== 'browser-sample' || sample.configuration !== 'Release' ||
      sample.first !== 'First Light' || sample.levels < 19 || sample.levels > 35 || !/^[0-9a-f]{64}$/.test(sample.campaign)) throw Error('Expected the two-chapter Release browser sample.');
  for (const name of ['index.html', 'main.js', 'boot.js', 'play.css', 'audio.js', 'safety.js', 'saves.js', 'gpu.js', 'code/index.html', 'code/bridge.js', 'NOTICE.txt', 'Tektur.woff2'])
    if (!file(name).length) throw Error('Empty game file ' + name);
  const hash = sha(file('_framework/dotnet.js')).slice(0, 10);
  if (!file('main.js').toString().includes('dotnet.js?' + hash)) throw Error('Mismatched .NET loader.');
  const parts = Object.entries(manifest('parts.json'));
  if (!parts.length) throw Error('Missing split WebAssembly engine.');
  for (const [name, count] of parts) {
    if (!/^dotnet\.native\.[\w-]+\.wasm$/.test(name) || !Number.isInteger(count) || count < 1 || count > 8) throw Error('Invalid engine part list.');
    for (let i = 0; i < count; i++) {
      const data = file(`_framework/${name}.${i}.wasm`);
      if (!data.length || data.length > 16e6 || (!i && data.toString('hex', 0, 4) !== '0061736d')) throw Error('Broken engine part ' + i);
    }
  }
  const pack = manifest('files.json'), bytes = file('files.bin');
  if (pack.stamp !== sha(bytes).slice(0, 10) ||
      pack.files.reduce((n, [, size]) => n + size, 0) !== zlib.gunzipSync(bytes, { maxOutputLength: 64 * 1024 * 1024 }).length) throw Error('Incomplete game resources.');
  for (const [name] of pack.files) {
    if (name.startsWith('/manual/') && !fs.existsSync(path.join(manual, name.slice(8)))) throw Error('Missing game manual page ' + name);
    if (name.endsWith('.assembly')) throw Error('Do not package assemblies in the browser sample.');
  }
  const hashes = {};
  for (const name of fs.readdirSync(play, { recursive: true }).sort()) {
    const stat = fs.lstatSync(path.join(play, name));
    if (stat.isDirectory()) continue;
    if (!stat.isFile() || /(^|[\\/])\.| \d+\.\w+$|\.(pdb|map|key|pem|env|cs|csproj|zip)$/i.test(name)) throw Error('Unexpected game resource ' + name);
    if (name.endsWith('.br')) {
      if (!zlib.brotliDecompressSync(file(name)).equals(file(name.slice(0, -3)))) throw Error('Stale precompressed file ' + name);
    } else hashes[name] = sha(file(name));
  }
  if (!Object.keys(hashes).some(n => /^_framework\/VLS\.Web\.[\w-]+\.wasm$/.test(n))) throw Error('Missing Tapeout engine.');
  return { ...sample, build: sha(JSON.stringify(hashes)).slice(0, 16), files: hashes };
}
