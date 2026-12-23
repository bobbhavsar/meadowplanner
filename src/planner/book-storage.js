// Meadow Planner — local storage for uploaded book PDFs.
// Large PDFs do not fit in localStorage, so the files live in IndexedDB.
// The planner state keeps only small metadata (file name, size, page count).

const DB_NAME = 'meadow_books';
const DB_VERSION = 1;
const STORE = 'pdfs';

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Book storage is not available in this browser.'));
      return;
    }
    let req;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (err) {
      reject(err);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open book storage.'));
    req.onblocked = () => reject(new Error('Book storage is blocked by another tab.'));
  }).catch((err) => {
    dbPromise = null;
    throw err;
  });
  return dbPromise;
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Book storage error.'));
    tx.onabort = () => reject(tx.error || new Error('Book storage was aborted.'));
  });
}

function requestResult(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Book storage error.'));
  });
}

let persistAsked = false;
async function askPersistentStorage() {
  if (persistAsked) return;
  persistAsked = true;
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      await navigator.storage.persist();
    }
  } catch { /* optional */ }
}

/** Throw a QuotaExceededError-like error early when a PDF clearly will not fit. */
export async function ensurePdfRoom(bytes) {
  const size = Number(bytes) || 0;
  if (!size) return;
  try {
    if (!navigator.storage || typeof navigator.storage.estimate !== 'function') return;
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    if (quota > 0 && size > Math.max(0, quota - usage)) {
      const err = new Error('Not enough storage space for this PDF.');
      err.name = 'QuotaExceededError';
      throw err;
    }
  } catch (err) {
    if (err && err.name === 'QuotaExceededError') throw err;
  }
}

/** Save a PDF file (Blob) for one book. Overwrites an earlier file for the same book. */
export async function saveBookPdf(id, file) {
  if (!id || !file) throw new Error('Missing book or file.');
  askPersistentStorage();
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).put({
    id,
    blob: file,
    name: file.name || 'book.pdf',
    size: Number(file.size) || 0,
    type: file.type || 'application/pdf',
    addedAt: Date.now()
  });
  await txDone(tx);
}

/** Read the stored record for one book: { id, blob, name, size, type } or null. */
export async function getBookPdf(id) {
  if (!id) return null;
  const db = await openDb();
  const tx = db.transaction(STORE, 'readonly');
  const result = await requestResult(tx.objectStore(STORE).get(id));
  return result || null;
}

/** Remove the stored PDF for one book. */
export async function deleteBookPdf(id) {
  if (!id) return;
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).delete(id);
  await txDone(tx);
}

/** Remove every stored PDF (used by Start fresh / Restore sample). */
export async function clearBookPdfs() {
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).clear();
  await txDone(tx);
}

/** Delete stored PDFs that are not linked to any book in the planner state. */
export async function pruneBookPdfs(keepIds) {
  const keep = keepIds instanceof Set ? keepIds : new Set(keepIds || []);
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const keys = await requestResult(store.getAllKeys());
  for (const key of keys) {
    if (!keep.has(key)) store.delete(key);
  }
  await txDone(tx);
}
