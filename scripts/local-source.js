const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { webcrypto } = crypto;

const PORT = Number(process.env.PORT || 47821);
const HOST = process.env.HOST || '127.0.0.1';
const ROOT_DIR = path.join(__dirname, '..');
const MODULES_DIR = path.join(ROOT_DIR, 'modules');
const SIGNING_KEY_PATH = process.env.SYNC_ENGINE_SIGNING_KEY || path.join(ROOT_DIR, '.signing-key.json');

async function getSigningKey() {
  if (!fs.existsSync(SIGNING_KEY_PATH)) {
    throw new Error(`Signing key not found at ${SIGNING_KEY_PATH}. Run "node scripts/build-catalog.js" first.`);
  }
  const saved = JSON.parse(fs.readFileSync(SIGNING_KEY_PATH, 'utf8'));
  const privateKey = await webcrypto.subtle.importKey(
    'jwk',
    saved.privateJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
  return { privateKey, publicKeyBase64: saved.publicKeyBase64 };
}

function buildLiveCatalog(baseOrigin) {
  const files = fs.readdirSync(MODULES_DIR).filter((f) => f.endsWith('.js')).sort();
  const catalog = [];

  for (const file of files) {
    const filePath = path.join(MODULES_DIR, file);
    const content = fs.readFileSync(filePath, 'utf8');
    const id = path.basename(file, '.js');

    const meta = {
      id,
      name: id,
      version: '1.0.0',
      description: '',
      icon: 'puzzle',
      minPluginVersion: '3.3.0'
    };

    const headerMatch = content.match(/\/\*!([\s\S]*?)\*\//);
    if (headerMatch) {
      for (const line of headerMatch[1].split('\n')) {
        const trimmed = line.trim();
        const colonIdx = trimmed.indexOf(':');
        if (colonIdx !== -1) {
          const key = trimmed.slice(0, colonIdx).trim().toLowerCase();
          const val = trimmed.slice(colonIdx + 1).trim();
          if (key && val) meta[key] = val;
        }
      }
    }

    const normalizedContent = content.replace(/\r\n/g, '\n');
    const hash = crypto.createHash('sha256').update(normalizedContent, 'utf8').digest('hex');

    const entry = {
      id: meta.id || id,
      name: meta.name || id,
      version: meta.version || '1.0.0',
      description: meta.description || '',
      icon: meta.icon || 'puzzle',
      main: `${baseOrigin}/modules/${file}`,
      minPluginVersion: meta.minpluginversion || '3.3.0',
      integrity: hash
    };
    if (meta.readme) entry.readme = meta.readme;
    catalog.push(entry);
  }

  return catalog;
}

async function startServer() {
  const { privateKey, publicKeyBase64 } = await getSigningKey();
  const baseOrigin = `http://${HOST}:${PORT}`;

  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', baseOrigin);
      const pathname = reqUrl.pathname;

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

      if (pathname === '/modules-v35.json') {
        const catalog = buildLiveCatalog(baseOrigin);
        const payload = { modules: catalog };
        const sigBuf = await webcrypto.subtle.sign(
          { name: 'ECDSA', hash: 'SHA-256' },
          privateKey,
          new TextEncoder().encode(JSON.stringify(payload))
        );
        const signed = { modules: catalog, signature: Buffer.from(sigBuf).toString('base64') };
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(signed, null, 2));
        return;
      }

      if (pathname === '/modules.json') {
        const catalog = buildLiveCatalog(baseOrigin);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(catalog, null, 2));
        return;
      }

      if (pathname === '/catalog-public-key.txt') {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(`${publicKeyBase64}\n`);
        return;
      }

      if (pathname.startsWith('/modules/')) {
        const safeName = path.basename(pathname);
        if (!safeName.endsWith('.js')) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const target = path.join(MODULES_DIR, safeName);
        if (!fs.existsSync(target)) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const normalized = fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n');
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(normalized);
        return;
      }

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(err?.message || 'Internal error');
    }
  });

  server.listen(PORT, HOST, () => {
    console.log(`Sync Engine local module source listening at ${baseOrigin}`);
    console.log(`  v3.5.0 Signed URL : ${baseOrigin}/modules-v35.json`);
    console.log(`  v3.3.x Array URL  : ${baseOrigin}/modules.json`);
    console.log(`  Public Key        : ${publicKeyBase64}`);
  });
}

startServer().catch((err) => {
  console.error(err);
  process.exit(1);
});
