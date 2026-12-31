import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  let pass = process.env.POSTER_PASS || '';
  let dir = path.resolve(process.cwd(), 'public/posters');
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === '--pass' && argv[i + 1]) {
      pass = argv[++i];
    } else if (argv[i] === '--dir' && argv[i + 1]) {
      dir = path.resolve(argv[++i]);
    }
  }
  return { pass, dir };
}

const { pass, dir } = parseArgs(process.argv);
if (!pass) {
  console.error('Missing passcode. Provide via POSTER_PASS env var or --pass.');
  process.exit(1);
}

const files = fs
  .readdirSync(dir)
  .filter((name) => /^xiaoyi_\d+\.jpg$/i.test(name))
  .sort();

if (files.length === 0) {
  console.error(`No matching JPG posters found in ${dir}`);
  process.exit(1);
}

const ITERATIONS = 120000;

for (const file of files) {
  const srcPath = path.join(dir, file);
  const outName = file.replace(/\.jpg$/i, '.enc');
  const outPath = path.join(dir, outName);

  const plaintext = fs.readFileSync(srcPath);
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(Buffer.from(pass, 'utf8'), salt, ITERATIONS, 32, 'sha256');

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  // Binary layout: [salt (16B) | iv (12B) | ciphertext | authTag (16B)]
  const payload = Buffer.concat([salt, iv, encrypted, authTag]);
  fs.writeFileSync(outPath, payload);
  console.log(`Encrypted ${file} -> ${outName} (${payload.length} bytes)`);
}
