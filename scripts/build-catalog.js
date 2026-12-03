const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { webcrypto } = crypto;

// Configuration: Replace with your actual GitHub username/repo when publishing
const GITHUB_REPO = process.env.GITHUB_REPOSITORY || "amarjt/sync-engine-modules";
const GITHUB_BRANCH = process.env.GITHUB_REF_NAME || "main";
const BASE_URL = `https://raw.githubusercontent.com/${GITHUB_REPO}/${GITHUB_BRANCH}/modules`;

const rootDir = path.join(__dirname, '..');
const modulesDir = path.join(rootDir, 'modules');
const catalogFile = path.join(rootDir, 'modules.json');
const signedCatalogFile = path.join(rootDir, 'modules-v35.json');
const publicKeyFile = path.join(rootDir, 'catalog-public-key.txt');
const signingKeyPath = process.env.SYNC_ENGINE_SIGNING_KEY || path.join(rootDir, '.signing-key.json');

if (!fs.existsSync(modulesDir)) {
  console.error("Modules directory does not exist:", modulesDir);
  process.exit(1);
}

async function getOrCreateSigningKey() {
  if (fs.existsSync(signingKeyPath)) {
    const saved = JSON.parse(fs.readFileSync(signingKeyPath, 'utf8'));
    const privateKey = await webcrypto.subtle.importKey(
      'jwk',
      saved.privateJwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['sign']
    );
    const publicKey = await webcrypto.subtle.importKey(
      'raw',
      Buffer.from(saved.publicKeyBase64, 'base64'),
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['verify']
    );
    return { privateKey, publicKey, publicKeyBase64: saved.publicKeyBase64 };
  }

  const keyPair = await webcrypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );
  const rawPub = await webcrypto.subtle.exportKey('raw', keyPair.publicKey);
  const privateJwk = await webcrypto.subtle.exportKey('jwk', keyPair.privateKey);
  const publicKeyBase64 = Buffer.from(rawPub).toString('base64');

  fs.writeFileSync(
    signingKeyPath,
    JSON.stringify({ publicKeyBase64, privateJwk }, null, 2),
    { encoding: 'utf8', mode: 0o600 }
  );
  console.log(`Generated new ECDSA P-256 signing keypair -> ${signingKeyPath}`);
  return { privateKey: keyPair.privateKey, publicKey: keyPair.publicKey, publicKeyBase64 };
}

async function main() {
  const catalog = [];
  const files = fs.readdirSync(modulesDir).filter((f) => f.endsWith('.js')).sort();

  console.log(`Found ${files.length} module(s) in ${modulesDir}`);

  for (const file of files) {
    const filePath = path.join(modulesDir, file);
    const content = fs.readFileSync(filePath, 'utf8');
    const id = path.basename(file, '.js');

    const meta = {
      id,
      name: id,
      version: "1.0.0",
      description: "",
      icon: "puzzle",
      minPluginVersion: "3.3.0"
    };

    const headerMatch = content.match(/\/\*!([\s\S]*?)\*\//);
    if (headerMatch) {
      const lines = headerMatch[1].split('\n');
      for (const line of lines) {
        const trimmed = line.trim();
        const colonIdx = trimmed.indexOf(':');
        if (colonIdx !== -1) {
          const key = trimmed.slice(0, colonIdx).trim().toLowerCase();
          const val = trimmed.slice(colonIdx + 1).trim();
          if (key && val) meta[key] = val;
        }
      }
    }

    // Normalize line endings to LF before hashing so hash matches Git raw endpoints exactly
    const normalizedContent = content.replace(/\r\n/g, '\n');
    const hash = crypto.createHash('sha256').update(normalizedContent, 'utf8').digest('hex');

    const entry = {
      id: meta.id || id,
      name: meta.name || id,
      version: meta.version || "1.0.0",
      description: meta.description || "",
      icon: meta.icon || "puzzle",
      main: `${BASE_URL}/${file}`,
      minPluginVersion: meta.minpluginversion || "3.3.0",
      integrity: hash
    };

    if (meta.readme) entry.readme = meta.readme;

    catalog.push(entry);
    console.log(`✓ Processed ${entry.name} (${entry.id} v${entry.version}) -> SHA256: ${hash.slice(0, 12)}...`);
  }

  fs.writeFileSync(catalogFile, JSON.stringify(catalog, null, 2), 'utf8');
  console.log(`\nCatalog successfully generated with ${catalog.length} module(s) -> ${catalogFile}`);

  // Generate ECDSA P-256 signed catalog for Sync Engine v3.5.0+
  const { privateKey, publicKey, publicKeyBase64 } = await getOrCreateSigningKey();
  const payloadObj = { modules: catalog };
  const payloadBytes = new TextEncoder().encode(JSON.stringify(payloadObj));
  const sigBuf = await webcrypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    payloadBytes
  );
  const signature = Buffer.from(sigBuf).toString('base64');
  const signedCatalog = { modules: catalog, signature };

  // Self-verify using exact Sync Engine v3.5.0 verification logic
  const parsed = JSON.parse(JSON.stringify(signedCatalog));
  const verifyCopy = structuredClone(parsed);
  delete verifyCopy.signature;
  const ok = await webcrypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    publicKey,
    Buffer.from(parsed.signature, 'base64'),
    new TextEncoder().encode(JSON.stringify(verifyCopy))
  );
  if (!ok) {
    throw new Error('Self-verification of modules-v35.json ECDSA signature failed!');
  }

  fs.writeFileSync(signedCatalogFile, JSON.stringify(signedCatalog, null, 2), 'utf8');
  fs.writeFileSync(publicKeyFile, `${publicKeyBase64}\n`, 'utf8');
  console.log(`✓ Signed catalog generated & verified -> ${signedCatalogFile}`);
  console.log(`✓ Public key written -> ${publicKeyFile}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
