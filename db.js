/**
 * التخزين على الجهاز نفسه: IndexedDB.
 * مفيش سيرفر، مفيش حساب، البيانات بتفضل في المتصفح على الموبايل.
 */

const DB_NAME = 'musa3id';
const DB_VERSION = 1;

let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('reminders')) {
        const store = db.createObjectStore('reminders', { keyPath: 'id', autoIncrement: true });
        store.createIndex('dueAt', 'dueAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('messages')) {
        db.createObjectStore('messages', { keyPath: 'id', autoIncrement: true });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('مش قادر أفتح قاعدة البيانات.'));
    request.onblocked = () => reject(new Error('قاعدة البيانات مفتوحة في تاب تاني. اقفل التابات التانية وجرب.'));
  });
  return dbPromise;
}

export async function listReminders() {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = db.transaction('reminders', 'readonly').objectStore('reminders').getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

export async function addReminder(data) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = db.transaction('reminders', 'readwrite').objectStore('reminders').add(data);
    request.onsuccess = () => resolve({ ...data, id: request.result });
    request.onerror = () => reject(request.error);
  });
}

export async function updateReminder(id, patch) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('reminders', 'readwrite');
    const store = tx.objectStore('reminders');
    let updated = null;
    const get = store.get(id);
    get.onsuccess = () => {
      if (!get.result) return;
      updated = { ...get.result, ...patch, id };
      store.put(updated);
    };
    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function deleteReminder(id) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = db.transaction('reminders', 'readwrite').objectStore('reminders').delete(id);
    request.onsuccess = () => resolve(id);
    request.onerror = () => reject(request.error);
  });
}

export async function listMessages() {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = db.transaction('messages', 'readonly').objectStore('messages').getAll();
    request.onsuccess = () => resolve((request.result || []).sort((a, b) => a.id - b.id));
    request.onerror = () => reject(request.error);
  });
}

export async function addMessage(data) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = db.transaction('messages', 'readwrite').objectStore('messages').add(data);
    request.onsuccess = () => resolve({ ...data, id: request.result });
    request.onerror = () => reject(request.error);
  });
}
