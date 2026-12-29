// The player's files, in the browser's own database.
import { safeSave, MiB } from './safety.js';
let base;
const pending = new Set();
function track(work) {
  pending.add(work);
  const done = () => pending.delete(work);
  work.then(done, done);
  return work;
}
export const flush = () => Promise.all([...pending]);
const open = () => base ??= new Promise((yes, no) => {
  const r = indexedDB.open('tapeout', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('files');
  r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error);
});
const act = async (mode, work) => {
  const db = await open();
  return new Promise((yes, no) => { const t = db.transaction('files', mode), r = work(t.objectStore('files')); t.oncomplete = () => yes(r?.result); t.onerror = t.onabort = () => no(t.error); });
};
export async function all() {
  const db = await open();
  return new Promise((yes, no) => {
    let total = 0;
    const files = [], r = db.transaction('files').objectStore('files').openCursor();
    r.onsuccess = () => { const c = r.result; if (!c) return yes(files);
      if (files.length >= 4096 || !safeSave(c.key, c.value) || (total += c.value.length) > 128 * MiB)
        return no(Error('One or more saved files exceed the browser limits.'));
      files.push([c.key, c.value]); c.continue(); };
    r.onerror = () => no(r.error);
  });
}
export const keep = (path, data) => safeSave(path, data) ? track(act('readwrite', s => s.put(data, path))) : Promise.reject(Error('Invalid save.'));
export const forget = path => track(act('readwrite', s => s.delete(path)));
