'use strict';

var http = require('http');
var fs = require('fs');
var path = require('path');
var voiceHandler = require('./api/voice');

var ROOT_DIR = __dirname;

var MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

function parseEnvContent(text) {
  var result = {};
  String(text || '').split(/\r?\n/).forEach(function (line) {
    var trimmed = line.trim();
    if (!trimmed || trimmed.charAt(0) === '#') return;
    var eq = trimmed.indexOf('=');
    if (eq <= 0) return;
    var key = trimmed.slice(0, eq).trim();
    var val = trimmed.slice(eq + 1).trim();
    if (
      (val.charAt(0) === '"' && val.charAt(val.length - 1) === '"') ||
      (val.charAt(0) === "'" && val.charAt(val.length - 1) === "'")
    ) {
      val = val.slice(1, -1);
    }
    result[key] = val;
  });
  return result;
}

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  var parsed = parseEnvContent(fs.readFileSync(envPath, 'utf8'));
  Object.keys(parsed).forEach(function (key) {
    if (process.env[key] === undefined) {
      process.env[key] = parsed[key];
    }
  });
}

function isBlockedPath(relPath) {
  var norm = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!norm) return false;
  var first = norm.split('/')[0];
  if (first.charAt(0) === '.') return true;
  return first === 'api' || first === 'apps-script' || first === 'tests' || norm === 'server.js' || norm === 'prompt.md';
}

function serveStatic(req, res, pathname) {
  var decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch (e) {
    res.statusCode = 400;
    res.end('Bad Request');
    return;
  }

  var rel = decoded.replace(/^\/+/, '');
  if (isBlockedPath(rel)) {
    res.statusCode = 404;
    res.end('Not Found');
    return;
  }

  var target = path.resolve(ROOT_DIR, rel);
  if (target !== ROOT_DIR && target.indexOf(ROOT_DIR + path.sep) !== 0) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
    target = path.join(target, 'index.html');
  }

  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
    res.statusCode = 404;
    res.end('Not Found');
    return;
  }

  var ext = path.extname(target).toLowerCase();
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
  fs.createReadStream(target).pipe(res);
}

function startServer(port) {
  loadEnvFile(path.join(ROOT_DIR, '.env'));
  var listenPort = Number(port || process.env.PORT || 3000);
  var server = http.createServer(function (req, res) {
    var reqUrl = new URL(req.url || '/', 'http://localhost');
    if (reqUrl.pathname === '/api/voice') {
      voiceHandler(req, res);
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.statusCode = 405;
      res.end('Method Not Allowed');
      return;
    }
    serveStatic(req, res, reqUrl.pathname);
  });

  server.listen(listenPort, function () {
    console.log('Blog server running at http://localhost:' + listenPort);
  });
  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = {
  parseEnvContent: parseEnvContent,
  loadEnvFile: loadEnvFile,
  isBlockedPath: isBlockedPath,
  startServer: startServer
};
