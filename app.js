import { parseReminder } from './parser.js';
import { humanDue, humanNow, relativeDue, localToIso } from './format.js';
import {
  addMessage,
  addReminder,
  deleteReminder,
  listMessages,
  listReminders,
  updateReminder,
} from './db.js';

const el = {
  messages: document.getElementById('messages'),
  form: document.getElementById('chat-form'),
  input: document.getElementById('chat-input'),
  send: document.getElementById('send-btn'),
  reminders: document.getElementById('reminders'),
  count: document.getElementById('count'),
  now: document.getElementById('now'),
  toast: document.getElementById('toast'),
  examples: document.getElementById('examples'),
  install: document.getElementById('install-btn'),
  netPill: document.getElementById('net-pill'),
};

const state = { reminders: [], messages: [] };
let busy = false;
let installPrompt = null;

function toast(text) {
  el.toast.textContent = text;
  el.toast.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.toast.classList.remove('show'), 2800);
}

function isoNow() {
  return new Date().toISOString();
}

function replyFor(parsed) {
  if (parsed.dueAt) {
    const when = `${humanDue(parsed.dueAt)} (${relativeDue(parsed.dueAt)})`;
    const extra = parsed.note ? ` ${parsed.note}` : '';
    return `تمام، سجلت التذكير: «${parsed.title}» — ${when}.${extra}`;
  }
  return `سجلت «${parsed.title}» بس من غير وقت. اكتب الوقت في نفس الرسالة زي: «فكرني بكرة الساعة ٥ ${parsed.title}» وأنا أظبطه.`;
}

function sortReminders(rows) {
  return rows.slice().sort((a, b) => {
    if (a.status !== b.status) return a.status === 'done' ? 1 : -1;
    if (!a.dueAt && !b.dueAt) return a.id - b.id;
    if (!a.dueAt) return 1;
    if (!b.dueAt) return -1;
    if (a.dueAt === b.dueAt) return a.id - b.id;
    return a.dueAt < b.dueAt ? -1 : 1;
  });
}

function timeOfDay(iso) {
  if (!iso) return '';
  return new Intl.DateTimeFormat('ar-EG', { hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
}

function renderMessages() {
  el.messages.innerHTML = '';
  if (!state.messages.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'لسه مفيش رسائل. اكتب أول تذكير تحت.';
    el.messages.append(empty);
    return;
  }
  for (const m of state.messages) {
    const bubble = document.createElement('div');
    bubble.className = `bubble ${m.role}`;
    bubble.textContent = m.text;
    const time = document.createElement('span');
    time.className = 'time';
    time.textContent = timeOfDay(m.createdAt);
    bubble.append(time);
    el.messages.append(bubble);
  }
  el.messages.scrollTop = el.messages.scrollHeight;
}

function reminderCard(r) {
  const overdue = r.status === 'pending' && r.dueAt && new Date(r.dueAt).getTime() < Date.now();
  const card = document.createElement('article');
  card.className = 'reminder' + (r.status === 'done' ? ' done' : '') + (overdue ? ' overdue' : '');

  const title = document.createElement('div');
  title.className = 'title';
  title.textContent = r.title;
  card.append(title);

  const when = document.createElement('div');
  when.className = 'when';
  if (r.dueAt) {
    const date = document.createElement('span');
    date.className = 'date';
    date.textContent = humanDue(r.dueAt);
    const rel = document.createElement('span');
    rel.className = 'badge' + (overdue ? '' : ' none');
    rel.textContent = overdue ? 'فات وقته' : relativeDue(r.dueAt);
    when.append(date, rel);
  } else {
    const none = document.createElement('span');
    none.className = 'badge none';
    none.textContent = 'من غير وقت';
    when.append(none);
  }
  card.append(when);

  const actions = document.createElement('div');
  actions.className = 'actions';

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.textContent = r.status === 'pending' ? 'تم' : 'رجّعه';
  toggle.addEventListener('click', () => run(() => updateReminder(r.id, {
    status: r.status === 'pending' ? 'done' : 'pending',
    doneAt: r.status === 'pending' ? isoNow() : null,
  })));
  actions.append(toggle);

  const editToggle = document.createElement('button');
  editToggle.type = 'button';
  editToggle.textContent = 'عدّل الوقت';
  actions.append(editToggle);

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'danger';
  del.textContent = 'حذف';
  del.addEventListener('click', () => run(() => deleteReminder(r.id)));
  actions.append(del);

  card.append(actions);

  const editRow = document.createElement('div');
  editRow.className = 'edit-row hidden';
  const input = document.createElement('input');
  input.type = 'datetime-local';
  input.lang = 'ar-EG';
  input.value = r.dueLocal || '';
  const save = document.createElement('button');
  save.type = 'button';
  save.textContent = 'احفظ الوقت';
  save.addEventListener('click', () => {
    const iso = localToIso(input.value);
    if (!iso) return toast('اختار وقت صحيح الأول.');
    run(() => updateReminder(r.id, { dueAt: iso, dueLocal: input.value.slice(0, 16) }));
  });
  editRow.append(input, save);
  card.append(editRow);
  editToggle.addEventListener('click', () => editRow.classList.toggle('hidden'));

  return card;
}

function renderReminders() {
  el.reminders.innerHTML = '';
  const pending = state.reminders.filter((r) => r.status === 'pending');
  const done = state.reminders.filter((r) => r.status === 'done');
  el.count.textContent = String(pending.length);

  if (!state.reminders.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'مفيش تذكيرات لسه.';
    el.reminders.append(empty);
    return;
  }
  if (pending.length) {
    const head = document.createElement('div');
    head.className = 'group-title';
    head.textContent = 'مستنية';
    el.reminders.append(head);
    pending.forEach((r) => el.reminders.append(reminderCard(r)));
  }
  if (done.length) {
    const head = document.createElement('div');
    head.className = 'group-title';
    head.textContent = 'خلصت';
    el.reminders.append(head);
    done.forEach((r) => el.reminders.append(reminderCard(r)));
  }
}

function render() {
  renderMessages();
  renderReminders();
  el.now.textContent = humanNow();
}

async function refresh() {
  const [reminders, messages] = await Promise.all([listReminders(), listMessages()]);
  state.reminders = sortReminders(reminders);
  state.messages = messages;
  render();
}

async function run(action) {
  try {
    await action();
    await refresh();
  } catch (error) {
    toast(error.message || 'حصلت مشكلة.');
  }
}

async function send(text) {
  const parsed = parseReminder(text);
  await addMessage({ role: 'user', text, createdAt: isoNow() });

  if (parsed.hasTrigger || parsed.dueAt) {
    await addReminder({
      title: parsed.title,
      rawText: parsed.raw,
      dueAt: parsed.dueAt,
      dueLocal: parsed.dueLocal,
      status: 'pending',
      createdAt: isoNow(),
      doneAt: null,
    });
    await addMessage({ role: 'assistant', text: replyFor(parsed), createdAt: isoNow() });
  } else {
    await addMessage({
      role: 'assistant',
      text: 'محتاج أعرف أعمل إيه. اكتب زي: «فكرني بكرة الساعة ٥ أشرب مية» أو «ذكرني بعد ١٠ دقايق أتصل بأمي».',
      createdAt: isoNow(),
    });
  }
  await refresh();
}

el.form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const text = el.input.value.trim();
  if (!text || busy) return;
  busy = true;
  el.send.disabled = true;
  try {
    await send(text);
    el.input.value = '';
    el.input.focus();
  } catch (error) {
    toast(error.message || 'مشكلة في الحفظ.');
  } finally {
    busy = false;
    el.send.disabled = false;
  }
});

el.examples.addEventListener('click', (event) => {
  const chip = event.target.closest('.chip');
  if (!chip) return;
  el.input.value = chip.dataset.text || '';
  el.input.focus();
});

function updateNetwork() {
  const offline = navigator.onLine === false;
  el.netPill.classList.toggle('hidden', !offline);
}
window.addEventListener('online', updateNetwork);
window.addEventListener('offline', updateNetwork);
updateNetwork();

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  el.install.classList.remove('hidden');
});

el.install.addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  el.install.classList.add('hidden');
});

window.addEventListener('appinstalled', () => {
  el.install.classList.add('hidden');
  toast('اتثبّت على الشاشة. افتحه من الأيقونة.');
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((error) => {
      console.warn('service worker failed', error);
    });
  });
}

refresh().catch((error) => toast(error.message || 'مش قادر أقرا البيانات.'));
setInterval(render, 30000);
