const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("eklavya", {
  hasKey: () => ipcRenderer.invoke("key:has"),
  setKey: (key) => ipcRenderer.invoke("key:set", key),
});
