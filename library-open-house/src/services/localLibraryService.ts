
import type {
  Book,
  SavedBook,
  ReadingStatus,
} from '../types/book'

import { pdfjs } from 'react-pdf'
import { toast } from 'sonner'

import {
  savePdfFile,
  deletePdfFile,
} from './pdfStorageService'

import {
  createAndSavePdfThumbnail,
} from './pdfThumbnailService'

import {
  syncAchievementsAndGetNewlyUnlocked,
} from './achievementService'

const STORAGE_KEY = 'library-open-house-books'

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString()

export function getSavedBooks(): SavedBook[] {
  try {
    const storedBooks = localStorage.getItem(STORAGE_KEY)

    return storedBooks
      ? JSON.parse(storedBooks) as SavedBook[]
      : []
  } catch {
    return []
  }
}

// Comprobar logros y mostrar notificaciones.
function checkAchievements(books: SavedBook[]): void {
  const { newlyUnlocked } =
    syncAchievementsAndGetNewlyUnlocked(books)

  newlyUnlocked.forEach((achievement) => {
    toast.success(
      `${achievement.icon} ${achievement.title}`,
      {
        description: achievement.description,
        duration: 5000,
      }
    )
  })
}

function saveBooks(books: SavedBook[]): void {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(books)
  )

  checkAchievements(books)
  window.dispatchEvent(
    new Event('library-updated')
  )
}

// Agregar un libro del catálogo.
export function addBookToLibrary(
  book: Book,
  status: ReadingStatus
): boolean {
  const savedBooks = getSavedBooks()

  const alreadyExists = savedBooks.some(
    (savedBook) => savedBook.id === book.id
  )

  if (alreadyExists) {
    return false
  }

  const newBook: SavedBook = {
    ...book,
    status,
    addedAt: new Date().toISOString(),
    currentPage: 0,
    totalPages: null,
    source: 'openlibrary',
  }

  saveBooks([...savedBooks, newBook])

  return true
}

// Agregar un archivo PDF a la biblioteca.
export async function addPdfBook(
  file: File
): Promise<SavedBook> {
  if (
    file.type !== 'application/pdf' &&
    !file.name.toLowerCase().endsWith('.pdf')
  ) {
    throw new Error(
      'El archivo seleccionado no es un PDF.'
    )
  }

  const bookId = crypto.randomUUID()

  const book: SavedBook = {
    id: bookId,
    title: file.name.replace(/\.pdf$/i, ''),
    author: 'Archivo personal',
    coverUrl: null,
    publishedYear: null,
    openLibraryUrl: '',
    hasFullText: true,
    ebookAccess: 'pdf',
    status: 'pending',
    addedAt: new Date().toISOString(),
    currentPage: 1,
    totalPages: null,
    source: 'pdf',
    pdfFileName: file.name,
  }

  await savePdfFile(bookId, file)

  try {
    await createAndSavePdfThumbnail(bookId, file)
  } catch (error) {
    console.error(
      'No se pudo generar la portada del PDF:',
      error
    )
  }

  const savedBooks = getSavedBooks()

  saveBooks([...savedBooks, book])

  return book
}

export function updateBookStatus(
  bookId: string,
  status: ReadingStatus
): void {
  const savedBooks = getSavedBooks()

  const updatedBooks = savedBooks.map((book) =>
    book.id === bookId
      ? { ...book, status }
      : book
  )

  saveBooks(updatedBooks)
}


/**
 * Actualiza los datos bibliográficos de un libro.
 */
export function updateBookDetails(
  bookId: string,
  details: Pick<
    SavedBook,
    'title' | 'author' | 'publishedYear'
  >
): void {
  const savedBooks = getSavedBooks()

  const updatedBooks = savedBooks.map((book) =>
    book.id === bookId
      ? {
          ...book,
          title: details.title.trim(),
          author: details.author.trim(),
          publishedYear: details.publishedYear,
        }
      : book
  )

  saveBooks(updatedBooks)
}


// Actualizar el progreso de lectura de cualquier libro.
// Funciona tanto para PDF como para Internet Archive.
export function updateReadingProgress(
  bookId: string,
  currentPage: number,
  totalPages: number | null
): void {
  // Validar la página actual.
  if (
    !Number.isFinite(currentPage) ||
    currentPage < 1
  ) {
    return
  }

  // Validar el total de páginas.
  const validTotalPages =
    totalPages !== null &&
    Number.isFinite(totalPages) &&
    totalPages > 0
      ? Math.floor(totalPages)
      : null

  const requestedPage = Math.floor(currentPage)

  // Evitar superar el total de páginas cuando se conoce.
  const validPage = validTotalPages !== null
    ? Math.min(requestedPage, validTotalPages)
    : requestedPage

  const savedBooks = getSavedBooks()

  // Comprobar que el libro exista.
  const bookExists = savedBooks.some(
    (book) => book.id === bookId
  )

  if (!bookExists) return

  // Comprobar si el libro está terminado.
  const isFinished =
    validTotalPages !== null &&
    validPage >= validTotalPages

  const newStatus: ReadingStatus = isFinished
    ? 'finished'
    : validPage > 1
      ? 'reading'
      : 'pending'

  const updatedAt = new Date().toISOString()

  const updatedBooks = savedBooks.map((book) => {
    if (book.id !== bookId) {
      return book
    }

    return {
      ...book,
      currentPage: validPage,

      // Si no conocemos el total, conservar el anterior.
      totalPages: validTotalPages ?? book.totalPages,

      status: newStatus,
      lastReadAt: updatedAt,
    }
  })

  saveBooks(updatedBooks)
}

// Eliminar un libro y su archivo PDF si corresponde.
export async function removeBookFromLibrary(
  bookId: string
): Promise<void> {
  const savedBooks = getSavedBooks()

  const bookToRemove = savedBooks.find(
    (book) => book.id === bookId
  )

  if (!bookToRemove) return

  // Eliminar el PDF y su miniatura.
  if (bookToRemove.source === 'pdf') {
    await deletePdfFile(bookId)
  }

  const updatedBooks = savedBooks.filter(
    (book) => book.id !== bookId
  )

  saveBooks(updatedBooks)
}
