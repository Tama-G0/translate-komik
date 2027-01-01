const { contextBridge, ipcRenderer } = require('electron');
const call = (name) => (...a) => ipcRenderer.invoke(name, ...a);
contextBridge.exposeInMainWorld('panelkuNative', Object.fromEntries(['conf', 'setConf', 'dropKey', 'ask', 'abort', 'keyPage', 'save'].map((n) => [n, call(n)])));
