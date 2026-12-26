export type Photo = string | Blob
export type Photos = Record<string, Photo[]>
export type Plans = Record<string, string>

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('photo-calendar', 3)
request.onupgradeneeded = () => {
  const db = request.result
  if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos')
  if (!db.objectStoreNames.contains('plans')) db.createObjectStore('plans')
  if (!db.objectStoreNames.contains('photoNotes')) db.createObjectStore('photoNotes')
}
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function readPhotos(): Promise<Photos> {
  const db = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('photos', 'readwrite')
      const store = transaction.objectStore('photos')
      const saved: Photos = {}
      const cursor = store.openCursor()
      cursor.onsuccess = () => {
        const entry = cursor.result
        if (!entry) return
        const value: unknown = entry.value
        if (typeof value === 'string') {
          saved[String(entry.key)] = [value]
          entry.update([value])
        } else if (Array.isArray(value) && value.every((photo: unknown) => typeof photo === 'string' || photo instanceof Blob)) {
          saved[String(entry.key)] = value
        }
        entry.continue()
      }
      transaction.oncomplete = () => resolve(saved)
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally { db.close() }
}

export async function updatePhoto(key: string, value?: Photo[]) {
  const db = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('photos', 'readwrite')
      const store = transaction.objectStore('photos')
      if (value === undefined) store.delete(key)
      else store.put(value, key)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally { db.close() }
}

// Only replace the exact legacy value we converted, within the same transaction.
export async function replaceLegacyPhoto(key: string, index: number, original: string, replacement: Blob): Promise<void> {
  const db = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('photos', 'readwrite')
      const store = transaction.objectStore('photos')
      const request = store.get(key)
      request.onsuccess = () => {
        const current: unknown = request.result
        if (Array.isArray(current) && current[index] === original) {
          const updated = current.slice()
          updated[index] = replacement
          store.put(updated, key)
        }
      }
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally { db.close() }
}

export async function readPlans(): Promise<Plans> {
  const db = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('plans', 'readonly')
      const cursor = transaction.objectStore('plans').openCursor()
      const plans: Plans = {}
      cursor.onsuccess = () => {
        const entry = cursor.result
        if (!entry) return
        if (typeof entry.value === 'string') plans[String(entry.key)] = entry.value
        entry.continue()
      }
      transaction.oncomplete = () => resolve(plans)
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally { db.close() }
}

export async function readPhotoNotes(): Promise<Record<string, string>> {
  const db = await openDatabase()

  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('photoNotes', 'readonly')
      const store = transaction.objectStore('photoNotes')
      const request = store.openCursor()
      const notes: Record<string, string> = {}

      request.onsuccess = () => {
        const entry = request.result
        if (!entry) return

        if (typeof entry.value === 'string') {
          notes[String(entry.key)] = entry.value
        }

        entry.continue()
      }

      transaction.oncomplete = () => resolve(notes)
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

export async function savePhotoNote(date: string, note: string): Promise<void> {
  const db = await openDatabase()

  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('photoNotes', 'readwrite')
      const store = transaction.objectStore('photoNotes')

      if (note.trim()) {
        store.put(note, date)
      } else {
        store.delete(date)
      }

      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

export async function updatePlan(key: string, value: string): Promise<void> {
  const db = await openDatabase()

  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('plans', 'readwrite')
      const store = transaction.objectStore('plans')

      if (value.trim()) {
        store.put(value, key)
      } else {
        store.delete(key)
      }

      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}