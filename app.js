import { deriveRawKey, importKey, decryptJson, toB64, fromB64 } from './crypto.js';
import { budapestToday, previewDate, isUnlocked, onDecember, formatPhotoDate, litCandles } from './dates.js';

const $ = (id) => document.getElementById(id);
const KEY_STORE = 'advent2026.key';
const OPEN_STORE = 'advent2026.opened';

// Local testing only: http://localhost:8000/?day=5 behaves like December 5 (0 = before December).
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const today = () => (LOCAL && previewDate(new URLSearchParams(location.search).get('day'))) || budapestToday();

// Doors are shuffled the classic way; number 24 comes last and is larger.
const ORDER = [7, 19, 2, 14, 11, 22, 5, 16, 9, 1, 20, 13, 4, 17, 23, 8, 12, 3, 21, 10, 15, 6, 18, 24];

const NAUGHTY = [
  ['🎅', 'Látom, rosszban sántikálsz, {name}! 👀'],
  ['😈', 'Ejnye! Rossz kislány voltál: nem szabad előre kinyitni!'],
  ['📜', 'A Mikulás mindent lát… és most épp felírt a listájára.'],
  ['🧝', 'A manók már jelentették, hogy leselkedni próbáltál.'],
  ['⏳', 'Türelem rózsát terem, {name}!'],
  ['🍪', 'Egy süti sem sül meg hamarabb attól, hogy nézegeted.'],
  ['🔔', 'Csingiling! Riaszt a csalásjelző!'],
];
const STUBBORN = [
  ['🧹', 'Már megint? Ebből virgács lesz, {name}!'],
  ['🪨', 'Ha így folytatod, szenet kapsz a csizmádba!'],
  ['😏', 'Kitartó vagy, azt meg kell hagyni. Nyílni akkor sem nyílik.'],
];

let manifest, key, config;
let lastNaughty = '';
const attempts = new Map();
const cache = new Map();

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};
const opened = new Set((() => { try { return JSON.parse(store.get(OPEN_STORE)) || []; } catch { return []; } })());

const named = (s) => s.replaceAll('{name}', config?.name || 'te');

async function fetchBytes(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return new Uint8Array(await res.arrayBuffer());
}

function loadDay(day) {
  if (!config.days.includes(day)) return Promise.resolve(null);
  if (!cache.has(day)) {
    const p = fetchBytes(`data/day-${String(day).padStart(2, '0')}.enc`).then((b) => decryptJson(key, b));
    p.catch(() => cache.delete(day)); // allow a retry after a failure
    cache.set(day, p);
  }
  return cache.get(day);
}

async function unlock(rawKey) {
  const candidate = await importKey(rawKey);
  config = await decryptJson(candidate, fromB64(manifest.config)); // throws on a wrong passphrase
  key = candidate;
  store.set(KEY_STORE, toB64(rawKey));
  showCalendar();
}

function showCalendar() {
  $('login').hidden = true;
  $('status').hidden = true;
  $('calendar').hidden = false;
  document.title = config.title;
  $('title').textContent = config.title;
  render();
}

let renderedFor = '';
function render() {
  const now = today();
  renderedFor = now;
  const count = [...Array(24)].filter((_, i) => isUnlocked(i + 1, now)).length;
  $('subtitle').textContent = count === 0
    ? 'Az első ablak december 1-jén nyílik. Már nem kell sokat aludni!'
    : config.subtitle;
  lightCandles(litCandles(now));
  $('doors').replaceChildren(...ORDER.map((day) => makeDoor(day, now)));
}

function lightCandles(lit) {
  $('wreath').querySelectorAll('.candle').forEach((candle, i) => candle.classList.toggle('lit', i < lit));
  $('wreath').setAttribute('aria-label', `Adventi koszorú, égő gyertyák száma: ${lit}`);
}

function makeDoor(day, now) {
  const free = isUnlocked(day, now);
  const cell = document.createElement('button');
  cell.type = 'button';
  cell.className = `cell c${day % 4}${day === 24 ? ' big' : ''}${free ? ' free' : ' locked'}`;
  if (free && day === Number(now.slice(8)) && now.slice(0, 7) === '2026-12') cell.classList.add('today');
  cell.dataset.day = day;
  cell.setAttribute('aria-label', `${day}. ablak${free ? '' : ', még zárva'}`);
  cell.innerHTML = `<span class="inside" aria-hidden="true">⭐</span><span class="door" aria-hidden="true"><span class="num">${day}</span></span>`;
  if (free && opened.has(day)) {
    cell.classList.add('open');
    showThumb(cell, day);
  }
  cell.addEventListener('click', () => (isUnlocked(day, today()) ? openDoor(cell, day) : refuse(cell, day)));
  return cell;
}

async function showThumb(cell, day) {
  try {
    const data = await loadDay(day);
    if (!data?.image) return;
    const img = document.createElement('img');
    img.src = data.image;
    img.alt = '';
    cell.querySelector('.inside').replaceChildren(img);
  } catch { /* keep the star */ }
}

async function openDoor(cell, day) {
  const first = !cell.classList.contains('open');
  let data;
  try {
    data = await loadDay(day);
  } catch {
    showSurprise(day, { title: 'Hoppá!', text: 'Most nem sikerült betölteni. Nézd meg a netet, és próbáld újra.' });
    return;
  }
  cell.classList.add('open');
  if (data) { // empty days are not remembered as opened
    opened.add(day);
    store.set(OPEN_STORE, JSON.stringify([...opened]));
    showThumb(cell, day);
  }
  setTimeout(() => showSurprise(day, data || {
    title: 'Még készül…',
    text: 'Ezt a meglepetést a manók még csomagolják. Nézz vissza kicsit később!',
  }), first ? 700 : 0);
}

function showSurprise(day, data) {
  $('s-day').textContent = `December ${day}.`;
  $('s-title').textContent = data.title || '';
  $('s-text').textContent = data.text || '';
  $('s-date').hidden = !data.date;
  $('s-date').textContent = data.date ? formatPhotoDate(data.date) : '';
  const img = $('s-image');
  img.hidden = !data.image;
  if (data.image) img.src = data.image; else img.removeAttribute('src');
  if (!$('surprise').open) $('surprise').showModal();
  $('surprise').scrollTop = 0;
}

function refuse(cell, day) {
  const n = (attempts.get(day) || 0) + 1;
  attempts.set(day, n);
  const pool = (n >= 3 ? STUBBORN : NAUGHTY).filter(([, t]) => t !== lastNaughty);
  const [icon, text] = pool[Math.floor(Math.random() * pool.length)];
  lastNaughty = text;
  cell.classList.remove('wiggle');
  void cell.offsetWidth; // restart the animation
  cell.classList.add('wiggle');
  $('n-icon').textContent = icon;
  $('n-text').textContent = named(text);
  $('n-when').textContent = `Ez az ablak ${onDecember(day)} nyílik.`;
  if (!$('naughty').open) setTimeout(() => $('naughty').open || $('naughty').showModal(), 350);
}

for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
}

// Refresh when the app returns from the background.
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !key) return;
  try {
    manifest = JSON.parse(new TextDecoder().decode(await fetchBytes('data/manifest.json')));
    config = await decryptJson(key, fromB64(manifest.config));
    cache.clear();
    render();
  } catch {
    if (renderedFor !== today()) render();
  }
});

function snow() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < 40; i++) {
    const f = document.createElement('i');
    const size = 2 + Math.random() * 4;
    f.style.cssText = `left:${Math.random() * 100}%;width:${size}px;height:${size}px;opacity:${0.3 + Math.random() * 0.6};animation-duration:${8 + Math.random() * 12}s;animation-delay:${-Math.random() * 20}s`;
    $('snow').append(f);
  }
}

$('show-pass').addEventListener('change', (e) => { $('pass').type = e.target.checked ? 'text' : 'password'; });

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button');
  btn.disabled = true;
  $('login-error').textContent = '';
  try {
    await unlock(await deriveRawKey($('pass').value, fromB64(manifest.salt), manifest.iterations));
  } catch {
    $('login-error').textContent = 'Hmm, ez nem az a jelmondat. Próbáld újra!';
  } finally {
    btn.disabled = false;
  }
});

async function start() {
  snow();
  if (!globalThis.crypto?.subtle) {
    $('status').textContent = 'Ez az oldal csak biztonságos (https) kapcsolaton működik.';
    return;
  }
  try {
    manifest = JSON.parse(new TextDecoder().decode(await fetchBytes('data/manifest.json')));
  } catch {
    $('status').textContent = 'A naptár még készül. Nézz vissza hamarosan! 🎁';
    return;
  }
  const saved = store.get(KEY_STORE);
  if (saved) {
    try { await unlock(fromB64(saved)); return; } catch { store.del(KEY_STORE); }
  }
  $('status').hidden = true;
  $('login').hidden = false;
  if (manifest.hint) {
    $('hint').textContent = `Súgó: ${manifest.hint}`;
    $('hint').hidden = false;
  }
}

start();
