// Penyimpanan otomatis di browser (IndexedDB). Aplikasi tetap jalan bila tidak tersedia.
let db = null;
export async function openStore() {
  try {
    db = await new Promise((ok, no) => {
      const r = indexedDB.open('panelku', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => ok(r.result);
      r.onerror = r.onblocked = () => no(r.error);
    });
  } catch { db = null; }
  return !!db;
}
const run = (mode, fn) => !db ? Promise.resolve(undefined) : new Promise((ok, no) => {
  const t = db.transaction('kv', mode), r = fn(t.objectStore('kv'));
  t.oncomplete = () => ok(r?.result);
  t.onerror = t.onabort = () => no(t.error);
});
export const get = (k) => run('readonly', (s) => s.get(k));
export const put = (k, v) => run('readwrite', (s) => s.put(v, k));
export const del = (k) => run('readwrite', (s) => s.delete(k));
export const clear = () => run('readwrite', (s) => s.clear());
