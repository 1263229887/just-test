// app-launcher.js
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

// 常见应用别名映射（用户可能输入的名称 -> 注册表中的名称）
const APP_ALIASES = {
  'vscode': 'Visual Studio Code',
  'vs code': 'Visual Studio Code',
  'code': 'Visual Studio Code',
  'idea': 'IntelliJ IDEA',
  'pycharm': 'PyCharm',
  'webstorm': 'WebStorm',
  'notepad++': 'Notepad++',
  'wps': 'WPS Office',
  'edge': 'Microsoft Edge',
  'firefox': 'Mozilla Firefox',
  'postman': 'Postman',
  'git': 'Git',
  'node': 'Node.js',
  'python': 'Python',
  'java': 'Java',
  'steam': 'Steam',
  '网易云': '网易云音乐',
  '网易云音乐': '网易云音乐',
};

/**
 * 获取搜索关键词（支持别名）
 * @param {string} appName - 应用名称
 * @param {string} userAliases - 用户提供的别名（逗号分隔）
 */
function getSearchKeywords(appName, userAliases = '') {
  const lower = appName.toLowerCase();
  const keywords = [appName];
  
  // 添加内置别名
  if (APP_ALIASES[lower]) {
    keywords.push(APP_ALIASES[lower]);
  }
  
  // 添加用户提供的别名
  if (userAliases) {
    const aliases = userAliases.split(/[,，]/).map(a => a.trim()).filter(Boolean);
    keywords.push(...aliases);
  }
  
  // 如果包含空格，也尝试不带空格的版本
  if (appName.includes(' ')) {
    keywords.push(appName.replace(/\s+/g, ''));
  }
  
  return [...new Set(keywords)]; // 去重
}

/**
 * 获取 exe 文件名关键词（用于匹配目录中的 exe）
 * @param {string} appName - 应用名称
 * @param {string} userAliases - 用户提供的别名
 */
function getExeKeywords(appName, userAliases = '') {
  const keywords = getSearchKeywords(appName, userAliases);
  // 去除 .exe 后缀并标准化
  return keywords.map(k => k.toLowerCase().replace(/\.exe$/i, '').replace(/[^a-z0-9]/g, '')).filter(Boolean);
}

/**
 * 通用应用查找器 - 通过应用名称在注册表中搜索安装路径
 * @param {string} appName - 应用名称关键字
 * @param {string} userAliases - 用户提供的别名（逗号分隔）
 * @returns {string|null} - 可执行文件路径
 */
function findAppPath(appName, userAliases = '') {
  // 获取所有可能的搜索关键词
  const keywords = getSearchKeywords(appName, userAliases);
  const exeKeywords = getExeKeywords(appName, userAliases);
  
  // 搜索的注册表路径
  const uninstallPaths = [
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall'
  ];

  // 尝试每个关键词
  for (const keyword of keywords) {
    for (const basePath of uninstallPaths) {
      const result = searchInRegistry(basePath, keyword, exeKeywords);
      if (result) return result;
    }
  }

  return null;
}

/**
 * 在指定注册表路径中搜索应用
 * @param {string} basePath - 注册表路径
 * @param {string} appName - 搜索关键词
 * @param {string[]} exeKeywords - exe 文件名关键词列表
 */
function searchInRegistry(basePath, appName, exeKeywords = []) {
  try {
    // 第一步：搜索匹配的注册表键
    const searchResult = execSync(
      `chcp 65001 >nul && reg query "${basePath}" /s /f "${appName}"`,
      {
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe'],
        shell: 'cmd.exe',
        maxBuffer: 50 * 1024 * 1024
      }
    );

    // 提取所有匹配的注册表键路径
    const keyMatches = searchResult.match(/^HKEY[^\r\n]+/gm);
    if (!keyMatches) return null;

    // 第二步：查询每个键的完整信息
    for (const keyPath of keyMatches) {
      try {
        const fullInfo = execSync(
          `chcp 65001 >nul && reg query "${keyPath}"`,
          {
            encoding: 'utf8',
            stdio: ['pipe', 'pipe', 'pipe'],
            shell: 'cmd.exe'
          }
        );

        // 1. 查找 DisplayIcon（通常是 exe 路径，最可靠）
        const iconMatch = fullInfo.match(/DisplayIcon\s+REG_SZ\s+(.+)/i);
        if (iconMatch) {
          let iconPath = iconMatch[1].trim();
          iconPath = iconPath.replace(/,\d+$/, '').replace(/^"|"$/g, '');
          if (iconPath.toLowerCase().endsWith('.exe') && fs.existsSync(iconPath)) {
            return iconPath;
          }
        }

        // 2. 从 UninstallString 推断安装路径
        const uninstallMatch = fullInfo.match(/UninstallString\s+REG_SZ\s+(.+)/i);
        if (uninstallMatch) {
          let uninstallPath = uninstallMatch[1].trim().replace(/^"|"$/g, '');
          uninstallPath = uninstallPath.split(/\s+/)[0].replace(/^"|"$/g, '');
          if (fs.existsSync(uninstallPath)) {
            const installDir = path.dirname(uninstallPath);
            const exePath = findMainExe(installDir, exeKeywords);
            if (exePath) return exePath;
          }
        }
        
        // 3. 查找 InstallLocation
        const installMatch = fullInfo.match(/InstallLocation\s+REG_SZ\s+(.+)/i);
        if (installMatch) {
          const installPath = installMatch[1].trim();
          if (installPath && fs.existsSync(installPath)) {
            const exePath = findMainExe(installPath, exeKeywords);
            if (exePath) return exePath;
          }
        }
      } catch (e) {
        // 查询单个键失败，继续下一个
      }
    }
  } catch (error) {
    // 搜索无结果或出错
  }
  return null;
}

/**
 * 在目录中查找主执行文件
 * @param {string} dir - 目录路径
 * @param {string[]} exeKeywords - exe 文件名关键词列表
 */
function findMainExe(dir, exeKeywords = []) {
  if (!fs.existsSync(dir)) return null;

  try {
    const files = fs.readdirSync(dir);
    const exeFiles = files.filter(f => f.toLowerCase().endsWith('.exe'));
    
    // 排除的关键字（辅助工具）
    const excludeKeywords = ['uninstall', 'uninst', 'update', 'updater', 'crash', 'helper', 'protect', 'support', 'tool', 'check', 'cleaner', 'doctor', 'launcher', 'elevate', 'scheme'];
    
    // 过滤掉辅助工具
    const validExes = exeFiles.filter(exe => {
      const lowerExe = exe.toLowerCase();
      return !excludeKeywords.some(kw => lowerExe.includes(kw));
    });

    // 获取目录名（通常与主程序名一致）
    const dirName = path.basename(dir).toLowerCase().replace(/[^a-z0-9]/g, '');
    
    // 1. 优先找用户提供的别名匹配的 exe
    if (exeKeywords.length > 0) {
      for (const exe of validExes) {
        const exeBaseName = exe.toLowerCase().replace('.exe', '').replace(/[^a-z0-9]/g, '');
        if (exeKeywords.some(kw => exeBaseName === kw || exeBaseName.includes(kw) || kw.includes(exeBaseName))) {
          return path.join(dir, exe);
        }
      }
    }
    
    // 2. 找与目录名匹配的 exe
    for (const exe of validExes) {
      const exeBaseName = exe.toLowerCase().replace('.exe', '').replace(/[^a-z0-9]/g, '');
      if (exeBaseName === dirName || dirName.includes(exeBaseName) || exeBaseName.includes(dirName)) {
        return path.join(dir, exe);
      }
    }
    
    // 3. 找最短名称的 exe（通常是主程序）
    if (validExes.length > 0) {
      const shortest = validExes.sort((a, b) => a.length - b.length)[0];
      return path.join(dir, shortest);
    }
    
    // 4. 如果没有有效的，退而求其次用 launcher
    const launcherExe = exeFiles.find(exe => exe.toLowerCase().includes('launcher'));
    if (launcherExe) {
      return path.join(dir, launcherExe);
    }

    // 5. 递归查找子目录
    for (const file of files) {
      const subPath = path.join(dir, file);
      if (fs.statSync(subPath).isDirectory()) {
        const result = findMainExe(subPath, exeKeywords);
        if (result) return result;
      }
    }
  } catch (error) {
    // 读取目录失败
  }
  return null;
}

/**
 * 启动应用程序
 * @param {string} exePath - 可执行文件路径
 */
function launchApp(exePath) {
  if (!exePath || !fs.existsSync(exePath)) {
    return { success: false, error: '路径不存在: ' + exePath };
  }
  
  try {
    // 直接启动应用
    execSync(`powershell -Command "Start-Process -FilePath '${exePath.replace(/'/g, "''")}'"`);
    return { success: true, path: exePath };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * 查找并启动应用
 * @param {string} appName - 应用名称
 * @param {string} userAliases - 用户提供的别名
 */
function findAndLaunch(appName, userAliases = '') {
  console.log(`正在查找: ${appName}...`);
  if (userAliases) console.log(`别名: ${userAliases}`);
  
  const appPath = findAppPath(appName, userAliases);
  
  if (!appPath) {
    console.log(`未找到应用: ${appName}`);
    return { success: false, error: '未找到应用' };
  }
  
  console.log(`找到路径: ${appPath}`);
  return launchApp(appPath);
}

// 命令行直接运行时执行
if (require.main === module) {
  const appName = process.argv[2];
  const aliases = process.argv[3] || '';
  
  if (!appName) {
    console.log('用法: node index.js <应用名称> [别名]');
    console.log('示例: node index.js 微信');
    console.log('示例: node index.js VSCode "Code, vscode"');
    process.exit(1);
  }
  
  const result = findAndLaunch(appName, aliases);
  console.log('结果:', result);
}

// 导出函数
module.exports = { findAppPath, launchApp, findAndLaunch };