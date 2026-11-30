// Doors unlock daily, based on Hungarian time.
export const YEAR = 2026;

export function budapestToday(now = new Date()) {
  // The en-CA format is YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

// '2024-02-17' -> '2024. február 17.'
export const formatPhotoDate = (iso) => new Intl.DateTimeFormat('hu-HU', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
  .format(new Date(`${iso}T00:00:00Z`));

export const doorDate = (day) => `${YEAR}-12-${String(day).padStart(2, '0')}`;
export const isUnlocked = (day, today) => today >= doorDate(day);

// The four Sundays of Advent 2026: one more candle is lit from each of them.
const ADVENT_SUNDAYS = [`${YEAR}-11-29`, `${YEAR}-12-06`, `${YEAR}-12-13`, `${YEAR}-12-20`];
export const litCandles = (today) => ADVENT_SUNDAYS.filter((sunday) => today >= sunday).length;

// Preview date for ?day=N: 1-24 is that day of December, 0 is the day before. Anything else is ignored.
export function previewDate(value) {
  if (!/^\d{1,2}$/.test(value ?? '') || Number(value) > 24) return null;
  return Number(value) === 0 ? `${YEAR}-11-30` : doorDate(Number(value));
}

const SUFFIX = [null, 'jén', 'án', 'án', 'én', 'én', 'án', 'én', 'án', 'én', 'én', 'én', 'én', 'án',
  'én', 'én', 'án', 'én', 'án', 'én', 'án', 'én', 'én', 'án', 'én'];
export const onDecember = (day) => `december ${day}-${SUFFIX[day]}`;
