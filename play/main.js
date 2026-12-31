// The page around the game: files, saves, the frame clock, and every key, mouse, finger and pad.
import { dotnet } from './_framework/dotnet.js?6c49ad2ec0';
import { openGraphics, readPixels } from './gpu.js';
import * as sound from './audio.js';
import * as saves from './saves.js';
import { checkSelection, unpack, MiB } from './safety.js';

const $ = id => document.getElementById(id), query = new URLSearchParams(location.search);
let canvas = $('game');
const field = $('keys'), mac = /Mac|iPhone|iPad/.test(navigator.platform);
const step = (text, part) => { $('step').textContent = text; $('bar').firstChild.style.width = Math.round(part * 100) + '%'; };
// On the home network the test server writes down how far a phone came. A public site has no such place and is never asked.
const began = performance.now(), note = /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(location.hostname) ? text => { try { navigator.sendBeacon('/__log', `${Math.round(performance.now() - began)} ms  ${text}`); } catch { /* only a note */ } } : () => { };
note('page ' + navigator.userAgent + (self === top ? '' : ' in the site'));
addEventListener('error', e => note('error ' + e.message)); addEventListener('unhandledrejection', e => note('rejected ' + (e.reason?.message ?? e.reason)));
function failed(text, error) {
  running = false;
  sound.pause(true);
  note('failed ' + (error?.stack ?? error));
  dispatchEvent(new CustomEvent('tapeout-error', { detail: text }));
}
let hideNotice;
function notice(text, permanent = false) {
  clearTimeout(hideNotice);
  $('notice').textContent = text;
  $('notice').hidden = false;
  if (!permanent) hideNotice = setTimeout(() => $('notice').hidden = true, 7000);
}
function saveProblem() { notice('Could not save in this browser. Download your board before leaving.', true); }
function gamepads() {
  try { return document.hasFocus() ? navigator.getGamepads?.() ?? [] : []; }
  catch { return []; }
}

let game, runtime, gpu, running = false, offscreen = false, stopped = false, raf = 0, autosave = 0;
const heap = () => runtime.localHeapViewU8();

// ---------- what the game asks of the page ----------
const pointers = ['default', 'text', 'move', 'ns-resize', 'ew-resize', 'nesw-resize', 'nwse-resize', 'pointer', 'wait', 'progress', 'not-allowed'];
const panels = {}, addresses = { learn: '../manual/index.html', code: 'code/index.html' };
let typing = false, byFinger = false, tapped = 0;
// The field always holds one letter, so that a phone's delete key has something to delete and says so.
const empty = () => { field.value = '-'; field.setSelectionRange?.(1, 1); };
const openKeys = () => { if (document.activeElement !== field) { empty(); field.focus({ preventScroll: true }); } };
// The keyboard lies over the page. When it hides the place that was tapped, the game moves up by that much.
function clearKeys() {
  const seen = visualViewport?.height ?? innerHeight, keys = innerHeight - seen > 120 && document.activeElement === field;
  $('stage').style.transform = keys && tapped > seen - 70 ? `translateY(${Math.round(seen * .45 - tapped)}px)` : '';
}
// A panel with a page of its own, such as Code, takes all of the glass the keyboard leaves.
function clearPanels() {
  const v = visualViewport, up = v && innerHeight - v.height > 120;
  for (const frame of Object.values(panels)) {
    const on = up && document.activeElement === frame;
    frame.classList.toggle('typing', on);
    if (on) { frame.style.setProperty('--top', v.offsetTop + 'px'); frame.style.setProperty('--high', v.height + 'px'); }
  }
}
visualViewport?.addEventListener('resize', () => { clearKeys(); clearPanels(); });
visualViewport?.addEventListener('scroll', clearPanels);
const page = {
  largestTexture: () => gpu.largest,
  texture: (id, w, h, p) => gpu.texture(heap(), id, w, h, p),
  updateTexture: (id, x, y, w, h, p, row) => gpu.update(heap(), id, x, y, w, h, p, row),
  dropTexture: id => gpu.drop(id),
  render: (block, length, x, y, w, h) => gpu.render(heap(), block, length, x, y, w, h),
  readPixels: (x, y, w, h, into) => readPixels(canvas, x, y, w, h, heap().subarray(into, into + w * h * 4)),
  cursor: c => { canvas.style.cursor = c < 0 ? 'none' : pointers[c] ?? 'default'; },
  typing: on => { typing = on; if (on && byFinger) openKeys(); if (!on && document.activeElement === field) { field.blur(); canvas.focus({ preventScroll: true }); } },
  copy: text => navigator.clipboard?.writeText(text).catch(() => {}),
  openLink: address => { if (/^https?:/.test(address)) window.open(address, '_blank', 'noopener'); },
  download: (name, data) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  },
  pickFile: () => {
    const input = document.createElement('input'); input.type = 'file';
    input.onchange = () => { if (input.files.length) take(input.files, true); };
    input.click();
  },
  audioLead: sound.lead,
  audio: (p, frames) => sound.play(new Int16Array(heap().slice(p, p + frames * 4).buffer), frames),
  fetchMusic: async (name, path) => { const wav = await sound.track(name); if (wav) game.Program.PutFile(path, wav); },
  pads: into => {
    const all = gamepads(), out = new Float32Array(heap().buffer, into, 8);
    const wanted = all[out[0]], pad = wanted?.connected && wanted.mapping === 'standard' ? wanted : all.find(p => p?.connected && p.mapping === 'standard');
    if (!pad) return 0;
    // The browser's order of buttons, in the order the game uses.
    const order = [0, 1, 2, 3, 4, 5, 8, 9, 16, 10, 11, 12, 15, 13, 14]; let mask = 0;
    order.forEach((b, i) => { if (pad.buttons[b]?.pressed) mask |= 1 << i; });
    out.set([pad.index, mask, pad.axes[0] || 0, pad.axes[1] || 0, pad.axes[2] || 0, pad.axes[3] || 0, pad.buttons[6]?.value || 0, pad.buttons[7]?.value || 0]);
    if (page.pad !== pad.id) game.WebPanel.Pad(page.pad = pad.id);
    return 1;
  },
  rumble: (slot, low, high) => {
    const motor = gamepads()[slot]?.vibrationActuator;
    if (low + high === 0) motor?.reset?.(); else motor?.playEffect?.('dual-rumble', { duration: 100, strongMagnitude: low, weakMagnitude: high }).catch(() => {});
  },
  // The app for iPhone has a motor to offer. Android's browsers vibrate. Safari does neither, and the game shows a ring instead.
  feel: (cue, strength) => {
    if (self.tapeoutHaptics) { self.tapeoutHaptics.play(cue, strength); return; }
    const beat = { Snap: [8], Tap: [14], Undo: [10], Lay: [22], Cut: [28], Connect: [12, 60, 12], Error: [35, 50, 35], Verify: [20, 40, 20, 40, 60] }[cue];
    navigator.vibrate?.(beat.map((ms, i) => i % 2 ? ms : Math.max(6, Math.round(ms * (.4 + strength * .8)))));
  },
  keep: (path, data) => { saves.keep(path, data.slice ? data.slice() : data).catch(saveProblem); },
  forget: path => { saves.forget(path).catch(saveProblem); },
  panel: (name, action, x, y, w, h, text) => {
    let frame = panels[name];
    if (action === 'open') {
      frame = panels[name] = document.createElement('iframe');
      frame.style.display = 'none'; frame.allow = 'clipboard-read; clipboard-write'; frame.title = name === 'learn' ? 'Learn' : 'Code';
      frame.name = name === 'learn' ? 'tapeout' : '';
      frame.src = addresses[name];
      frame.addEventListener('load', () => {
        frame.contentWindow.addEventListener('focus', () => game.WebPanel.Focused(name, true));
        frame.contentWindow.addEventListener('blur', () => game.WebPanel.Focused(name, false));
      });
      $('panels').append(frame);
    }
    else if (!frame) return;
    else if (action === 'send') { if (name === 'code') frame.contentWindow.tapeout?.receive(text); else frame.contentWindow.postMessage(JSON.parse(text), location.origin); }
    else if (action === 'place') Object.assign(frame.style, { display: 'block', left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    else if (action === 'hide') { frame.style.display = 'none'; canvas.focus({ preventScroll: true }); }
    else if (action === 'focus') frame.contentWindow.focus();
    else if (action === 'blur') canvas.focus({ preventScroll: true });
    else if (action === 'close') { frame.remove(); delete panels[name]; }
  }
};
addEventListener('message', e => {
  if (e.origin !== location.origin) return;
  if (e.source === parent && self !== parent && ['tapeout-pause', 'tapeout-resume'].includes(e.data)) {
    offscreen = e.data === 'tapeout-pause';
    syncVisibility();
    return;
  }
  for (const [name, frame] of Object.entries(panels)) {
    if (e.source !== frame.contentWindow || !running) continue;
    try {
      const message = typeof e.data === 'string' ? e.data : JSON.stringify(e.data);
      if (message?.length <= MiB) game.WebPanel.Receive(name, message);
    } catch { notice('Could not read the panel message.'); }
  }
});

// ---------- files ----------
async function fetchAll(address, done) {
  const r = await fetch(address); if (!r.ok) throw new Error(`${address}: ${r.status}`);
  const total = +r.headers.get('X-Size') || +r.headers.get('Content-Length') || 0, parts = []; let got = 0;
  for (const reader = r.body.getReader(); ;) { const { done: end, value } = await reader.read(); if (end) break; got += value.length; if (got > 32 * MiB) { await reader.cancel(); throw Error('Asset pack too large.'); } parts.push(value); if (total) done(Math.min(1, got / total)); }
  return new Blob(parts);
}
async function gameFiles(done) {
  const response = await fetch('files.json');
  if (!response.ok) throw Error('Missing file list.');
  const list = await response.json();
  if (!/^[a-f0-9]{10}$/.test(list.stamp)) throw Error('Invalid file list.');
  const blob = await fetchAll('files.bin?' + list.stamp, done);
  return unpack(list.files, blob);
}

// ---------- size ----------
let width = 0, height = 0, scale = 0;
function measure() {
  const box = canvas.getBoundingClientRect(), w = Math.max(1, Math.round(box.width)), h = Math.max(1, Math.round(box.height));
  // A phone's own density can mean four times the pixels anyone can see.
  const limit = gpu?.largest ?? 4096;
  const s = Math.min(devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 2 : 3,
    limit / w, limit / h, Math.sqrt(16e6 / (w * h)));
  if (w === width && h === height && s === scale) return;
  [width, height, scale] = [w, h, s];
  canvas.width = Math.floor(w * s); canvas.height = Math.floor(h * s);
  if (running) game.Program.Resize(w, h, s);
}

// ---------- keys ----------
const held = new Set(), pointersDown = new Map();
const mods = e => [e.shiftKey, e.ctrlKey, e.altKey, e.metaKey];
const letGo = () => {
  for (const code of held) game.Program.Key(code, false, false, false, false, false);
  held.clear();
  for (const [id, e] of pointersDown) {
    if (e.pointerType === 'mouse') for (let i = 0; i < 5; i++) game.Program.MouseButton(i, false);
    else game.Program.Touch(id, e.pointerType === 'pen', 3, 0, 0, 0, performance.now());
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  pointersDown.clear();
};
// These stay with the browser: reload, developer tools, tabs and windows.
const browsers = e => e.code === 'F5' || e.code === 'F12' || (e.ctrlKey || e.metaKey) && (['KeyR', 'KeyT', 'KeyW', 'KeyN', 'KeyL', 'KeyQ', 'Equal', 'Minus', 'Digit0', 'NumpadAdd', 'NumpadSubtract'].includes(e.code) || e.altKey && e.code === 'KeyI');
function listen() {
  addEventListener('keydown', e => {
    if (!running || browsers(e) || e.target.closest?.('button,a')) return;
    if (e.code === 'F6' && self !== parent) {
      e.preventDefault();
      letGo();
      parent.postMessage('tapeout-release', location.origin);
      return;
    }
    sound.unlock();
    const command = e.ctrlKey || e.metaKey;
    // The paste event brings the text. The key follows it from there.
    if (command && e.code === 'KeyV') return;
    if (e.isComposing || e.target === field && !command && (e.key.length === 1 || e.key === 'Unidentified' || e.keyCode === 229)) return;
    if (e.repeat && !held.has(e.code)) return;
    held.add(e.code);
    game.Program.Key(e.code, true, ...mods(e));
    if (e.key.length === 1 && !command) game.Program.Text(e.key);
    e.preventDefault();
  });
  addEventListener('keyup', e => {
    if (!running) return;
    held.delete(e.code);
    game.Program.Key(e.code, false, ...mods(e));
    // While Cmd is down a Mac never tells when other keys go up.
    if (e.key === 'Meta') letGo();
  });
  const press = code => { game.Program.Key(code, true, false, false, false, false); requestAnimationFrame(() => requestAnimationFrame(() => game.Program.Key(code, false, false, false, false, false))); };
  field.addEventListener('input', e => {
    if (e.isComposing) return;
    const text = field.value.replace(/^-/, '');
    if (!field.value) press('Backspace'); else if (text === '\n') press('Enter'); else if (text) game.Program.Text(text);
    empty();
  });
  field.addEventListener('compositionend', () => { const text = field.value.replace(/^-/, ''); if (text) game.Program.Text(text); empty(); });
  field.addEventListener('blur', clearKeys);
  addEventListener('paste', e => {
    const file = e.clipboardData?.files?.[0]; if (file) { take([file]); return; }
    const text = e.clipboardData?.getData('text') ?? '';
    if (text.length > MiB) { e.preventDefault(); notice('Paste up to one million characters.'); return; }
    game.Program.Clipboard(text);
    const m = [false, !mac, false, mac];
    game.Program.Key('KeyV', true, ...m);
    requestAnimationFrame(() => requestAnimationFrame(() => game.Program.Key('KeyV', false, false, false, false, false)));
    e.preventDefault();
  });

  // ---------- mouse, fingers and pens ----------
  const place = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const button = e => [0, 2, 1, 3, 4][e.button] ?? 0;
  canvas.addEventListener('pointerdown', e => {
    sound.unlock();
    // A finger that is gone again before the page hears of it can't be held on to, and still counts as a tap.
    pointersDown.set(e.pointerId, e);
    try { canvas.setPointerCapture(e.pointerId); } catch { }
    byFinger = e.pointerType !== 'mouse';
    // While a finger types it may tap the same field again, and the keyboard stays.
    if (document.activeElement !== canvas && !(byFinger && typing)) canvas.focus({ preventScroll: true });
    if (byFinger) tapped = e.clientY; else tapped = 0;
    if (e.pointerType === 'mouse') { game.Program.MouseMove(...place(e)); game.Program.MouseButton(button(e), true); }
    else game.Program.Touch(e.pointerId, e.pointerType === 'pen', 0, ...place(e), e.pressure, e.timeStamp);
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') {
      game.Program.MouseMove(...place(e));
      // A second button pressed while one is down comes as a move.
      if (e.button >= 0) game.Program.MouseButton(button(e), (e.buttons & [1, 4, 2, 8, 16][e.button]) !== 0);
    }
    else game.Program.Touch(e.pointerId, e.pointerType === 'pen', 1, ...place(e), e.pressure, e.timeStamp);
  });
  const end = phase => e => {
    if (!pointersDown.delete(e.pointerId)) return;
    if (e.pointerType === 'mouse') {
      if (phase === 3) for (let i = 0; i < 5; i++) game.Program.MouseButton(i, false);
      else game.Program.MouseButton(button(e), false);
    }
    else {
      game.Program.Touch(e.pointerId, e.pointerType === 'pen', phase, ...place(e), 0, e.timeStamp);
      // Safari opens the keyboard only while it handles the finger itself, and the game needs a few frames to know what was tapped.
      if (phase === 2 && mac && e.isPrimary) for (let i = 0; i < 4 && !typing; i++) frame(performance.now());
      if (typing && phase === 2) openKeys();
    }
  };
  canvas.addEventListener('pointerup', end(2)); canvas.addEventListener('pointercancel', end(3));
  canvas.addEventListener('lostpointercapture', end(3));
  canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !e.buttons) game.Program.MouseMove(-3e38, -3e38); });
  canvas.addEventListener('wheel', e => {
    if (self !== parent && !document.hasFocus()) return;
    const unit = e.deltaMode === 1 ? 1 / 3 : e.deltaMode === 2 ? 5 : 1 / 100;
    game.Program.Wheel(-e.deltaX * unit, -e.deltaY * unit); e.preventDefault();
  }, { passive: false });
  for (const type of ['contextmenu', 'gesturestart', 'gesturechange', 'selectstart']) document.addEventListener(type, e => e.preventDefault());
  // Without this Safari goes back a page when a finger starts at the edge.
  canvas.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  // Safari still scrolls and zooms the page unless the touch itself is refused.
  document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

  // ---------- files from outside ----------
  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', e => { e.preventDefault(); notice('Sandbox and board files are available in the desktop game.'); });

  // ---------- coming and going ----------
  addEventListener('blur', () => { if (document.activeElement?.tagName === 'IFRAME') return; letGo(); game.Program.Focus(false); });
  addEventListener('focus', () => { if (running && !away()) game.Program.Focus(true); });
  document.addEventListener('visibilitychange', syncVisibility);
  addEventListener('pagehide', e => {
    if (!e.persisted) shutdown();
    else { letGo(); game.Program.Save(); sound.pause(true); }
  });
  addEventListener('pageshow', syncVisibility);
  new ResizeObserver(measure).observe(canvas);
}
const away = () => document.hidden || offscreen || $('turn').offsetHeight > 0;
function syncVisibility() {
  if (!running) return;
  const hidden = away();
  sound.pause(hidden);
  game.Program.Focus(!hidden && document.hasFocus());
  if (hidden) {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    letGo();
    game.Program.Save();
  } else if (!raf) {
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }
}
addEventListener('resize', syncVisibility);
let releaseLock;
async function shutdown() {
  if (stopped) return;
  stopped = true;
  if (raf) cancelAnimationFrame(raf);
  clearInterval(autosave);
  sound.close();
  gpu?.close();
  if (running) { running = false; letGo(); game.Program.Save(); }
  await saves.flush();
  releaseLock?.();
}
// Same-origin parent waits for IndexedDB commits before removing the iframe.
self.tapeoutClose = shutdown;

let busy = false, imported = 0;
async function take(files, picked = false) {
  if (busy) { notice('Wait for the current import to finish.'); return; }
  busy = true;
  try {
    checkSelection(files);
    for (const f of files) {
      if (imported + f.size > 64 * MiB) throw Error('This session has reached its import limit. Save and reload to import more.');
      const bytes = new Uint8Array(await f.arrayBuffer());
      if (!running || stopped) return;
      imported += bytes.length;
      if (picked) game.Program.Picked(f.name, bytes);
      else { const path = '/drop/' + f.name; game.Program.PutFile(path, bytes); game.Program.Drop(path); }
    }
  } catch (error) { notice(error instanceof Error ? error.message : 'Could not read this file.'); }
  finally { busy = false; }
}

// ---------- the clock ----------
let last = 0;
const times = [];
function tick(now) {
  raf = 0;
  if (!running || away()) return;
  frame(now);
  if (running) raf = requestAnimationFrame(tick);
}
function frame(now) {
  if (!running || away() || !gpu) return;
  // A frame that a finger asked for may be a little ahead of the clock.
  const seconds = Math.min(250, Math.max(0, now - last)) / 1000; last = Math.max(last, now);
  measure();
  const start = performance.now();
  try { game.Program.Frame(seconds, 14, now); }
  catch (e) { running = false; failed('Tapeout stopped. Retry to open your last saved board.', e); try { game.Program.Save(); } catch { /* it is already down */ } return; }
  times.push(performance.now() - start); if (times.length > 240) times.shift();
}
async function lost() {
  if (stopped) return;
  const canRecover = !gpu?.name.startsWith('WebGL');
  gpu = null;
  sound.pause(true);
  try { game.Program.Save(); } catch { /* go on */ }
  if (canRecover) try { gpu = await openGraphics(canvas, query.get('gpu'), lost); } catch { /* below */ }
  if (!gpu) { failed('Graphics connection lost. Retry to reopen your last saved board.'); return; }
  game.Program.GraphicsLost();
  syncVisibility();
}

async function start() {
  gpu = await openGraphics(canvas, query.get('gpu'), lost);
  if (!gpu) { failed('Use a browser with WebGPU or WebGL 2 and hardware acceleration.'); return; }
  note('graphics ' + gpu.name);
  // The engine is most of the bytes, so it is counted by bytes. The rest is many small files.
  const part = [0, 0, 0], show = () => {
    const all = part[0] * .2 + part[1] * .25 + part[2] * .55;
    if (all > .995) step('Starting the engine', .9); else step(`Unrolling the tape, ${Math.round(all * 100)}%`, all * .9);
  };
  let asked = 0, arrived = 0;
  const partList = await fetch('parts.json');
  if (!partList.ok) throw Error('Missing engine list.');
  const parts = await partList.json();
  // The engine comes in parts. All are read at once: a part that waits unread keeps its connection, and a browser has only six.
  const stream = /Chrome|Firefox/.test(navigator.userAgent);
  const joined = (address, count) => {
    if (!Number.isInteger(count) || count < 1 || count > 8) throw Error('Invalid engine part count.');
    const got = Array(count).fill(0), of = Array(count).fill(0);
    const all = got.map((_, i) => (async () => {
      const r = await fetch(`${address}.${i}.wasm`); if (!r.ok) throw new Error(`Part ${i} of the engine: ${r.status}`);
      of[i] = +r.headers.get('X-Size') || 16e6;
      const pieces = []; for (const reader = r.body.getReader(); ;) { const { done, value } = await reader.read(); if (done) break; got[i] += value.length; if (got[i] > 16e6) { await reader.cancel(); throw Error('Engine part too large.'); } pieces.push(value); part[2] = Math.min(1, got.reduce((x, y) => x + y) / (of.reduce((x, y) => x + (y || 16e6), 0))); show(); }
      note(`engine part ${i}, ${got[i]} bytes`);
      return new Blob(pieces);
    })());
    all.forEach(p => p.catch(() => { })); // the first failure is reported below
    const headers = { 'Content-Type': 'application/wasm' };
    // Safari gets the engine whole. Others compile it while it comes in.
    if (!stream) return Promise.all(all).then(b => { part[2] = 1; show(); note('engine is here'); return new Response(new Blob(b), { headers }); });
    let i = 0;
    return Promise.resolve(new Response(new ReadableStream({
      async pull(to) { if (i === count) { part[2] = 1; show(); to.close(); return; } to.enqueue(new Uint8Array(await (await all[i++]).arrayBuffer())); }
    }), { headers }));
  };
  const [host, files, kept] = await Promise.all([
    dotnet.withResourceLoader((type, name, address) => parts[name] ? joined(address, parts[name]) : null).withModuleConfig({ onDownloadResourceProgress: (n, of) => { arrived = n; asked = of; part[0] = asked ? arrived / asked : 0; show(); } }).create(),
    gameFiles(p => { part[1] = p; show(); }).then(f => { note('files unpacked'); return f; }), saves.all().catch(e => { failed('Could not open your saved boards. Allow site storage and retry. Existing files have been left untouched.', e); return null; })]);
  if (!kept || stopped) return;
  note('engine and files ready');
  runtime = host;
  host.setModuleImports('tapeout', page);
  const all = await host.getAssemblyExports('VLS.Web');
  game = { Program: all.VLS.Web.Program, WebPanel: all.VLS.Web.WebPanel };
  await host.runMain('VLS.Web', []);
  note('engine runs');
  step('Opening your projects', .95);
  for (const [path, data] of files) game.Program.PutFile(path, data);
  for (const [path, data] of kept) game.Program.PutFile(path, data);
  measure();
  game.Program.Start(mac, gpu.name, width, height, scale);
  if (!matchMedia('(any-pointer: fine)').matches && matchMedia('(pointer: coarse)').matches) game.Program.ExpectTouch();
  listen();
  navigator.storage?.persist?.().catch(() => {});
  if (!away()) canvas.focus({ preventScroll: true });
  running = true;
  syncVisibility();
  autosave = setInterval(() => { if (running && !away()) game.Program.Save(); }, 2000);
  step('', 1); dispatchEvent(new Event('tapeout-ready')); note(`playing, heap ${heap().length >> 20} MB`);
  performance.mark('tapeout-ready');
  if (['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)) self.tapeoutTest = { status: () => ({ ...JSON.parse(game.Program.Status()), gpu: gpu?.name, frameMs: [...times].sort((a, b) => a - b)[times.length >> 1], worstMs: Math.max(...times), heapMb: heap().length >> 20 }), spots: () => JSON.parse(game.Program.Spots() || '{}'), at: (x, y) => [...game.Program.OnScreen(x, y)], game };
}
async function launch() {
  try { await start(); }
  catch (e) { failed('Could not load the game. Check your connection and retry in a current desktop browser.', e); }
}
// Keep two tabs from overwriting the same browser profile.
if (navigator.locks) navigator.locks.request('tapeout-session', { ifAvailable: true }, async lock => {
  if (!lock) { failed('Tapeout is open in another tab. Close that game, then retry.'); return; }
  await launch();
  if (!stopped && running) await new Promise(resolve => { releaseLock = resolve; addEventListener('pagehide', resolve, { once: true }); });
}).catch(() => failed('Unable to open this browser profile. Check your storage settings.'));
else launch();
