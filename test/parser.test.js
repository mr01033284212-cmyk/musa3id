import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReminder } from '../parser.js';

// ٤ العصر بتوقيت القاهرة، الاثنين ٧ ديسمبر ٢٠٢٦
const NOW = new Date('2026-12-07T14:00:00Z');

function parse(text, now = NOW) {
  return parseReminder(text, { now });
}

test('«فكرني بكرة الساعة ٥» → بكرة ٥ العصر', () => {
  const r = parse('فكرني بكرة الساعة ٥');
  assert.equal(r.title, 'تذكير');
  assert.equal(r.dueLocal, '2026-12-08T17:00');
  assert.equal(r.dueAt, '2026-12-08T15:00:00.000Z');
  assert.equal(r.hasTrigger, true);
});

test('نفس الجملة بأرقام إنجليزي', () => {
  const r = parse('فكرني بكرة الساعة 5');
  assert.equal(r.dueLocal, '2026-12-08T17:00');
});

test('«ذكرني بعد ١٠ دقايق أشرب مية» → بعد ١٠ دقايق', () => {
  const r = parse('ذكرني بعد ١٠ دقايق أشرب مية');
  assert.equal(r.title, 'أشرب مية');
  assert.equal(r.dueAt, '2026-12-07T14:10:00.000Z');
});

test('«نبهني الساعة ٧ الصبح أذاكر رياضة» → بكرة ٧ الصبح', () => {
  const r = parse('نبهني الساعة ٧ الصبح أذاكر رياضة');
  assert.equal(r.title, 'أذاكر رياضة');
  assert.equal(r.dueLocal, '2026-12-08T07:00');
});

test('«فكرني النهاردة الساعة ٩ بالليل أتصل بأمي» → النهاردة ٩ مساءً', () => {
  const r = parse('فكرني النهاردة الساعة ٩ بالليل أتصل بأمي');
  assert.equal(r.title, 'أتصل بأمي');
  assert.equal(r.dueLocal, '2026-12-07T21:00');
});

test('«فكرني يوم الجمعة الساعة ٣ العصر» → الجمعة ٣ العصر', () => {
  const r = parse('فكرني يوم الجمعة الساعة ٣ العصر');
  assert.equal(r.dueLocal, '2026-12-11T15:00');
});

test('«فكرني بعد ساعتين أراجع الكود»', () => {
  const r = parse('فكرني بعد ساعتين أراجع الكود');
  assert.equal(r.title, 'أراجع الكود');
  assert.equal(r.dueLocal, '2026-12-07T18:00');
});

test('«ذكرني بعد يومين» → بعد يومين', () => {
  const r = parse('ذكرني بعد يومين');
  assert.equal(r.dueLocal, '2026-12-09T16:00');
});

test('«نبهني بعد ربع ساعة» → بعد ١٥ دقيقة', () => {
  const r = parse('نبهني بعد ربع ساعة');
  assert.equal(r.dueAt, '2026-12-07T14:15:00.000Z');
});

test('«فكرني بكرة» → ٩ الصبح مع ملاحظة', () => {
  const r = parse('فكرني بكرة');
  assert.equal(r.dueLocal, '2026-12-08T09:00');
  assert.ok(r.note && r.note.includes('٩'));
});

test('«فكرني بكرة الساعة ٥ ونص» → ٥:٣٠', () => {
  const r = parse('فكرني بكرة الساعة ٥ ونص');
  assert.equal(r.dueLocal, '2026-12-08T17:30');
});

test('«فكرني بكرة الساعة 5:30» → ٥:٣٠', () => {
  const r = parse('فكرني بكرة الساعة 5:30');
  assert.equal(r.dueLocal, '2026-12-08T17:30');
});

test('«فكرني الساعة ١٠ بالليل» → النهاردة ١٠ مساءً', () => {
  const r = parse('فكرني الساعة ١٠ بالليل');
  assert.equal(r.dueLocal, '2026-12-07T22:00');
});

test('«فكرني الساعة ٧» من غير صباح/ليل → أقرب وقت جاي', () => {
  const r = parse('فكرني الساعة ٧');
  assert.equal(r.dueLocal, '2026-12-07T19:00');
});

test('كلام من غير وقت ولا تذكير', () => {
  const r = parse('النهاردة الجو حر');
  assert.equal(r.dueAt, null);
  assert.equal(r.hasTrigger, false);
});

test('وقت عدّى النهاردة → بكرة', () => {
  const r = parse('فكرني الساعة ١٠ الصبح', new Date('2026-12-07T12:00:00Z'));
  assert.equal(r.dueLocal, '2026-12-08T10:00');
});
