const DATABASE_NAME = "certichain-files";
const STORE_NAME = "files";
const STORAGE_ERROR =
  "Penyimpanan file browser penuh atau tidak tersedia. Periksa ruang penyimpanan dan izin browser, lalu coba lagi.";

export interface StoredCertificateFile {
  hash: string;
  blob: Blob;
  name: string;
  type: string;
  size: number;
}

function openDatabase(): Promise<IDBDatabase> {
  try {
    if (!("indexedDB" in globalThis)) {
      throw new Error(STORAGE_ERROR);
    }

    return new Promise((resolve, reject) => {
      const request = globalThis.indexedDB.open(DATABASE_NAME, 1);
      request.onupgradeneeded = () => {
        try {
          const database = request.result;
          if (!database.objectStoreNames.contains(STORE_NAME)) {
            database.createObjectStore(STORE_NAME, { keyPath: "hash" });
          }
        } catch {
          reject(new Error(STORAGE_ERROR));
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error(STORAGE_ERROR));
      request.onblocked = () => reject(new Error(STORAGE_ERROR));
    });
  } catch {
    return Promise.reject(new Error(STORAGE_ERROR));
  }
}

export async function saveCertificateFile(file: StoredCertificateFile): Promise<void> {
  let database: IDBDatabase | undefined;
  try {
    const db = await openDatabase();
    database = db;
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readwrite");
      transaction.objectStore(STORE_NAME).put(file);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error(STORAGE_ERROR));
      transaction.onabort = () => reject(transaction.error ?? new Error(STORAGE_ERROR));
    });
  } catch {
    throw new Error(STORAGE_ERROR);
  } finally {
    database?.close();
  }
}

export async function getCertificateFile(hash: string): Promise<StoredCertificateFile | null> {
  let database: IDBDatabase | undefined;
  try {
    const db = await openDatabase();
    database = db;
    return await new Promise<StoredCertificateFile | null>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readonly");
      const request = transaction.objectStore(STORE_NAME).get(hash);
      let storedFile: StoredCertificateFile | null = null;
      request.onsuccess = () => {
        storedFile = (request.result as StoredCertificateFile | undefined) ?? null;
      };
      request.onerror = () => reject(request.error ?? new Error(STORAGE_ERROR));
      transaction.onerror = () => reject(transaction.error ?? new Error(STORAGE_ERROR));
      transaction.onabort = () => reject(transaction.error ?? new Error(STORAGE_ERROR));
      transaction.oncomplete = () => resolve(storedFile);
    });
  } catch {
    throw new Error(STORAGE_ERROR);
  } finally {
    database?.close();
  }
}
