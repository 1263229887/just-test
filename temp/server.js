const http = require('http');
const fs = require('fs');
const path = require('path');
const { findAppPath, launchApp, findAndLaunch } = require('./index.js');

const PORT = 3000;

const server = http.createServer((req, res) => {
  // 设置 CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://localhost:${PORT}`);

  // 提供静态 HTML 页面
  if (url.pathname === '/' || url.pathname === '/index.html') {
    const htmlPath = path.join(__dirname, 'index.html');
    fs.readFile(htmlPath, (err, data) => {
      if (err) {
        res.writeHead(500);
        res.end('Error loading page');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(data);
    });
    return;
  }

  // API: 查找应用路径
  if (url.pathname === '/api/find') {
    const appName = url.searchParams.get('name');
    const aliases = url.searchParams.get('aliases');
    console.log(`[API] 查找应用: ${appName}, 别名: ${aliases}`);
    if (!appName) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: '请提供应用名称' }));
      return;
    }
    const appPath = findAppPath(appName, aliases);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: !!appPath, path: appPath }));
    return;
  }

  // API: 启动应用
  if (url.pathname === '/api/launch') {
    const appName = url.searchParams.get('name');
    const aliases = url.searchParams.get('aliases');
    console.log(`[API] 请求启动应用: ${appName}, 别名: ${aliases}`);
    if (!appName) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: '请提供应用名称' }));
      return;
    }
    const result = findAndLaunch(appName, aliases);
    console.log(`[API] 启动结果:`, result);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(result));
    return;
  }

  // 404
  res.writeHead(404);
  res.end('Not Found');
});

server.listen(PORT, () => {
  console.log(`服务器已启动: http://localhost:${PORT}`);
  console.log('API:');
  console.log(`  查找应用: http://localhost:${PORT}/api/find?name=微信`);
  console.log(`  启动应用: http://localhost:${PORT}/api/launch?name=微信`);
});
