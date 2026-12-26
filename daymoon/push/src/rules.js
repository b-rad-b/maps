// Input checks for the push service (no Workers APIs, so Node tests can import them).
const PUSH_HOSTS = [/^web\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /\.push\.apple\.com$/];
const MAX_ITEMS = 200;
export const LATE_MS = 2 * 3600 * 1000;
export const okId = (d) => typeof d === 'string' && /^[0-9a-f-]{32,40}$/i.test(d);
export function validSub(sub) {
  try { const u = new URL(sub.endpoint); return u.protocol === 'https:' && PUSH_HOSTS.some((re) => re.test(u.hostname)) && typeof sub.keys.p256dh === 'string' && typeof sub.keys.auth === 'string'; } catch (e) { return false; }
}
export function cleanItems(items, now) {
  if (!Array.isArray(items)) return [];
  return items.filter((i) => i && Number.isFinite(i.t) && i.t > now - LATE_MS && i.t < now + 40 * 86400000 && typeof i.title === 'string')
    .map((i) => ({ t: Math.round(i.t), title: i.title.slice(0, 80), body: String(i.body || '').slice(0, 200), tag: String(i.tag || 'daymoon').slice(0, 40) }))
    .sort((a, b) => a.t - b.t).slice(0, MAX_ITEMS);
}
