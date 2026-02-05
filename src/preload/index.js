import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  /**
   * 搜索并启动 Windows 应用程序
   * @param {string} appName - 应用名称（支持中文，如 "钉钉"）
   * @returns {Promise<{success: boolean, appName?: string, score?: number, error?: string}>}
   */
  searchAndLaunchApp: (appName) => ipcRenderer.invoke('search-and-launch-app', appName)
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
