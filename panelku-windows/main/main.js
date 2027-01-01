import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, safeStorage, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { AIError, PROVIDERS, ask, listModels } from './ai.js';

const ROOT = path.join(app.getAppPath(), 'app');
const ORIGIN = 'app://panelku';
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
if (process.env.PANELKU_DATA) app.setPath('userData', process.env.PANELKU_DATA); // dipakai saat pengujian

// ---------- setelan: kunci API dienkripsi dengan akun Windows ----------
const file = () => path.join(app.getPath('userData'), 'ai.json');
let conf = { provider: 'gemini', models: {}, keys: {} };
function loadConf() { try { conf = { ...conf, ...JSON.parse(fs.readFileSync(file(), 'utf8')) }; } catch { /* pertama kali dibuka */ } }
function saveConf() { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(file(), JSON.stringify(conf)); }
function keyOf(p) { try { return conf.keys[p] ? safeStorage.decryptString(Buffer.from(conf.keys[p], 'base64')) : ''; } catch { return ''; } }
const modelOf = (p) => conf.models[p] || PROVIDERS[p].model;
const publicConf = () => ({
  provider: conf.provider,
  providers: Object.fromEntries(Object.entries(PROVIDERS).map(([id, p]) => [id, { name: p.name, coords: p.coords, models: p.models, model: modelOf(id), hasKey: !!keyOf(id) }])),
});

// ---------- jembatan ke halaman ----------
const jobs = new Map();
function handle(name, fn) {
  ipcMain.handle(name, async (e, ...a) => {
    if (!e.senderFrame?.url.startsWith(ORIGIN + '/')) throw new Error('Pengirim tidak dikenal');
    try { return { ok: await fn(e, ...a) }; } catch (err) {
      if (!(err instanceof AIError)) console.error(name, err);
      return { error: { code: err.code || 'upstream_error', message: err.message } };
    }
  });
}
handle('conf', () => publicConf());
handle('setConf', async (_e, { provider, model, key }) => {
  if (!Object.hasOwn(PROVIDERS, provider)) throw new Error('Layanan tidak dikenal');
  const use = (typeof key === 'string' && key.trim()) || keyOf(provider);
  if (!use) throw new AIError('no_key', 'Tempel dulu kunci API-nya.');
  const models = await listModels(provider, use); // melempar galat bila kunci salah
  if (key?.trim()) {
    if (!safeStorage.isEncryptionAvailable()) throw new AIError('no_store', 'Windows tidak bisa menyimpan kunci dengan aman di akun ini.');
    conf.keys[provider] = safeStorage.encryptString(use).toString('base64');
  }
  conf.provider = provider;
  conf.models[provider] = String(model || '').trim() || PROVIDERS[provider].model;
  saveConf();
  return { ...publicConf(), available: models };
});
handle('dropKey', (_e, provider) => { delete conf.keys[provider]; saveConf(); return publicConf(); });
handle('ask', async (_e, { id, prompt, images }) => {
  const key = keyOf(conf.provider);
  if (!key) throw new AIError('no_key', 'Masukkan kunci API dulu di Pengaturan.');
  const ctl = new AbortController();
  jobs.set(id, ctl);
  try { return await ask({ provider: conf.provider, key, model: modelOf(conf.provider), prompt: String(prompt), images: images || [], signal: ctl.signal }); } finally { jobs.delete(id); }
});
handle('abort', (_e, id) => { jobs.get(id)?.abort(); });
handle('keyPage', (_e, provider) => { if (Object.hasOwn(PROVIDERS, provider)) shell.openExternal(PROVIDERS[provider].keyUrl); });
handle('save', async (e, { filename, data }) => {
  const name = path.basename(String(filename)), ext = path.extname(name).slice(1);
  const r = await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender), { defaultPath: path.join(app.getPath('downloads'), name), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
  if (r.canceled || !r.filePath) throw new AIError('declined', 'Dibatalkan.');
  await fs.promises.writeFile(r.filePath, Buffer.from(data));
  return r.filePath;
});

// ---------- jendela ----------
function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 420, minHeight: 520, show: false, backgroundColor: '#0e0e11', title: 'Panelku',
    icon: path.join(app.getAppPath(), 'build', 'icon.png'),
    webPreferences: { preload: path.join(app.getAppPath(), 'dist', 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN + '/')) e.preventDefault(); });
  win.loadURL(ORIGIN + '/index.html');
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
  app.whenReady().then(() => {
    loadConf();
    Menu.setApplicationMenu(null);
    protocol.handle('app', (req) => {
      const f = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url).pathname)));
      if (!f.startsWith(ROOT + path.sep)) return new Response('', { status: 403 });
      return net.fetch(pathToFileURL(f).toString());
    });
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}
