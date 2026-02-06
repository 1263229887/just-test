import { app, shell, BrowserWindow, ipcMain, globalShortcut } from 'electron'
import { join } from 'path'
import { execFile, execSync } from 'child_process'
import { existsSync, readdirSync, statSync, readFileSync, writeFileSync } from 'fs'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'

// ============== 应用路径缓存 ==============

let appPathCache = {}
let cacheFilePath = ''

/**
 * 初始化缓存（从文件加载）
 */
function initCache() {
  cacheFilePath = join(app.getPath('userData'), 'app-path-cache.json')
  try {
    if (existsSync(cacheFilePath)) {
      const data = readFileSync(cacheFilePath, 'utf8')
      appPathCache = JSON.parse(data)
    }
  } catch {
    appPathCache = {}
  }
}

/**
 * 保存缓存到文件
 */
function saveCache() {
  try {
    writeFileSync(cacheFilePath, JSON.stringify(appPathCache, null, 2), 'utf8')
  } catch {
    // 忽略写入错误
  }
}

/**
 * 获取缓存的应用路径
 */
function getCachedPath(appName) {
  const key = appName.toLowerCase()
  return appPathCache[key] || null
}

/**
 * 设置缓存
 */
function setCachePath(appName, pathInfo) {
  const key = appName.toLowerCase()
  appPathCache[key] = pathInfo
  saveCache()
}

/**
 * 清除指定应用的缓存
 */
function clearCachePath(appName) {
  const key = appName.toLowerCase()
  delete appPathCache[key]
  saveCache()
}

// ============== 方式一：纯JS注册表查找 ==============

// 常见应用别名映射
const APP_ALIASES = {
  vscode: 'Visual Studio Code',
  'vs code': 'Visual Studio Code',
  code: 'Visual Studio Code',
  idea: 'IntelliJ IDEA',
  pycharm: 'PyCharm',
  webstorm: 'WebStorm',
  'notepad++': 'Notepad++',
  wps: 'WPS Office',
  edge: 'Microsoft Edge',
  firefox: 'Mozilla Firefox',
  postman: 'Postman',
  git: 'Git',
  node: 'Node.js',
  python: 'Python',
  java: 'Java',
  steam: 'Steam',
  网易云: '网易云音乐',
  网易云音乐: '网易云音乐'
}

/**
 * 获取搜索关键词（支持别名）
 */
function getSearchKeywords(appName, userAliases = '') {
  const lower = appName.toLowerCase()
  const keywords = [appName]

  if (APP_ALIASES[lower]) {
    keywords.push(APP_ALIASES[lower])
  }

  if (userAliases) {
    const aliases = userAliases
      .split(/[,，]/)
      .map((a) => a.trim())
      .filter(Boolean)
    keywords.push(...aliases)
  }

  if (appName.includes(' ')) {
    keywords.push(appName.replace(/\s+/g, ''))
  }

  return [...new Set(keywords)]
}

/**
 * 获取 exe 文件名关键词
 */
function getExeKeywords(appName, userAliases = '') {
  const keywords = getSearchKeywords(appName, userAliases)
  return keywords
    .map((k) =>
      k
        .toLowerCase()
        .replace(/\.exe$/i, '')
        .replace(/[^a-z0-9]/g, '')
    )
    .filter(Boolean)
}

/**
 * 在目录中查找主执行文件
 */
function findMainExe(dir, exeKeywords = []) {
  if (!existsSync(dir)) return null

  try {
    const files = readdirSync(dir)
    const exeFiles = files.filter((f) => f.toLowerCase().endsWith('.exe'))

    const excludeKeywords = [
      'uninstall',
      'uninst',
      'update',
      'updater',
      'crash',
      'helper',
      'protect',
      'support',
      'tool',
      'check',
      'cleaner',
      'doctor',
      'launcher',
      'elevate',
      'scheme'
    ]

    const validExes = exeFiles.filter((exe) => {
      const lowerExe = exe.toLowerCase()
      return !excludeKeywords.some((kw) => lowerExe.includes(kw))
    })

    const dirName = join(dir)
      .split(/[\\/]/)
      .pop()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')

    // 优先找用户提供的别名匹配的 exe
    if (exeKeywords.length > 0) {
      for (const exe of validExes) {
        const exeBaseName = exe
          .toLowerCase()
          .replace('.exe', '')
          .replace(/[^a-z0-9]/g, '')
        if (
          exeKeywords.some(
            (kw) => exeBaseName === kw || exeBaseName.includes(kw) || kw.includes(exeBaseName)
          )
        ) {
          return join(dir, exe)
        }
      }
    }

    // 找与目录名匹配的 exe
    for (const exe of validExes) {
      const exeBaseName = exe
        .toLowerCase()
        .replace('.exe', '')
        .replace(/[^a-z0-9]/g, '')
      if (
        exeBaseName === dirName ||
        dirName.includes(exeBaseName) ||
        exeBaseName.includes(dirName)
      ) {
        return join(dir, exe)
      }
    }

    // 找最短名称的 exe
    if (validExes.length > 0) {
      const shortest = validExes.sort((a, b) => a.length - b.length)[0]
      return join(dir, shortest)
    }

    // 退而求其次用 launcher
    const launcherExe = exeFiles.find((exe) => exe.toLowerCase().includes('launcher'))
    if (launcherExe) {
      return join(dir, launcherExe)
    }

    // 递归查找子目录
    for (const file of files) {
      const subPath = join(dir, file)
      if (statSync(subPath).isDirectory()) {
        const result = findMainExe(subPath, exeKeywords)
        if (result) return result
      }
    }
  } catch (error) {
    // 读取目录失败
  }
  return null
}

/**
 * 在指定注册表路径中搜索应用
 */
function searchInRegistry(basePath, appName, exeKeywords = []) {
  try {
    const searchResult = execSync(`chcp 65001 >nul && reg query "${basePath}" /s /f "${appName}"`, {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: 'cmd.exe',
      maxBuffer: 50 * 1024 * 1024
    })

    const keyMatches = searchResult.match(/^HKEY[^\r\n]+/gm)
    if (!keyMatches) return null

    for (const keyPath of keyMatches) {
      try {
        const fullInfo = execSync(`chcp 65001 >nul && reg query "${keyPath}"`, {
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'pipe'],
          shell: 'cmd.exe'
        })

        // 查找 DisplayIcon
        const iconMatch = fullInfo.match(/DisplayIcon\s+REG_SZ\s+(.+)/i)
        if (iconMatch) {
          let iconPath = iconMatch[1].trim()
          iconPath = iconPath.replace(/,\d+$/, '').replace(/^"|"$/g, '')
          if (iconPath.toLowerCase().endsWith('.exe') && existsSync(iconPath)) {
            return iconPath
          }
        }

        // 从 UninstallString 推断安装路径
        const uninstallMatch = fullInfo.match(/UninstallString\s+REG_SZ\s+(.+)/i)
        if (uninstallMatch) {
          let uninstallPath = uninstallMatch[1].trim().replace(/^"|"$/g, '')
          uninstallPath = uninstallPath.split(/\s+/)[0].replace(/^"|"$/g, '')
          if (existsSync(uninstallPath)) {
            const installDir = join(uninstallPath, '..')
            const exePath = findMainExe(installDir, exeKeywords)
            if (exePath) return exePath
          }
        }

        // 查找 InstallLocation
        const installMatch = fullInfo.match(/InstallLocation\s+REG_SZ\s+(.+)/i)
        if (installMatch) {
          const installPath = installMatch[1].trim()
          if (installPath && existsSync(installPath)) {
            const exePath = findMainExe(installPath, exeKeywords)
            if (exePath) return exePath
          }
        }
      } catch (e) {
        // 查询单个键失败，继续下一个
      }
    }
  } catch (error) {
    // 搜索无结果或出错
  }
  return null
}

/**
 * 通过应用名称在注册表中搜索安装路径
 */
function findAppPath(appName, userAliases = '') {
  const keywords = getSearchKeywords(appName, userAliases)
  const exeKeywords = getExeKeywords(appName, userAliases)

  const uninstallPaths = [
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall'
  ]

  for (const keyword of keywords) {
    for (const basePath of uninstallPaths) {
      const result = searchInRegistry(basePath, keyword, exeKeywords)
      if (result) return result
    }
  }

  return null
}

/**
 * 方式一：纯JS查找并启动
 */
function jsSearchAndLaunch(appName, aliases = '') {
  const startTime = Date.now()

  const appPath = findAppPath(appName, aliases)
  const searchTime = Date.now() - startTime

  if (!appPath) {
    return { success: false, error: '未找到应用', method: 'JS', searchTime }
  }

  try {
    execSync(`powershell -Command "Start-Process -FilePath '${appPath.replace(/'/g, "''")}'"`)
    return { success: true, path: appPath, appName, method: 'JS', searchTime }
  } catch (error) {
    return { success: false, error: error.message, method: 'JS', searchTime }
  }
}

/**
 * 方式一：仅查找不启动
 */
function jsFindOnly(appName, aliases = '') {
  const startTime = Date.now()
  const appPath = findAppPath(appName, aliases)
  const searchTime = Date.now() - startTime

  if (!appPath) {
    return { success: false, error: '未找到应用', method: 'JS', searchTime }
  }

  return { success: true, path: appPath, appName, method: 'JS', searchTime }
}

// ============== 方式二：C# exe 查找 ==============

/**
 * 尝试直接启动缓存的路径
 */
async function tryLaunchFromCache(cached) {
  if (!cached || !cached.shortcutPath) return false

  try {
    if (cached.isUWP) {
      // UWP 应用通过 explorer.exe 启动
      execSync(`explorer.exe "shell:AppsFolder\\${cached.shortcutPath}"`, { windowsHide: true })
      return true
    } else {
      // 传统应用：检查路径是否存在，然后启动
      if (!existsSync(cached.shortcutPath)) return false
      const result = await shell.openPath(cached.shortcutPath)
      return result === '' // 空字符串表示成功
    }
  } catch {
    return false
  }
}

/**
 * 方式二：C# 搜索并启动 Windows 应用程序（带缓存优化）
 */
async function csharpSearchAndLaunch(appName) {
  const startTime = Date.now()

  // 1. 检查缓存
  const cached = getCachedPath(appName)
  if (cached) {
    const launchSuccess = await tryLaunchFromCache(cached)
    if (launchSuccess) {
      const searchTime = Date.now() - startTime
      return {
        success: true,
        appName: cached.appName,
        path: cached.path,
        method: 'C#',
        searchTime,
        fromCache: true
      }
    }
    // 缓存启动失败，清除缓存
    clearCachePath(appName)
  }

  // 2. 调用 C# 查找并启动
  return new Promise((resolve) => {
    const exePath = is.dev
      ? join(__dirname, '../../resources/AppLauncher.exe')
      : join(process.resourcesPath, 'AppLauncher.exe')

    execFile(exePath, [appName], { encoding: 'utf8', windowsHide: true }, (error, stdout) => {
      const searchTime = Date.now() - startTime

      if (error) {
        try {
          const result = JSON.parse(stdout.trim())
          resolve({ ...result, method: 'C#', searchTime })
        } catch {
          resolve({ success: false, error: error.message, method: 'C#', searchTime })
        }
        return
      }

      try {
        const result = JSON.parse(stdout.trim())
        // 3. 成功则缓存路径信息
        if (result.success) {
          setCachePath(appName, {
            appName: result.appName,
            path: result.path,
            shortcutPath: result.shortcutPath || result.path,
            isUWP: result.isUWP || false
          })
        }
        resolve({ ...result, method: 'C#', searchTime })
      } catch {
        resolve({ success: false, error: 'Failed to parse response', method: 'C#', searchTime })
      }
    })
  })
}

/**
 * 方式二：C# 仅查找不启动
 */
function csharpFindOnly(appName) {
  return new Promise((resolve) => {
    const startTime = Date.now()
    const exePath = is.dev
      ? join(__dirname, '../../resources/AppLauncher.exe')
      : join(process.resourcesPath, 'AppLauncher.exe')

    // 使用 --find-only 参数仅查找
    execFile(
      exePath,
      ['--find-only', appName],
      { encoding: 'utf8', windowsHide: true },
      (error, stdout) => {
        const searchTime = Date.now() - startTime

        if (error) {
          try {
            const result = JSON.parse(stdout.trim())
            resolve({ ...result, method: 'C#', searchTime })
          } catch {
            resolve({ success: false, error: error.message, method: 'C#', searchTime })
          }
          return
        }

        try {
          const result = JSON.parse(stdout.trim())
          resolve({ ...result, method: 'C#', searchTime })
        } catch {
          resolve({ success: false, error: 'Failed to parse response', method: 'C#', searchTime })
        }
      }
    )
  })
}

function createWindow() {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1100,
    height: 700,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  // 初始化应用路径缓存
  initCache()

  // 注册快捷键 Ctrl+Shift+C 打开缓存目录
  globalShortcut.register('CommandOrControl+Shift+C', () => {
    const cacheDir = app.getPath('userData')
    shell.openPath(cacheDir)
  })

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // 方式一：JS 查找并启动
  ipcMain.handle('js-search-and-launch', (_event, appName, aliases) => {
    return jsSearchAndLaunch(appName, aliases)
  })

  // 方式一：JS 仅查找
  ipcMain.handle('js-find-only', (_event, appName, aliases) => {
    return jsFindOnly(appName, aliases)
  })

  // 方式二：C# 查找并启动
  ipcMain.handle('csharp-search-and-launch', async (_event, appName) => {
    return await csharpSearchAndLaunch(appName)
  })

  // 方式二：C# 仅查找
  ipcMain.handle('csharp-find-only', async (_event, appName) => {
    return await csharpFindOnly(appName)
  })

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  // 注销所有快捷键
  globalShortcut.unregisterAll()
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
