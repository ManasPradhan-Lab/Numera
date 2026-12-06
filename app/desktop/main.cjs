// Numera desktop shell (EDN-03/04). Starts the Numera server with its own database on this computer and shows it in a window.
// Another computer in the office can instead open an office server (EDN-04): its address is kept in client.json.
const { app, BrowserWindow, ipcMain, shell, dialog, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

if (!app.requestSingleInstanceLock()) { app.quit(); }
let win = null; let server = null;
const dataDir = () => process.env.NUMERA_DATA || app.getPath('userData');
const clientFile = () => path.join(app.getPath('userData'), 'client.json');
const readClient = () => { try { return JSON.parse(fs.readFileSync(clientFile(), 'utf8')); } catch { return {}; } };

async function startLocal() {
  const root = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..');
  process.env.NUMERA_ROOT = root;   // read when the bundled server loads
  const { startDesktop } = await import(pathToFileURL(path.join(__dirname, 'app', 'server.mjs')).href);
  server = await startDesktop({ dataDir: dataDir(), root, version: app.getVersion() });
  return server.url;
}

async function open() {
  win = new BrowserWindow({ width: 1400, height: 900, minWidth: 1024, minHeight: 680, title: 'Numera', show: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//.test(url) && !url.startsWith('http://127.0.0.1')) shell.openExternal(url); return { action: 'deny' }; });
  await win.loadFile(path.join(__dirname, 'starting.html'));
  try {
    const c = readClient();
    const url = c.server_url ? c.server_url : await startLocal();
    await win.loadURL(url);
  } catch (e) {
    const msg = String(e && e.stack || e);
    win.webContents.executeJavaScript(`document.getElementById('m').textContent='Numera could not start.';document.getElementById('e').textContent=${JSON.stringify(msg)}`);
    const c = readClient();
    if (c.server_url) {
      const r = await dialog.showMessageBox(win, { type: 'warning', message: `The office server ${c.server_url} could not be reached.`, buttons: ['Try again', 'Use this computer instead', 'Quit'] });
      if (r.response === 0) { app.relaunch(); app.exit(0); } else if (r.response === 1) { fs.rmSync(clientFile(), { force: true }); app.relaunch(); app.exit(0); } else app.quit();
    }
  }
}

ipcMain.handle('numera:use-server', async (_e, url) => {
  if (!/^https?:\/\/[^\s/]+(:\d+)?\/?$/.test(url)) return { ok: false, error: 'Give the address shown on the office server, like http://192.168.1.10:4320' };
  fs.mkdirSync(path.dirname(clientFile()), { recursive: true }); fs.writeFileSync(clientFile(), JSON.stringify({ server_url: url.replace(/\/$/, '') }));
  setTimeout(() => { app.relaunch(); app.exit(0); }, 300); return { ok: true };
});
ipcMain.handle('numera:use-local', async () => { fs.rmSync(clientFile(), { force: true }); setTimeout(() => { app.relaunch(); app.exit(0); }, 300); return { ok: true }; });
ipcMain.handle('numera:open-data', async () => shell.openPath(dataDir()));

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [{ label: 'Open Data Folder', click: () => shell.openPath(dataDir()) }, { type: 'separator' }, { role: 'quit' }] },
    { role: 'editMenu' }, { label: 'View', submenu: [{ role: 'reload' }, { role: 'togglefullscreen' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }] },
  ]));
  open();
});
let quitting = false;
app.on('before-quit', async (e) => { if (server && !quitting) { e.preventDefault(); quitting = true; await server.stop(); app.quit(); } });
app.on('window-all-closed', () => app.quit());
