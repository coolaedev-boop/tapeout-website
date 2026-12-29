// Copies the verified Release browser sample and manual from the game repo into Website/play and Website/manual
// so Website/ can be built and deployed as a standalone GitHub repository.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSample } from './play-build.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const webTree = process.env.TAPEOUT_WEB_TREE || path.join(process.env.HOME ?? '', '.t3/worktrees/Tapeout/web');

const manualSrc = [
  path.join(webTree, 'assets/manual'),
  path.resolve(root, '../VirtualLogicSimulator/VirtualLogicSimulator/assets/manual')
].find(d => fs.existsSync(d));

const playSrc = process.env.TAPEOUT_PLAY || [
  path.join(webTree, 'tools/WebEngine/out/play'),
  path.resolve(root, '../VirtualLogicSimulator/VirtualLogicSimulator/tools/WebEngine/out/play')
].find(d => fs.existsSync(path.join(d, 'sample.json')));

if (!manualSrc) {
  console.error('Could not find game manual directory. Set TAPEOUT_WEB_TREE if needed.');
  process.exit(1);
}
if (!playSrc) {
  console.error('Could not find Release browser sample (out/play/sample.json). Set TAPEOUT_PLAY or TAPEOUT_WEB_TREE.');
  process.exit(1);
}

const keep = f => !path.basename(f).startsWith('.') && !/ \d+\.\w+$/.test(path.basename(f));

const manualDst = path.join(root, 'manual');
const playDst = path.join(root, 'play');

fs.rmSync(manualDst, { recursive: true, force: true });
fs.cpSync(manualSrc, manualDst, { recursive: true, filter: keep });

fs.rmSync(playDst, { recursive: true, force: true });
fs.cpSync(playSrc, playDst, { recursive: true, filter: keep });

const revision = checkSample(playDst, manualDst);
console.log(`Synced manual from ${manualSrc}`);
console.log(`Synced verified browser sample ${revision.build} from ${playSrc}`);
