const http = require('http');

const port = process.env.PORT || 3001;

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ status: 'ok', service: 'fusion-prp-api' }));
    return;
  }

  if (req.url === '/api/planning/summary') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      summary: 'Planning module scaffold ready',
      modules: ['inventory', 'procurement', 'production', 'governance']
    }));
    return;
  }

  if (req.url === '/api/agent/intent') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      accepted: true,
      intent: 'Governance-aware planning request received',
      nextSteps: ['review demand', 'check inventory', 'prepare recommendation']
    }));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(port, () => {
  console.log(`API server listening on http://localhost:${port}`);
});
