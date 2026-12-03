import type { VfsNode } from './vfs';

const DB_NAME = 'ubuntu_mobile_vfs_db';
const STORE_NAME = 'vfs';
const ROOT_KEY = 'root';

function openVfsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export async function loadVfsFromIndexedDb(): Promise<VfsNode | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openVfsDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(ROOT_KEY);
      req.onsuccess = () => {
        const val = req.result as VfsNode | undefined;
        resolve(val && val.type === 'dir' && val.children ? val : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveVfsToIndexedDb(vfs: VfsNode): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openVfsDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(vfs, ROOT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // silencia falhas em ambientes sem suporte
  }
}
