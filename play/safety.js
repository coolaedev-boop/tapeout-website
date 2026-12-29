// Limits before copying files into the WASM heap. All names passed to the
// picker are leaf names, and only /save can be restored from IndexedDB.
export const MiB = 1024 * 1024;
export function checkSelection(files) {
  if (!files.length || files.length > 8) throw Error('Choose up to eight files at a time.');
  let total = 0;
  for (const { name, size } of files) {
    if (!name || name.length > 255 || name === '.' || name === '..' || /[\\/:\x00-\x1f]/.test(name))
      throw Error('Choose a file with a simple name.');
    if (!Number.isSafeInteger(size) || size < 0 || (total += size) > 32 * MiB)
      throw Error('Choose up to 32 MiB of files at a time. Open larger boards in the desktop game.');
    if (/\.(assembly|tapecart|chip)$/i.test(name))
      throw Error('Open this project in the desktop game.');
  }
}

export function safeSave(path, data) {
  return typeof path === 'string' && path.length <= 2048 && path.startsWith('/save/')
    && !/[\\:\x00-\x1f]/.test(path)
    && path.slice(6).split('/').every(part => part && part !== '.' && part !== '..')
    && data instanceof Uint8Array && data.byteLength <= 64 * MiB;
}

// Verify the manifest before decompressing. A short or oversized stream
// fails closed rather than mounting a partial tree.
export async function unpack(list, blob) {
  if (!Array.isArray(list) || list.length > 4096) throw Error('Invalid file list.');
  let total = 0;
  const seen = new Set();
  for (const [path, len] of list) {
    if (typeof path !== 'string' || !/^\/(assets\/|Examples\/|manual\/|NOTICE\.txt$)/.test(path)
        || /[\\:\x00-\x1f]/.test(path) || path.slice(1).split('/').some(p => !p || p === '..' || p === '.')
        || seen.has(path) || !Number.isSafeInteger(len) || len < 0 || (total += len) > 64 * MiB) throw Error('Invalid asset entry.');
    seen.add(path);
  }
  const data = new Uint8Array(total), reader = blob.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  let at = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.length > total) { await reader.cancel(); throw Error('Asset data exceeds manifest.'); }
    data.set(value, at); at += value.length;
  }
  if (at !== total) throw Error('Incomplete asset data.');
  at = 0;
  return list.map(([path, size]) => [path, data.subarray(at, at += size)]);
}
