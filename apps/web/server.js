const http = require('http');
const fs = require('fs');
const path = require('path');
const { request: httpRequest } = require('http');

const port = process.env.WEB_PORT || 3000;
const publicDir = path.join(__dirname, 'public');

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg'
};

const server = http.createServer((req, res) => {
  if (req.url.startsWith('/api/')) {
    const proxyReq = httpRequest(
      {
        hostname: 'localhost',
        port: process.env.API_PORT || 3001,
        path: req.url,
        method: req.method,
        headers: req.headers
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
        proxyRes.pipe(res);
      }
    );

    req.pipe(proxyReq);
    proxyReq.on('error', () => {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({
        error: 'fusion_api_unavailable',
        message: 'Fusion API is not reachable from the local web shell.'
      }));
    });
    return;
  }

  const requestedPath = req.url.split('?')[0];
  const urlPath = requestedPath === '/' ? '/index.html' : requestedPath;
  const filePath = path.join(publicDir, urlPath);

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
    res.end(data);
  });
});

server.listen(port, () => {
  console.log(`Web app listening on http://localhost:${port}`);
});
