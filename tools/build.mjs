// content/ (plain, git-ignored) -> data/ (encrypted, safe to publish)
// Usage: npm run build     New passphrase: npm run build -- --new-passphrase
import { readFile, writeFile, readdir, mkdir, rm, mkdtemp } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, extname, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ITERATIONS, normalize, deriveRawKey, importKey, encryptJson, decryptJson, toB64, fromB64 } from '../crypto.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = join(ROOT, 'content');
const PHOTOS = join(CONTENT, 'photos');
const DATA = join(ROOT, 'data');
const MIN_LENGTH = 12;
const EXTENSIONS = ['.jpg', '.jpeg', '.png', '.heic'];

const fail = (msg) => { console.error(`\n✖ ${msg}`); process.exit(1); };
const pad = (n) => String(n).padStart(2, '0');
const isIsoDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);

function askHidden(question) {
  if (!process.stdin.isTTY) fail('Run this in a terminal (or set the ADVENT_PASSPHRASE environment variable).');
  return new Promise((resolve) => {
    process.stdout.write(question);
    let value = '';
    process.stdin.setRawMode(true).setEncoding('utf8').resume();
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\u0003') process.exit(130);
        if (ch === '\r' || ch === '\n') {
          process.stdin.setRawMode(false).pause();
          process.stdin.off('data', onData);
          process.stdout.write('\n');
          return resolve(value);
        }
        value = ch === '\u007f' ? value.slice(0, -1) : value + ch;
      }
    };
    process.stdin.on('data', onData);
  });
}

async function readImage(file, workDir) {
  let path = join(PHOTOS, file);
  const ext = extname(file).toLowerCase();
  if (process.platform === 'darwin') {
    // sips: HEIC -> JPEG and resize (max. 1600 px)
    const out = join(workDir, `${basename(file, extname(file))}.jpg`);
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', '-Z', '1600', path, '--out', out], { stdio: 'ignore' });
    path = out;
  } else if (ext === '.heic') {
    fail(`${file}: HEIC conversion needs macOS. Export it as JPEG.`);
  }
  const mime = path.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
  return `data:${mime};base64,${(await readFile(path)).toString('base64')}`;
}

const source = JSON.parse(await readFile(join(CONTENT, 'calendar.json'), 'utf8')
  .catch(() => fail('content/calendar.json is missing (see README).')));
const photos = await readdir(PHOTOS).catch(() => []);

// 1) Collect the content first, so mistakes surface before the passphrase prompt
const days = [];
for (let day = 1; day <= 24; day++) {
  const entry = source.days?.[day] ?? {};
  const auto = photos.filter((f) => EXTENSIONS.includes(extname(f).toLowerCase())
    && [String(day), pad(day)].includes(basename(f, extname(f))));
  if (!entry.photo && auto.length > 1) fail(`Day ${day}: several photos match (${auto.join(', ')}).`);
  const photo = entry.photo || auto[0];
  if (photo && !photos.includes(photo)) fail(`Day ${day}: photo not found: content/photos/${photo}`);
  const date = entry.date ?? '';
  if (date && !isIsoDate(date)) fail(`Day ${day}: date must be a real date in YYYY-MM-DD format, got "${date}".`);
  if (photo || entry.text?.trim()) days.push({ day, photo, date, title: entry.title ?? '', text: entry.text ?? '' });
}

// 2) Passphrase
const old = await readFile(join(DATA, 'manifest.json'), 'utf8').then(JSON.parse).catch(() => null);
const renew = process.argv.includes('--new-passphrase') || !old;
const passphrase = process.env.ADVENT_PASSPHRASE || await askHidden('Passphrase: ');
if (normalize(passphrase).length < MIN_LENGTH) fail(`The passphrase needs at least ${MIN_LENGTH} characters.`);
if (renew && !process.env.ADVENT_PASSPHRASE && normalize(await askHidden('Repeat it: ')) !== normalize(passphrase)) {
  fail('The passphrases do not match.');
}
const salt = renew ? crypto.getRandomValues(new Uint8Array(16)) : fromB64(old.salt);
const iterations = renew ? ITERATIONS : old.iterations;
const key = await importKey(await deriveRawKey(passphrase, salt, iterations));
if (!renew) {
  await decryptJson(key, fromB64(old.config))
    .catch(() => fail('Not the previous passphrase. To change it: npm run build -- --new-passphrase'));
}

// 3) Encrypt everything in memory first, so a failure never leaves data/ half-written
const workDir = await mkdtemp(join(tmpdir(), 'advent-'));
const files = new Map();
try {
  for (const { day, photo, date, title, text } of days) {
    const image = photo ? await readImage(photo, workDir) : null;
    files.set(`day-${pad(day)}.enc`, await encryptJson(key, { title, text, date, image }));
  }
} finally {
  await rm(workDir, { recursive: true, force: true });
}
const config = {
  name: source.name ?? '',
  title: source.title || 'Adventi naptár',
  subtitle: source.subtitle ?? '',
  days: days.map((d) => d.day),
};
const manifest = { v: 1, salt: toB64(salt), iterations, hint: source.passphraseHint ?? '', config: toB64(await encryptJson(key, config)) };

await mkdir(DATA, { recursive: true });
for (const f of await readdir(DATA)) if (f.endsWith('.enc') && !files.has(f)) await rm(join(DATA, f));
for (const [name, bytes] of files) await writeFile(join(DATA, name), bytes);
await writeFile(join(DATA, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

const missing = [...Array(24).keys()].map((i) => i + 1).filter((d) => !config.days.includes(d));
console.log(`\n✔ Done: ${days.length} day(s) encrypted into data/.`);
if (missing.length) console.log(`  Still empty: ${missing.join(', ')}`);
for (const d of days) if (!d.photo || !d.text.trim()) console.log(`  Day ${d.day}: ${d.photo ? 'text' : 'photo'} is missing.`);
