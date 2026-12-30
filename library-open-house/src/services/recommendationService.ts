import type {
  Book,
  BookAvailability,
  SavedBook,
} from '../types/book'

import { getBookAvailability } from './bookAvailabilityService'

const SEARCH_API = 'https://openlibrary.org/search.json'

const MAX_SUBJECTS = 3
const BOOKS_PER_SUBJECT = 30

interface SubjectWork {
  key: string
  title: string
  author_name?: string[]
  author_key?: string[]
  cover_i?: number
  first_publish_year?: number
  subject?: string[]
  ia?: string[]
  availability?: BookAvailability
  language?: string[]
  ebook_access?: string
  has_fulltext?: boolean
}

interface SubjectResponse {
  docs?: SubjectWork[]
}

interface FavoriteSubject {
  name: string
  label: string
  count: number
}

export interface RecommendedBook extends Book {
  languageCodes: string[]
  recommendationReason: string
  relevanceScore: number
  matchedSubject: string
}

// --------------------------------------------------
// NORMALIZACIÓN DE MATERIAS
// --------------------------------------------------

function normalizeSubject(subject: string): string {
  return subject
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

// Convertir una materia técnica en un nombre legible.
function formatSubject(subject: string): string {
  return subject
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

// --------------------------------------------------
// MATERIAS FAVORITAS
// --------------------------------------------------

function getFavoriteSubjects(
  savedBooks: SavedBook[]
): FavoriteSubject[] {
  const subjectCounts = new Map<string, number>()

  savedBooks.forEach((book) => {
    const uniqueSubjects = new Set(
      (book.subjects ?? [])
        .map(normalizeSubject)
        .filter(Boolean)
    )

    uniqueSubjects.forEach((subject) => {
      subjectCounts.set(
        subject,
        (subjectCounts.get(subject) ?? 0) + 1
      )
    })
  })

  return [...subjectCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_SUBJECTS)
    .map(([name, count]) => ({
      name,
      label: formatSubject(name),
      count,
    }))
}

// --------------------------------------------------
// IDIOMAS
// --------------------------------------------------

function getLanguageCodes(work: SubjectWork): string[] {
  return (work.language ?? []).map((language) => {
    const code =
      language.split('/').filter(Boolean).pop() ?? language

    return code.toLowerCase()
  })
}

// --------------------------------------------------
// CONVERSIÓN DE LIBROS
// --------------------------------------------------

function mapRecommendedBook(work: SubjectWork): Book {
  const authorNames = work.author_name ?? []

  return {
    id: work.key,
    title: work.title,
    author: authorNames.join(', ') || 'Autor desconocido',
    coverUrl: work.cover_i
      ? `https://covers.openlibrary.org/b/id/${work.cover_i}-L.jpg`
      : null,
    publishedYear: work.first_publish_year ?? null,
    openLibraryUrl: `https://openlibrary.org${work.key}`,
    hasFullText: work.has_fulltext ?? false,
    ebookAccess: work.ebook_access,
    archiveIds: work.ia ?? [],
    authorKeys: work.author_key ?? [],
    subjects: work.subject ?? [],
    availability: work.availability,
  }
}

// --------------------------------------------------
// CONSULTAR OPEN LIBRARY
// --------------------------------------------------

async function fetchBooksBySubject(
  subject: string
): Promise<SubjectWork[]> {
  const params = new URLSearchParams()

  // No limitamos los resultados por idioma.
  params.set('q', `subject:${subject}`)

  params.set(
    'fields',
    [
      'key',
      'title',
      'author_name',
      'author_key',
      'cover_i',
      'first_publish_year',
      'subject',
      'ia',
      'availability',
      'language',
      'ebook_access',
      'has_fulltext',
    ].join(',')
  )

  params.set('limit', String(BOOKS_PER_SUBJECT))

  const response = await fetch(
    `${SEARCH_API}?${params.toString()}`
  )

  if (!response.ok) {
    throw new Error(
      `No se pudieron consultar libros de ${subject}.`
    )
  }

  const data: SubjectResponse = await response.json()

  return data.docs ?? []
}

// --------------------------------------------------
// PUNTUACIÓN DE DISPONIBILIDAD
// --------------------------------------------------

function getAvailabilityScore(book: Book): number {
  const availability = getBookAvailability(book)

  switch (availability.status) {
    case 'readable':
      return availability.isArchiveIdVerified ? 5 : 3

    case 'borrow':
      return availability.isArchiveIdVerified ? 4 : 2

    case 'preview':
      return 2

    case 'unknown':
      return 1

    case 'restricted':
    case 'unavailable':
      return 0

    default:
      return 0
  }
}

// --------------------------------------------------
// AFINIDAD TEMÁTICA
// --------------------------------------------------

function getMatchingSubjects(
  book: Book,
  favoriteSubjects: FavoriteSubject[]
): FavoriteSubject[] {
  const bookSubjects = new Set(
    (book.subjects ?? []).map(normalizeSubject)
  )

  return favoriteSubjects.filter((favorite) =>
    bookSubjects.has(favorite.name)
  )
}

function getSubjectAffinity(
  matchingSubjects: FavoriteSubject[]
): number {
  return matchingSubjects.reduce(
    (score, subject) => score + subject.count * 3,
    0
  )
}

// --------------------------------------------------
// IDENTIFICAR MOTIVO DE RECOMENDACIÓN
// --------------------------------------------------

function getRecommendationReason(
  matchingSubjects: FavoriteSubject[]
): string {
  const firstSubject = matchingSubjects[0]

  if (firstSubject) {
    return `Porque te interesa ${firstSubject.label.toLowerCase()}`
  }

  return 'Seleccionado según tus intereses de lectura'
}

// --------------------------------------------------
// IDENTIFICAR AUTORES
// --------------------------------------------------

// Usamos primero las claves de Open Library.
// Si no existen, utilizamos el nombre del autor.
function getAuthorIdentifiers(book: Book): string[] {
  const authorKeys = (book.authorKeys ?? [])
    .filter(Boolean)
    .map((key) => `key:${key}`)

  if (authorKeys.length > 0) {
    return [...new Set(authorKeys)]
  }

  const normalizedNames = book.author
    .split(',')
    .map((name) => name.trim().toLowerCase())
    .filter((name) => name && name !== 'autor desconocido')
    .map((name) => `name:${name}`)

  return [...new Set(normalizedNames)]
}

// --------------------------------------------------
// PREPARAR CANDIDATOS
// --------------------------------------------------

function prepareRecommendedBooks(
  works: SubjectWork[],
  savedBooks: SavedBook[],
  favoriteSubjects: FavoriteSubject[]
): Map<string, RecommendedBook> {
  const savedBookIds = new Set(
    savedBooks.map((book) => book.id)
  )

  const savedAuthorKeys = new Set(
    savedBooks.flatMap((book) => book.authorKeys ?? [])
  )

  const uniqueBooks = new Map<string, RecommendedBook>()

  works.forEach((work) => {
    if (!work.key || savedBookIds.has(work.key)) {
      return
    }

    const book = mapRecommendedBook(work)

    const matchingSubjects = getMatchingSubjects(
      book,
      favoriteSubjects
    )

    const subjectScore = getSubjectAffinity(
      matchingSubjects
    )

    const authorScore = (book.authorKeys ?? []).some(
      (authorKey) => savedAuthorKeys.has(authorKey)
    )
      ? 4
      : 0

    const availabilityScore = getAvailabilityScore(book)

    const relevanceScore =
      subjectScore +
      authorScore +
      availabilityScore

    const recommendedBook: RecommendedBook = {
      ...book,
      languageCodes: getLanguageCodes(work),
      recommendationReason: getRecommendationReason(
        matchingSubjects
      ),
      relevanceScore,
      matchedSubject:
        matchingSubjects[0]?.name ?? 'other',
    }

    const previousBook = uniqueBooks.get(book.id)

    if (
      !previousBook ||
      recommendedBook.relevanceScore > previousBook.relevanceScore
    ) {
      uniqueBooks.set(book.id, recommendedBook)
    }
  })

  return uniqueBooks
}

// --------------------------------------------------
// SELECCIÓN EQUILIBRADA
// --------------------------------------------------

const MAX_BOOKS_PER_AUTHOR = 2

function selectBalancedRecommendations(
  candidates: Map<string, RecommendedBook>,
  limit: number
): RecommendedBook[] {
  if (limit <= 0 || candidates.size === 0) {
    return []
  }

  const subjectGroups = new Map<
    string,
    RecommendedBook[]
  >()

  candidates.forEach((book) => {
    const group = subjectGroups.get(book.matchedSubject) ?? []

    group.push(book)

    subjectGroups.set(book.matchedSubject, group)
  })

  subjectGroups.forEach((group) => {
    group.sort(
      (a, b) => b.relevanceScore - a.relevanceScore
    )
  })

  const groups = [...subjectGroups.values()]

  const authorCounts = new Map<string, number>()

  const selectedBooks: RecommendedBook[] = []

  const groupPositions = groups.map(() => 0)

  while (selectedBooks.length < limit) {
    let addedBookInRound = false

    for (let groupIndex = 0; groupIndex < groups.length; groupIndex++) {
      if (selectedBooks.length >= limit) {
        break
      }

      const group = groups[groupIndex]

      let selectedBook: RecommendedBook | null = null

      while (groupPositions[groupIndex] < group.length) {
        const candidate = group[groupPositions[groupIndex]]

        groupPositions[groupIndex] += 1

        const authorIds = getAuthorIdentifiers(candidate)

        const hasAuthorLimit = authorIds.some(
          (authorId) =>
            (authorCounts.get(authorId) ?? 0) >=
            MAX_BOOKS_PER_AUTHOR
        )

        if (hasAuthorLimit) {
          continue
        }

        selectedBook = candidate
        break
      }

      if (!selectedBook) {
        continue
      }

      selectedBooks.push(selectedBook)

      const authorIds = getAuthorIdentifiers(selectedBook)

      authorIds.forEach((authorId) => {
        authorCounts.set(
          authorId,
          (authorCounts.get(authorId) ?? 0) + 1
        )
      })

      addedBookInRound = true
    }

    if (!addedBookInRound) {
      break
    }
  }

  return selectedBooks
}

// --------------------------------------------------
// FUNCIÓN PRINCIPAL
// --------------------------------------------------

export async function getRecommendedBooks(
  savedBooks: SavedBook[],
  limit = 12
): Promise<RecommendedBook[]> {
  if (savedBooks.length === 0 || limit <= 0) {
    return []
  }

  const favoriteSubjects = getFavoriteSubjects(savedBooks)

  if (favoriteSubjects.length === 0) {
    return []
  }

  const results = await Promise.all(
    favoriteSubjects.map(async (subject) => {
      try {
        return await fetchBooksBySubject(subject.name)
      } catch {
        return []
      }
    })
  )

  const allWorks = results.flat()

  const candidates = prepareRecommendedBooks(
    allWorks,
    savedBooks,
    favoriteSubjects
  )

  return selectBalancedRecommendations(
    candidates,
    limit
  )
}