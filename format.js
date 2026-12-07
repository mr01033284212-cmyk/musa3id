import { TZ, tzParts, zonedToUtc } from './parser.js';

const pad = (n) => String(n).padStart(2, '0');

/** ISO UTC → "YYYY-MM-DDTHH:mm" بتوقيت المكان المطلوب (يفيد input datetime-local). */
function dueLocalFromIso(iso, tz = TZ) {
  if (!iso) return null;
  const p = tzParts(new Date(iso), tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** "YYYY-MM-DDTHH:mm" بتوقيت المكان → ISO UTC. بيرجّع null لو الصيغة غلط. */
function localToIso(local, tz = TZ) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(String(local || ''));
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  return zonedToUtc(y, mo, d, h, mi, tz).toISOString();
}

/** وقت مقروء بالعربي: «الثلاثاء ٨ ديسمبر، ٥:٠٠ م» */
function humanDue(iso, tz = TZ) {
  if (!iso) return null;
  return new Intl.DateTimeFormat('ar-EG', {
    timeZone: tz,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
}

/** وقت مقروء مختصر للساعة الحالية. */
function humanNow(now = new Date(), tz = TZ) {
  return new Intl.DateTimeFormat('ar-EG', {
    timeZone: tz,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
  }).format(now);
}

function arabicCount(n, forms) {
  if (n === 1) return forms.one;
  if (n === 2) return forms.two;
  if (n >= 3 && n <= 10) return `${n} ${forms.few}`;
  return `${n} ${forms.many}`;
}

/** «بعد ١٠ دقايق» / «فات ساعتين» */
function relativeDue(iso, now = new Date()) {
  if (!iso) return null;
  const diff = new Date(iso).getTime() - now.getTime();
  const ahead = diff >= 0;
  const mins = Math.round(Math.abs(diff) / 60000);
  let amount;
  if (mins < 60) amount = arabicCount(Math.max(mins, 0), { one: 'دقيقة', two: 'دقيقتين', few: 'دقايق', many: 'دقيقة' });
  else if (mins < 60 * 24) amount = arabicCount(Math.round(mins / 60), { one: 'ساعة', two: 'ساعتين', few: 'ساعات', many: 'ساعة' });
  else amount = arabicCount(Math.round(mins / 1440), { one: 'يوم', two: 'يومين', few: 'أيام', many: 'يوم' });
  return ahead ? `بعد ${amount}` : `فات ${amount}`;
}

export { dueLocalFromIso, localToIso, humanDue, humanNow, relativeDue };
