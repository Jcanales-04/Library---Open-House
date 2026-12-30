const DATABASE_NAME = 'library-open-house-pdfs'
const STORE_NAME = 'pdf-files'
const DATABASE_VERSION = 1

function getThumbnailKey(bookId: string): string {
  return `${bookId}-thumbnail`
}

function openPdfDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(
      DATABASE_NAME,
      DATABASE_VERSION
    )

    request.onupgradeneeded = () => {
      const database = request.result

      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME)
      }
    }

    request.onsuccess = () => {
      resolve(request.result)
    }

    request.onerror = () => {
      reject(request.error)
    }
  })
}

// Guardar un archivo PDF.
export async function savePdfFile(
  bookId: string,
  file: File
): Promise<void> {
  const database = await openPdfDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
      STORE_NAME,
      'readwrite'
    )

    transaction.objectStore(STORE_NAME).put(file, bookId)

    transaction.oncomplete = () => {
      database.close()
      resolve()
    }

    transaction.onerror = () => {
      database.close()
      reject(transaction.error)
    }

    transaction.onabort = () => {
      database.close()
      reject(transaction.error)
    }
  })
}

// Obtener un archivo PDF.
export async function getPdfFile(
  bookId: string
): Promise<Blob | null> {
  const database = await openPdfDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
      STORE_NAME,
      'readonly'
    )

    const request = transaction
      .objectStore(STORE_NAME)
      .get(bookId)

    request.onsuccess = () => {
      const result = request.result ?? null
      database.close()
      resolve(result)
    }

    request.onerror = () => {
      database.close()
      reject(request.error)
    }
  })
}

export async function savePdfThumbnail(
  bookId: string,
  thumbnail: Blob
): Promise<void> {
  const database = await openPdfDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
      STORE_NAME,
      'readwrite'
    )

    transaction.objectStore(STORE_NAME).put(
      thumbnail,
      getThumbnailKey(bookId)
    )

    transaction.oncomplete = () => {
      database.close()
      resolve()
    }

    transaction.onerror = () => {
      database.close()
      reject(transaction.error)
    }

    transaction.onabort = () => {
      database.close()
      reject(transaction.error)
    }
  })
}

export async function getPdfThumbnail(
  bookId: string
): Promise<Blob | null> {
  const database = await openPdfDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
      STORE_NAME,
      'readonly'
    )

    const request = transaction
      .objectStore(STORE_NAME)
      .get(getThumbnailKey(bookId))

    request.onsuccess = () => {
      const result = request.result ?? null
      database.close()
      resolve(result)
    }

    request.onerror = () => {
      database.close()
      reject(request.error)
    }
  })
}

export async function deletePdfFile(
  bookId: string
): Promise<void> {
  const database = await openPdfDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
      STORE_NAME,
      'readwrite'
    )

    const store = transaction.objectStore(STORE_NAME)

    store.delete(bookId)
    store.delete(getThumbnailKey(bookId))

    transaction.oncomplete = () => {
      database.close()
      resolve()
    }

    transaction.onerror = () => {
      database.close()
      reject(transaction.error)
    }

    transaction.onabort = () => {
      database.close()
      reject(transaction.error)
    }
  })
}