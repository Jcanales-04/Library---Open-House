import type { Book } from '../types/book'

import type {
  InternetArchiveBook,
  ReaderAccessMode,
} from '../types/reader'

import { getBookAvailability } from './bookAvailabilityService'

const API_URL = 'https://archive.org/metadata'
const SEARCH_URL = 'https://archive.org/advancedsearch.php'
const READER_URL = 'https://archive.org/embed'

interface InternetArchiveMetadata {
  identifier?: string
  title?: string
  creator?: string | string[]
  mediatype?: string
  year?: string
  description?: string | string[]
}

interface InternetArchiveFile {
  name: string
  format?: string
  size?: string
}

interface InternetArchiveResponse {
  metadata?: InternetArchiveMetadata
  files?: InternetArchiveFile[]
}

interface ArchiveSearchResponse {
  response?: {
    docs?: Array<{
      identifier?: string
      title?: string
      creator?: string | string[]
      mediatype?: string
    }>
  }
}

export interface InternetArchiveResult {
  book: InternetArchiveBook
  readerUrl: string | null
  detailsUrl: string
  canAttemptReader: boolean
  availableFiles: InternetArchiveFile[]
  mediaType: string
}

interface VerifiedArchiveItem {
  archiveId: string
  metadata: InternetArchiveMetadata
  files: InternetArchiveFile[]
}

function getText(value?: string | string[]): string {
  if (Array.isArray(value)) {
    return value.join(' ')
  }

  return value ?? ''
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

// --------------------------------------------------
// VALIDACIÓN DE TÍTULOS Y AUTORES
// --------------------------------------------------

function matchesTitle(
  archiveTitle: string,
  bookTitle: string
): boolean {
  const archive = normalizeText(archiveTitle)
  const expected = normalizeText(bookTitle)

  if (!archive || !expected) return false

  if (archive === expected) return true

  if (
    archive.startsWith(`${expected} `) ||
    expected.startsWith(`${archive} `)
  ) {
    return true
  }

  // Comprobar coincidencia de palabras importantes.
  const expectedWords = expected
    .split(' ')
    .filter((word) => word.length > 2)

  const archiveWords = new Set(archive.split(' '))

  if (expectedWords.length === 0) return false

  const matchedWords = expectedWords.filter((word) =>
    archiveWords.has(word)
  ).length

  return matchedWords / expectedWords.length >= 0.8
}

function matchesAuthor(
  archiveAuthor: string,
  bookAuthor: string
): boolean {
  const archive = normalizeText(archiveAuthor)
  const expected = normalizeText(bookAuthor)

  if (!archive || !expected) return false

  if (
    archive.includes(expected) ||
    expected.includes(archive)
  ) {
    return true
  }

  const expectedWords = expected
    .split(' ')
    .filter((word) => word.length > 2)

  const archiveWords = new Set(archive.split(' '))

  if (expectedWords.length === 0) return false

  const matchedWords = expectedWords.filter((word) =>
    archiveWords.has(word)
  ).length

  // Exigimos al menos el 80 % de coincidencia.
  return matchedWords / expectedWords.length >= 0.8
}

// --------------------------------------------------
// CONSULTAR METADATOS DE INTERNET ARCHIVE
// --------------------------------------------------

async function fetchArchiveMetadata(
  archiveId: string
): Promise<InternetArchiveResponse> {
  const response = await fetch(
    `${API_URL}/${encodeURIComponent(archiveId)}`
  )

  if (!response.ok) {
    throw new Error(
      `No se pudieron consultar los metadatos de ${archiveId}.`
    )
  }

  const data: InternetArchiveResponse = await response.json()

  if (!data.metadata) {
    throw new Error(
      'Internet Archive no devolvió metadatos para esta edición.'
    )
  }

  return data
}

// --------------------------------------------------
// VALIDAR UNA EDICIÓN
// --------------------------------------------------

function verifyArchiveItem(
  archiveId: string,
  data: InternetArchiveResponse,
  book: Book
): VerifiedArchiveItem | null {
  const metadata = data.metadata

  if (!metadata) return null

  if (metadata.identifier !== archiveId) {
    return null
  }

  if (metadata.mediatype !== 'texts') {
    return null
  }

  const archiveTitle = getText(metadata.title)
  const archiveAuthor = getText(metadata.creator)

  if (!matchesTitle(archiveTitle, book.title)) {
    return null
  }

  if (!matchesAuthor(archiveAuthor, book.author)) {
    return null
  }

  return {
    archiveId,
    metadata,
    files: data.files ?? [],
  }
}

// --------------------------------------------------
// BÚSQUEDA ALTERNATIVA EN INTERNET ARCHIVE
// --------------------------------------------------

async function searchArchiveEditions(
  book: Book
): Promise<string[]> {
  const title = normalizeText(book.title)

  if (!title) return []

  const searchParams = new URLSearchParams()

  searchParams.set(
    'q',
    `mediatype:texts AND title:"${title.replace(/"/g, '')}"`
  )

  searchParams.set(
    'fl[]',
    'identifier,title,creator,mediatype'
  )

  searchParams.set('rows', '15')
  searchParams.set('page', '1')
  searchParams.set('output', 'json')

  try {
    const response = await fetch(
      `${SEARCH_URL}?${searchParams.toString()}`
    )

    if (!response.ok) {
      return []
    }

    const data: ArchiveSearchResponse = await response.json()

    const documents = data.response?.docs ?? []

    return documents
      .filter((item) => {
        if (!item.identifier || item.mediatype !== 'texts') {
          return false
        }

        const titleMatches = matchesTitle(
          item.title ?? '',
          book.title
        )

        const authorMatches = matchesAuthor(
          getText(item.creator),
          book.author
        )

        return titleMatches && authorMatches
      })
      .map((item) => item.identifier!)
  } catch (error) {
    console.warn(
      'No se pudo realizar la búsqueda alternativa en Internet Archive:',
      error
    )

    return []
  }
}

async function findVerifiedArchiveItem(
  book: Book
): Promise<VerifiedArchiveItem> {
  const availability = getBookAvailability(book)

  // Primero utilizamos los identificadores relacionados
  // con el libro que proporciona Open Library.
  const originalIds = [
    ...(availability.archiveId
      ? [availability.archiveId]
      : []),
    ...(book.archiveIds ?? []),
  ]

  const archiveIds = Array.from(new Set(originalIds))

  const batchSize = 4

  for (
    let index = 0;
    index < archiveIds.length;
    index += batchSize
  ) {
    const batch = archiveIds.slice(
      index,
      index + batchSize
    )

    const results = await Promise.all(
      batch.map(async (archiveId) => {
        try {
          const data = await fetchArchiveMetadata(archiveId)

          return verifyArchiveItem(
            archiveId,
            data,
            book
          )
        } catch (error) {
          console.warn(
            `No se pudo verificar ${archiveId}:`,
            error
          )

          return null
        }
      })
    )

    const verifiedItem = results.find(
      (result) => result !== null
    )

    if (verifiedItem) {
      return verifiedItem
    }
  }

  const alternativeIds = await searchArchiveEditions(book)

  const originalIdSet = new Set(archiveIds)

  const newIds = alternativeIds.filter(
    (id) => !originalIdSet.has(id)
  )

  for (
    let index = 0;
    index < newIds.length;
    index += batchSize
  ) {
    const batch = newIds.slice(
      index,
      index + batchSize
    )

    const results = await Promise.all(
      batch.map(async (archiveId) => {
        try {
          const data = await fetchArchiveMetadata(archiveId)

          return verifyArchiveItem(
            archiveId,
            data,
            book
          )
        } catch (error) {
          console.warn(
            `No se pudo verificar la edición alternativa ${archiveId}:`,
            error
          )

          return null
        }
      })
    )

    const verifiedItem = results.find(
      (result) => result !== null
    )

    if (verifiedItem) {
      return verifiedItem
    }
  }

  throw new Error(
    'No encontramos una edición de Internet Archive que coincida suficientemente con el título y el autor de este libro.'
  )
}

function mapAccessMode(
  status: string
): ReaderAccessMode {
  switch (status) {
    case 'readable':
      return 'full'

    case 'preview':
      return 'preview'

    case 'borrow':
      return 'borrow'

    case 'restricted':
      return 'restricted'

    case 'unavailable':
      return 'unavailable'

    default:
      return 'unknown'
  }
}

// --------------------------------------------------
// OBTENER LIBRO DE INTERNET ARCHIVE
// --------------------------------------------------

export async function getInternetArchiveBook(
  book: Book
): Promise<InternetArchiveResult> {
  const availability = getBookAvailability(book)

  const verifiedItem = await findVerifiedArchiveItem(book)

  const {
    archiveId,
    metadata,
    files,
  } = verifiedItem

  const mediaType = metadata.mediatype ?? ''

  const hasReadingAccess =
    availability.canRead ||
    availability.canBrowse ||
    availability.canBorrow

  // Si no existe información de disponibilidad,
  // permitimos intentar abrir el lector sin garantizar
  // que el contenido sea de acceso gratuito.
  const hasUnknownAvailability =
    !book.availability ||
    availability.status === 'unknown'

  const canAttemptReader =
    mediaType === 'texts' &&
    (hasReadingAccess || hasUnknownAvailability)

  const readerUrl = canAttemptReader
    ? `${READER_URL}/${encodeURIComponent(archiveId)}?ui=embed`
    : null

  const accessMode = mapAccessMode(
    availability.status
  )

  const archiveBook: InternetArchiveBook = {
    archiveId,
    openLibraryWorkKey:
      book.availability?.openlibrary_work,
    openLibraryEditionKey:
      book.availability?.openlibrary_edition,
    title: getText(metadata.title) || book.title,
    author: getText(metadata.creator) || book.author,
    coverUrl: book.coverUrl,
    availability: book.availability,
    accessMode,
  }

  return {
    book: archiveBook,
    readerUrl,
    detailsUrl:
      `https://archive.org/details/${encodeURIComponent(archiveId)}`,
    canAttemptReader,
    availableFiles: files,
    mediaType,
  }
}

export function getArchiveId(
  book: Book
): string | null {
  return getBookAvailability(book).archiveId
}