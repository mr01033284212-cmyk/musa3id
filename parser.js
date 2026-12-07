/**
 * محلّل التذكيرات العربية (مصري).
 * بياخد جملة زي «فكرني بكرة الساعة ٥ أشرب مية»
 * ويرجّع: العنوان + وقت التذكير + تفاصيل عن اللي اتفسّر.
 *
 * ملاحظة: كل الحسابات بتتعمل بتوقيت القاهرة (أو APP_TZ)،
 * مش بتوقيت الجهاز، عشان النتيجة تبقى واحدة على أي جهاز.
 */

// في المتصفح مفيش process، فبنستخدم القاهرة افتراضيًا ونسيب الخيار للاختبارات في Node.
const TZ = (typeof process !== 'undefined' && process.env && process.env.APP_TZ) || 'Africa/Cairo';

const AR_DIGITS = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

const DIACRITICS = /[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/;
const PUNCT = /[،,؛;!?؟«»"“”'’]/;

const DAY_MS = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// تطبيع النص
// ---------------------------------------------------------------------------

/**
 * بيرجّع نسخة مطبَّعة من النص (من غير تشكيل، أرقام لاتينية، همزات موحّدة)
 * + خريطة بتربط كل حرف في النسخة المطبَّعة بمكانه في النص الأصلي،
 * عشان نقدر نشيل الأجزاء اللي اتفسّرت من النص الأصلي من غير ما نضيّع همزاته.
 */
function normalizeWithMap(input) {
  const raw = String(input == null ? '' : input);
  let text = '';
  const map = [];
  for (let i = 0; i < raw.length; i += 1) {
    let ch = raw[i];
    if (DIACRITICS.test(ch)) continue;
    if (AR_DIGITS[ch]) ch = AR_DIGITS[ch];
    if (ch === 'إ' || ch === 'أ' || ch === 'آ' || ch === 'ٱ') ch = 'ا';
    else if (ch === 'ى' || ch === 'ئ') ch = 'ي';
    else if (ch === 'ؤ') ch = 'و';
    if (PUNCT.test(ch)) ch = ' ';
    if (ch === ' ' && (text.length === 0 || text.endsWith(' '))) continue;
    text += ch;
    map.push(i);
  }
  while (text.endsWith(' ')) {
    text = text.slice(0, -1);
    map.pop();
  }
  return { text, map };
}

function normalize(input) {
  return normalizeWithMap(input).text;
}

function toLatinDigits(value) {
  return String(value == null ? '' : value).replace(/[٠-٩۰-۹]/g, (d) => AR_DIGITS[d] || d);
}

// ---------------------------------------------------------------------------
// التوقيت
// ---------------------------------------------------------------------------

function tzParts(date, tz = TZ) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false,
  });
  const out = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== 'literal') out[part.type] = part.value;
  }
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    hour: Number(out.hour) % 24,
    minute: Number(out.minute),
    second: Number(out.second),
  };
}

function tzOffsetMs(date, tz = TZ) {
  const p = tzParts(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const ms = date.getTime();
  return asUtc - (ms - (ms % 1000));
}

/** بيحوّل وقت الساعة الحقيقي في توقيت معيّن للحظة UTC. */
function zonedToUtc(year, month, day, hour, minute, tz = TZ) {
  const target = Date.UTC(year, month - 1, day, hour, minute, 0);
  let guess = target;
  for (let i = 0; i < 3; i += 1) {
    const offset = tzOffsetMs(new Date(guess), tz);
    const next = target - offset;
    if (next === guess) break;
    guess = next;
  }
  return new Date(guess);
}

function addDays(date, n) {
  const t = new Date(Date.UTC(date.year, date.month - 1, date.day) + n * DAY_MS);
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() };
}

function weekdayIndex(date) {
  return new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
}

function compareDay(a, b) {
  return (a.year - b.year) || (a.month - b.month) || (a.day - b.day);
}

// ---------------------------------------------------------------------------
// الكلمات والأرقام
// ---------------------------------------------------------------------------

const WORD_NUM = {
  'واحد': 1, 'واحدة': 1, 'واحده': 1,
  'اتنين': 2, 'اثنين': 2, 'تنين': 2,
  'تلاتة': 3, 'تلاته': 3, 'ثلاثة': 3, 'ثلاثه': 3,
  'اربعة': 4, 'اربعه': 4,
  'خمسة': 5, 'خمسه': 5,
  'ستة': 6, 'سته': 6,
  'سبعة': 7, 'سبعه': 7,
  'تمانية': 8, 'تمانيه': 8, 'ثمانية': 8, 'ثمانيه': 8,
  'تسعة': 9, 'تسعه': 9,
  'عشرة': 10, 'عشره': 10,
  'حداشر': 11, 'احدعشر': 11,
  'اتناشر': 12, 'اثناعشر': 12,
};

const NUM_WORDS = Object.keys(WORD_NUM).join('|');

const WEEKDAY_INDEX = {
  'الاحد': 0,
  'الاتنين': 1, 'الاثنين': 1,
  'التلات': 2, 'الثلاث': 2, 'الثلاثاء': 2,
  'الاربع': 3, 'الاربعاء': 3,
  'الخميس': 4,
  'الجمعة': 5, 'الجمعه': 5,
  'السبت': 6,
};

const TRIGGER_RE = /(فكرني|ذكرني|افتكرني|نبهني)/;

const PERIOD_WORDS = 'الصبح|بالصبح|صباحا|الفجر|قبل الظهر|بعد الظهر|الضهر|الظهر|العصر|بالعصر|المغرب|بالليل|الليل|العشا|مساء';

const DURATION_RE = new RegExp(
  'بعد\\s*(?:(' + '\\d{1,3}|نص|نصف|ربع|' + NUM_WORDS + ')' + '\\s*)?'
  + '(دقيق[ةه]|دقايق|دقائق|ساعتين|ساع[ةه]|ساعات|يومين|يوم|ايام|اسبوع)\\s*(ونص|ونصف)?',
);

const CLOCK_RE = /الساع[ةه]\s*(\d{1,2})(?:\s*:\s*(\d{1,2}))?/;
const CLOCK_WORD_RE = new RegExp('الساع[ةه]\\s*(' + NUM_WORDS + ')');
const COLON_RE = /(\d{1,2})\s*:\s*(\d{1,2})/;
const HOUR_PERIOD_RE = new RegExp('(\\d{1,2})\\s*(?:' + PERIOD_WORDS + '|(?:ص|م)(?![ء-ي]))');
const WORD_PERIOD_RE = new RegExp('(' + NUM_WORDS + ')\\s*(?:' + PERIOD_WORDS + '|(?:ص|م)(?![ء-ي]))');

const AM_RE = /(الصبح|بالصبح|صباحا|الفجر|قبل الظهر)/;
const PM_RE = /(بالليل|الليل|العشا|مساء|العصر|بالعصر|الضهر|الظهر|المغرب)/;
const AM_LETTER_RE = /(?:^|\s)ص(?=\s|$)/;
const PM_LETTER_RE = /(?:^|\s)م(?=\s|$)/;

function numFromToken(token) {
  if (token == null) return null;
  const t = String(token).trim();
  if (t === '') return null;
  if (/^\d+$/.test(t)) return Number(t);
  if (t === 'نص' || t === 'نصف') return 0.5;
  if (t === 'ربع') return 0.25;
  if (WORD_NUM[t] != null) return WORD_NUM[t];
  return null;
}

function durationToMinutes(numToken, unit, extra) {
  if (!unit) return null;
  const n = numToken == null ? null : numFromToken(numToken);
  if (numToken != null && n == null) return null;
  let amount;
  if (unit === 'ساعتين') amount = 120;
  else if (unit === 'يومين') amount = 2 * 1440;
  else if (unit === 'دقيق' || unit === 'دقيقة' || unit === 'دقيقه' || unit === 'دقايق' || unit === 'دقائق') amount = n == null ? 10 : n;
  else if (unit === 'ساعة' || unit === 'ساعه') amount = (n == null ? 1 : n) * 60;
  else if (unit === 'ساعات') amount = (n == null ? 2 : n) * 60;
  else if (unit === 'يوم') amount = (n == null ? 1 : n) * 1440;
  else if (unit === 'ايام') amount = (n == null ? 2 : n) * 1440;
  else if (unit === 'اسبوع') amount = (n == null ? 1 : n) * 7 * 1440;
  else return null;
  if (extra) amount += 30;
  return Math.round(amount);
}

// ---------------------------------------------------------------------------
// التنظيف
// ---------------------------------------------------------------------------

const LEAD_STOPWORDS = /^(?:و|ثم|كمان|بعد|في|ف|يوم|الساع[ةه]|ان|انى|اني|انه|انها|انك|إن|إني|إنى|على|علي|عشان|علشان|من|عند|لو|سمحت|وشوية|وشويه|من فضلك|بليز|please)(?:[\s،,]+|$)/u;
const TRAIL_STOPWORDS = /[\s،,]+(?:لو سمحت|من فضلك|بليز|please|بسرعة|حالا|دلوقتي|كده)$/u;

function cleanTitle(title) {
  let out = title.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 5; i += 1) {
    const next = out.replace(LEAD_STOPWORDS, '').trim();
    if (next === out) break;
    out = next;
  }
  for (let i = 0; i < 3; i += 1) {
    const next = out.replace(TRAIL_STOPWORDS, '').trim();
    if (next === out) break;
    out = next;
  }
  out = out.replace(/^[\s\-–—:،,]+/, '').replace(/[\s\-–—:،,]+$/, '').trim();
  return out;
}

function removeSpans(raw, map, spans) {
  if (!spans.length) return raw;
  const del = new Array(raw.length).fill(false);
  for (const [start, end] of spans) {
    if (end <= start) continue;
    const from = map[start];
    const to = map[Math.min(end, map.length) - 1];
    if (from == null || to == null) continue;
    for (let i = from; i <= to; i += 1) del[i] = true;
  }
  let out = '';
  for (let i = 0; i < raw.length; i += 1) if (!del[i]) out += raw[i];
  return out;
}

// ---------------------------------------------------------------------------
// التحليل
// ---------------------------------------------------------------------------

function findPeriod(text) {
  let m = AM_RE.exec(text);
  if (m) return { period: 'am', match: m };
  m = PM_RE.exec(text);
  if (m) return { period: 'pm', match: m };
  m = AM_LETTER_RE.exec(text);
  if (m) return { period: 'am', match: m };
  m = PM_LETTER_RE.exec(text);
  if (m) return { period: 'pm', match: m };
  return null;
}

function detectDate(text, today, take) {
  let m = take(/بعد\s*بكره?/);
  if (m) return { date: addDays(today, 2), label: 'بعد بكرة', future: true };

  m = take(/(النهارده|النهاردة|اليوم|دلوقتي|الان|حالا)/);
  if (m) return { date: today, label: 'النهاردة', future: false };

  m = take(/(بكره|بكرة|غدا)/);
  if (m) return { date: addDays(today, 1), label: 'بكرة', future: true };

  m = take(/(الاسبوع الجاي|الاسبوع القادم)/);
  if (m) return { date: addDays(today, 7), label: 'الأسبوع الجاي', future: true };

  m = take(/(?:يوم\s*)?(الثلاثاء|الثلاث|التلات|الاربعاء|الاربع|الجمعة|الجمعه|الاتنين|الاثنين|الاحد|الخميس|السبت)/);
  if (m) {
    const idx = WEEKDAY_INDEX[m[1]];
    let delta = (idx - weekdayIndex(today) + 7) % 7;
    if (delta === 0) delta = 7;
    return { date: addDays(today, delta), label: m[1], future: true };
  }
  return null;
}

function candidatesFor(hour, period, day, today) {
  if (period === 'pm') return [((hour % 12) + 12)];
  if (period === 'am') return [hour % 12];
  if (hour >= 12) return [hour];
  // ساعة غامضة (1..11): لو اليوم جاي، نفترض بعد الضهر. لو النهاردة، أقرب وقت جاي.
  if (compareDay(day, today) > 0) return [hour + 12];
  return [hour, hour + 12];
}

/**
 * @param {string} input نص المستخدم
 * @param {{now?: Date|string, timeZone?: string}} [options]
 */
function parseReminder(input, options = {}) {
  const now = options.now ? new Date(options.now) : new Date();
  const tz = options.timeZone || TZ;
  const raw = String(input == null ? '' : input).trim();
  const { text, map } = normalizeWithMap(raw);

  const spans = [];
  const take = (re) => {
    const m = re.exec(text);
    if (!m) return null;
    spans.push([m.index, m.index + m[0].length]);
    return m;
  };

  const hasTrigger = TRIGGER_RE.test(text);
  if (hasTrigger) take(TRIGGER_RE);

  const nowP = tzParts(now, tz);
  const today = { year: nowP.year, month: nowP.month, day: nowP.day };

  // ١) مدة نسبية: «بعد ١٠ دقايق»
  const durMatch = take(DURATION_RE);
  const durationMinutes = durMatch ? durationToMinutes(durMatch[1], durMatch[2], durMatch[3]) : null;

  // ٢) يوم محدد: بكرة / الجمعة / النهاردة
  let dateInfo = null;
  if (durationMinutes == null) dateInfo = detectDate(text, today, take);

  // ٣) ساعة محددة
  let hour = null;
  let minute = 0;
  let clockMatch = take(CLOCK_RE);
  if (clockMatch) {
    hour = Number(clockMatch[1]);
    if (clockMatch[2] != null) minute = Number(clockMatch[2]);
  } else {
    clockMatch = take(CLOCK_WORD_RE);
    if (clockMatch) hour = WORD_NUM[clockMatch[1]];
    else {
      clockMatch = take(COLON_RE);
      if (clockMatch) {
        hour = Number(clockMatch[1]);
        minute = Number(clockMatch[2]);
      } else {
        clockMatch = take(HOUR_PERIOD_RE);
        if (clockMatch) hour = Number(clockMatch[1]);
        else {
          clockMatch = take(WORD_PERIOD_RE);
          if (clockMatch) hour = WORD_NUM[clockMatch[1]];
        }
      }
    }
  }

  // ٤) نص/ربع/إلا
  let modMinutes = 0;
  if (hour != null) {
    if (take(/(?:و)?\s*الا\s*ربع/)) modMinutes -= 15;
    else if (take(/(?:و)?\s*الا\s*(?:تلت|ثلث)/)) modMinutes -= 20;
    else if (take(/(?:و)?\s*(?:الربع|ربع)/)) modMinutes += 15;
    else if (take(/(?:و)?\s*(?:نص|نصف)/)) modMinutes += 30;
    else if (take(/(?:و)?\s*(?:تلت|ثلث)/)) modMinutes += 20;
  }

  // ٥) صباح/مساء
  let period = null;
  const periodHit = findPeriod(text);
  if (periodHit) {
    period = periodHit.period;
    spans.push([periodHit.match.index, periodHit.match.index + periodHit.match[0].length]);
  }

  // ٦) التركيب
  let dueAt = null;
  let hasTime = false;
  let note = null;

  if (durationMinutes != null && durationMinutes > 0) {
    dueAt = new Date(now.getTime() + durationMinutes * 60000);
    hasTime = true;
  } else if (hour != null && hour >= 0 && hour <= 23) {
    const day = dateInfo ? dateInfo.date : today;
    const candidates = candidatesFor(hour, period, day, today);
    const wanted = minute + modMinutes;
    let picked = null;
    for (const cand of candidates) {
      const t = zonedToUtc(day.year, day.month, day.day, cand, wanted, tz);
      if (t.getTime() > now.getTime() + 1000) { picked = t; break; }
    }
    if (!picked) {
      const next = addDays(day, 1);
      picked = zonedToUtc(next.year, next.month, next.day, candidates[0], wanted, tz);
    }
    dueAt = picked;
    hasTime = true;
  } else if (dateInfo && hasTrigger) {
    let day = dateInfo.date;
    let t = zonedToUtc(day.year, day.month, day.day, 9, 0, tz);
    if (!dateInfo.future && t.getTime() <= now.getTime()) {
      day = addDays(day, 1);
      t = zonedToUtc(day.year, day.month, day.day, 9, 0, tz);
    }
    dueAt = t;
    note = 'مفيش ساعة محددة، حطيت ٩ الصبح.';
  }

  const leftover = removeSpans(raw, map, spans);
  const title = cleanTitle(leftover) || 'تذكير';

  let dueLocal = null;
  if (dueAt) {
    const p = tzParts(dueAt, tz);
    const pad = (n) => String(n).padStart(2, '0');
    dueLocal = `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
  }

  return {
    raw,
    normalized: text,
    title,
    hasTrigger,
    dueAt: dueAt ? dueAt.toISOString() : null,
    dueLocal,
    hasTime,
    hasDate: Boolean(dateInfo) || hasTime,
    dateLabel: dateInfo ? dateInfo.label : null,
    period,
    note,
    timeZone: tz,
  };
}

export {
  TZ,
  parseReminder,
  normalize,
  normalizeWithMap,
  toLatinDigits,
  tzParts,
  tzOffsetMs,
  zonedToUtc,
  addDays,
  weekdayIndex,
};
