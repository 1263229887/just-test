import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  // 方式一：JS 查找并启动
  jsSearchAndLaunch: (appName, aliases) =>
    ipcRenderer.invoke('js-search-and-launch', appName, aliases),
  // 方式一：JS 仅查找
  jsFindOnly: (appName, aliases) => ipcRenderer.invoke('js-find-only', appName, aliases),
  // 方式二：C# 查找并启动
  csharpSearchAndLaunch: (appName) => ipcRenderer.invoke('csharp-search-and-launch', appName),
  // 方式二：C# 仅查找
  csharpFindOnly: (appName) => ipcRenderer.invoke('csharp-find-only', appName)
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  window.electron = electronAPI
  window.api = api
}
