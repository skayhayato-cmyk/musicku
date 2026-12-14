// The user's own photo or short video for a song, kept in this browser only

const DB = 'nexamusic-live';
const STORE = 'media';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const liveMedia = {
  get: (songId: string) => run<Blob | undefined>('readonly', (s) => s.get(songId)),
  set: (songId: string, file: Blob) => run('readwrite', (s) => s.put(file, songId)),
  remove: (songId: string) => run('readwrite', (s) => s.delete(songId)),
};
