export interface CustomAudioRecord {
  name: string;
  blob: Blob;
  updatedAt: number;
}

const DB_NAME = 'karayip_audio_db';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';
const LEGENDARY_TRACK_KEY = 'legendary_battle';

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB desteklenmiyor'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB açılamadı'));
  });
}

export async function saveCustomBossTrack(file: File): Promise<CustomAudioRecord> {
  const record: CustomAudioRecord = {
    name: file.name || 'ozel_savas_muzigi.mp3',
    blob: file,
    updatedAt: Date.now(),
  };
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record, LEGENDARY_TRACK_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Müzik kaydedilemedi'));
      tx.onabort = () => reject(tx.error ?? new Error('Müzik kaydı iptal edildi'));
    });
    db.close();
  } catch {
    // Graceful fallback in private browsing / quota restricted modes: still return record for current session
  }
  return record;
}

export async function loadCustomBossTrack(): Promise<CustomAudioRecord | null> {
  try {
    const db = await openAudioDb();
    const result = await new Promise<CustomAudioRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(LEGENDARY_TRACK_KEY);
      req.onsuccess = () => {
        const val = req.result as CustomAudioRecord | undefined;
        if (val && val.blob instanceof Blob && val.name) {
          resolve(val);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => reject(req.error ?? new Error('Müzik okunamadı'));
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function clearCustomBossTrack(): Promise<void> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(LEGENDARY_TRACK_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Müzik silinemedi'));
    });
    db.close();
  } catch {
    // Ignore storage errors gracefully
  }
}
