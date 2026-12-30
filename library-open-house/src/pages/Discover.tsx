import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { FormEvent } from 'react'

import {
  Search,
  BookOpen,
  LoaderCircle,
  AlertCircle,
  X,
  ArrowUpRight,
  Check,
  PlusCircle,
  Sparkles,
  SlidersHorizontal,
  RotateCcw,
} from 'lucide-react'

import { searchBooks } from '../services/openLibraryService'
import { getBookAvailability } from '../services/bookAvailabilityService'
import {
  getRecommendedBooks,
  type RecommendedBook,
} from '../services/recommendationService'

import type {
  Book,
  BookAvailability,
  ReadingStatus,
} from '../types/book'

import AddBookModal from '../components/books/AddBookModal'

import {
  addBookToLibrary,
  getSavedBooks,
} from '../services/localLibraryService'

// --------------------------------------------------
// TIPOS
// --------------------------------------------------

type BookAvailabilityResult = ReturnType<typeof getBookAvailability>
type BookAvailabilityStatus = BookAvailabilityResult['status']

interface OpenLibrarySearchWork {
  key: string
  title: string
  author_name?: string[]
  author_key?: string[]
  cover_i?: number
  first_publish_year?: number
  subject?: string[]
  ia?: string[]
  has_fulltext?: boolean
  ebook_access?: string
  availability?: BookAvailability
}

interface OpenLibrarySearchResponse {
  docs?: OpenLibrarySearchWork[]
}

interface Genre {
  id: string
  name: string
  description: string
  subject: string
}

// --------------------------------------------------
// GÉNEROS
// --------------------------------------------------

const GENRES: Genre[] = [
  {
    id: 'ficcion',
    name: 'Ficción',
    description: 'Historias que despiertan la imaginación.',
    subject: 'fiction',
  },
  {
    id: 'fantasia',
    name: 'Fantasía',
    description: 'Mundos extraordinarios y aventuras inolvidables.',
    subject: 'fantasy',
  },
  {
    id: 'ciencia-ficcion',
    name: 'Ciencia ficción',
    description: 'Explora otros mundos y futuros posibles.',
    subject: 'science_fiction',
  },
  {
    id: 'filosofia',
    name: 'Filosofía',
    description: 'Ideas para reflexionar y descubrir nuevas perspectivas.',
    subject: 'philosophy',
  },
  {
    id: 'historia',
    name: 'Historia',
    description: 'Conoce los acontecimientos que marcaron el mundo.',
    subject: 'history',
  },
]

const SEARCH_API = 'https://openlibrary.org/search.json'
const GENRE_BOOK_LIMIT = 16
const GENRE_SEARCH_LIMIT = 50
const MAX_BOOKS_PER_AUTHOR = 2

// --------------------------------------------------
// DISPONIBILIDAD
// --------------------------------------------------

function getAvailabilityLabel(
  availability: BookAvailabilityResult
): string {
  switch (availability.status) {
    case 'readable':
      return 'Lectura digital'

    case 'preview':
      return availability.isRestricted
        ? 'Vista previa limitada'
        : 'Vista previa'

    case 'borrow':
      return 'Préstamo digital'

    case 'restricted':
      return 'Acceso restringido'

    case 'unavailable':
      return 'No disponible'

    default:
      return 'Por verificar'
  }
}

function getAvailabilityStyles(
  status: BookAvailabilityStatus
): string {
  switch (status) {
    case 'readable':
      return 'bg-green-950/40 text-green-400'

    case 'preview':
      return 'bg-blue-950/40 text-blue-400'

    case 'borrow':
      return 'bg-amber-950/40 text-amber-400'

    case 'restricted':
      return 'bg-red-950/40 text-red-400'

    case 'unavailable':
      return 'bg-neutral-800 text-neutral-400'

    default:
      return 'bg-neutral-800 text-neutral-400'
  }
}

function AvailabilityBadge({
  availability,
}: {
  availability: BookAvailabilityResult
}) {
  return (
    <span
      title={availability.message}
      aria-label={availability.message}
      className={`inline-block rounded px-2 py-1 text-xs ${getAvailabilityStyles(availability.status)}`}
    >
      {getAvailabilityLabel(availability)}
    </span>
  )
}

// --------------------------------------------------
// MAPEAR LIBROS DE OPEN LIBRARY
// --------------------------------------------------

function mapSearchWorkToBook(
  work: OpenLibrarySearchWork
): Book {
  return {
    id: work.key,
    title: work.title,
    author: work.author_name?.join(', ') || 'Autor desconocido',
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
// PRIORIZAR DISPONIBILIDAD Y VARIEDAD
// --------------------------------------------------

function getGenreAvailabilityScore(book: Book): number {
  const availability = getBookAvailability(book)

  switch (availability.status) {
    case 'readable':
      return availability.isArchiveIdVerified ? 5 : 4

    case 'borrow':
      return availability.isArchiveIdVerified ? 4 : 3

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

function getGenreAuthorIds(book: Book): string[] {
  const authorKeys = (book.authorKeys ?? [])
    .filter(Boolean)
    .map((key) => `key:${key}`)

  if (authorKeys.length > 0) {
    return [...new Set(authorKeys)]
  }

  return book.author
    .split(',')
    .map((author) => author.trim().toLowerCase())
    .filter((author) => author && author !== 'autor desconocido')
    .map((author) => `name:${author}`)
}

function prioritizeGenreBooks(books: Book[]): Book[] {
  const sortedBooks = [...books].sort((a, b) => {
    const availabilityDifference =
      getGenreAvailabilityScore(b) - getGenreAvailabilityScore(a)

    if (availabilityDifference !== 0) {
      return availabilityDifference
    }

    if (Boolean(a.coverUrl) !== Boolean(b.coverUrl)) {
      return a.coverUrl ? -1 : 1
    }

    return (b.publishedYear ?? 0) - (a.publishedYear ?? 0)
  })

  const selectedBooks: Book[] = []
  const deferredBooks: Book[] = []
  const authorCounts = new Map<string, number>()
  const selectedIds = new Set<string>()

  sortedBooks.forEach((book) => {
    if (selectedIds.has(book.id)) return

    const authorIds = getGenreAuthorIds(book)
    const reachedAuthorLimit = authorIds.some(
      (authorId) =>
        (authorCounts.get(authorId) ?? 0) >= MAX_BOOKS_PER_AUTHOR
    )

    if (reachedAuthorLimit) {
      deferredBooks.push(book)
      return
    }

    selectedBooks.push(book)
    selectedIds.add(book.id)

    authorIds.forEach((authorId) => {
      authorCounts.set(
        authorId,
        (authorCounts.get(authorId) ?? 0) + 1
      )
    })
  })

  deferredBooks.forEach((book) => {
    if (
      selectedBooks.length < GENRE_BOOK_LIMIT &&
      !selectedIds.has(book.id)
    ) {
      selectedBooks.push(book)
      selectedIds.add(book.id)
    }
  })

  return selectedBooks.slice(0, GENRE_BOOK_LIMIT)
}

// --------------------------------------------------
// CONSULTAR LIBROS POR GÉNERO
// --------------------------------------------------

async function fetchBooksByGenre(
  subject: string
): Promise<Book[]> {
  const params = new URLSearchParams()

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
      'has_fulltext',
      'ebook_access',
      'availability',
    ].join(',')
  )
  params.set('limit', String(GENRE_SEARCH_LIMIT))

  const response = await fetch(
    `${SEARCH_API}?${params.toString()}`
  )

  if (!response.ok) {
    throw new Error('No se pudieron cargar los libros del género.')
  }

  const data: OpenLibrarySearchResponse = await response.json()

  const books = (data.docs ?? [])
    .filter((work) => Boolean(work.key && work.title))
    .map(mapSearchWorkToBook)

  return prioritizeGenreBooks(books)
}

// --------------------------------------------------
// TARJETA DE LIBRO
// --------------------------------------------------

interface BookCardProps {
  book: Book
  savedBookIds: string[]
  onAdd: (book: Book) => void
  onDetails: (book: Book) => void
  recommendationReason?: string
}

function BookCard({
  book,
  savedBookIds,
  onAdd,
  onDetails,
  recommendationReason,
}: BookCardProps) {
  const isSaved = savedBookIds.includes(book.id)
  const availability = getBookAvailability(book)

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border/80 bg-oak transition-[transform,border-color,box-shadow] duration-500 ease-out hover:-translate-y-1.5 hover:border-gold/40 hover:shadow-[0_18px_40px_rgba(0,0,0,0.35),0_0_20px_rgba(198,158,90,0.06)] motion-reduce:transition-none">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px bg-gradient-to-r from-transparent via-gold/50 to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100"
      />

      <button
        type="button"
        onClick={() => onDetails(book)}
        aria-label={`Ver detalles de ${book.title}`}
        className="relative block w-full overflow-hidden bg-ink text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold"
      >
        <div className="aspect-[3/4] overflow-hidden">
          {book.coverUrl ? (
            <img
              src={book.coverUrl}
              alt={`Portada de ${book.title}`}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transition-none"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-leather/30 to-ink">
              <BookOpen
                size={44}
                strokeWidth={1.2}
                className="text-gold/80"
              />
              <span className="text-xs tracking-wide text-muted">
                Sin portada disponible
              </span>
            </div>
          )}
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/50 to-transparent opacity-70"
        />

        <div className="absolute bottom-3 right-3 flex translate-y-2 items-center gap-1.5 rounded-full border border-white/10 bg-black/65 px-3 py-1.5 text-xs text-cream opacity-0 shadow-lg backdrop-blur-md transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
          Explorar
          <ArrowUpRight size={13} />
        </div>
      </button>

      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        <div className="flex-1 space-y-2.5">
          <h3 className="line-clamp-2 min-h-11 font-serif text-base font-semibold leading-snug text-cream transition-colors duration-300 group-hover:text-gold-light sm:text-lg">
            {book.title}
          </h3>

          <p className="line-clamp-1 text-sm text-muted">
            {book.author}
          </p>

          <p className="text-xs tracking-wide text-muted/80">
            {book.publishedYear
              ? `Publicado en ${book.publishedYear}`
              : 'Año no disponible'}
          </p>

          {recommendationReason && (
            <p className="text-xs leading-relaxed text-gold/90">
              <Sparkles size={12} className="mr-1 inline-block" />
              {recommendationReason}
            </p>
          )}

          <div className="pt-1">
            <AvailabilityBadge availability={availability} />
          </div>
        </div>

        <div className="mt-4 space-y-2.5 border-t border-border/70 pt-3.5">
          <button
            type="button"
            onClick={() => onDetails(book)}
            aria-label={`Ver detalles de ${book.title}`}
            className="flex min-h-9 w-full items-center justify-center gap-2 rounded-lg text-sm font-medium text-gold/90 transition-all duration-300 hover:bg-leather/20 hover:text-gold-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold motion-reduce:transition-none"
          >
            <span>Ver ficha</span>
            <ArrowUpRight
              size={15}
              className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            />
          </button>

          {isSaved ? (
            <div className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-green-900/50 bg-green-950/30 px-3 py-2 text-sm font-medium text-green-400">
              <Check size={16} />
              <span>En mi biblioteca</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onAdd(book)}
              aria-label={`Agregar ${book.title} a mi biblioteca`}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-gold/20 bg-leather px-3 py-2.5 text-center text-sm font-semibold text-cream shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-gold/50 hover:bg-[#896342] hover:shadow-[0_5px_18px_rgba(198,158,90,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold active:scale-[0.98] motion-reduce:transition-none"
            >
              <PlusCircle
                size={16}
                className="shrink-0 transition-transform duration-300 group-hover:rotate-90"
              />
              <span>Agregar a mi biblioteca</span>
            </button>
          )}
        </div>
      </div>
    </article>
  )
}

// --------------------------------------------------
// FILTROS Y ORDENAMIENTO
// --------------------------------------------------

type AvailabilityFilter = 'all' | BookAvailabilityStatus
type SortOption = 'relevance' | 'availability' | 'year-desc' | 'year-asc' | 'title'

interface BookFilters {
  availability: AvailabilityFilter
  author: string
  year: string
  coverOnly: boolean
  sortBy: SortOption
}

function filterAndSortBooks(books: Book[], filters: BookFilters): Book[] {
  const filteredBooks = books.filter((book) => {
    const availability = getBookAvailability(book)

    if (filters.availability !== 'all' && availability.status !== filters.availability) {
      return false
    }

    if (
      filters.author.trim() &&
      !book.author.toLowerCase().includes(filters.author.trim().toLowerCase())
    ) {
      return false
    }

    if (filters.year && String(book.publishedYear ?? '') !== filters.year) {
      return false
    }

    if (filters.coverOnly && !book.coverUrl) {
      return false
    }

    return true
  })

  return filteredBooks.sort((a, b) => {
    switch (filters.sortBy) {
      case 'availability':
        return getGenreAvailabilityScore(b) - getGenreAvailabilityScore(a)
      case 'year-desc':
        return (b.publishedYear ?? 0) - (a.publishedYear ?? 0)
      case 'year-asc':
        return (a.publishedYear ?? 9999) - (b.publishedYear ?? 9999)
      case 'title':
        return a.title.localeCompare(b.title)
      default:
        return 0
    }
  })
}

// --------------------------------------------------
// PANEL DE FILTROS AVANZADOS
// --------------------------------------------------

interface AdvancedFiltersProps {
  filters: BookFilters
  hasActiveFilters: boolean
  onFiltersChange: (filters: BookFilters) => void
  onReset: () => void
}

function AdvancedFilters({
  filters,
  hasActiveFilters,
  onFiltersChange,
  onReset,
}: AdvancedFiltersProps) {
  const activeFilterCount = [
    filters.availability !== 'all',
    Boolean(filters.author.trim()),
    Boolean(filters.year),
    filters.coverOnly,
    filters.sortBy !== 'relevance',
  ].filter(Boolean).length

  return (
    <section className="relative overflow-hidden rounded-2xl border border-gold/20 bg-gradient-to-br from-oak via-oak to-[#241a12] shadow-[0_12px_35px_rgba(0,0,0,0.18)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/50 to-transparent"
      />

      <div className="space-y-6 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-gold/25 bg-leather/30 text-gold shadow-inner">
              <SlidersHorizontal size={19} />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif text-lg text-cream sm:text-xl">
                  Filtros avanzados
                </h2>

                {hasActiveFilters && (
                  <span className="rounded-full border border-gold/30 bg-gold/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gold">
                    {activeFilterCount} activos
                  </span>
                )}
              </div>

              <p className="mt-1 text-xs text-muted">
                Personaliza los resultados del catálogo.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onReset}
            disabled={!hasActiveFilters}
            className="group inline-flex items-center gap-2 rounded-lg border border-transparent px-3 py-2 text-xs font-medium text-muted transition-all duration-300 hover:border-gold/20 hover:bg-leather/20 hover:text-gold-light disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-transparent disabled:hover:bg-transparent disabled:hover:text-muted"
          >
            <RotateCcw
              size={14}
              className="transition-transform duration-300 group-hover:-rotate-45"
            />
            Limpiar filtros
          </button>
        </div>

        <div className="h-px bg-gradient-to-r from-gold/20 via-border to-transparent" />

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <label className="min-w-0 space-y-2">
            <span className="block text-xs font-medium tracking-wide text-muted">
              Disponibilidad
            </span>

            <select
              value={filters.availability}
              onChange={(event) =>
                onFiltersChange({
                  ...filters,
                  availability: event.target.value as AvailabilityFilter,
                })
              }
              className="h-11 w-full rounded-xl border border-border bg-ink/80 px-3 text-sm text-cream outline-none transition-all duration-200 hover:border-gold/30 focus:border-gold focus:ring-2 focus:ring-gold/10"
            >
              <option value="all">Todas</option>
              <option value="readable">Lectura digital</option>
              <option value="borrow">Préstamo digital</option>
              <option value="preview">Vista previa</option>
              <option value="restricted">Acceso restringido</option>
              <option value="unavailable">No disponible</option>
              <option value="unknown">Por verificar</option>
            </select>
          </label>

          <label className="min-w-0 space-y-2">
            <span className="block text-xs font-medium tracking-wide text-muted">
              Autor
            </span>

            <input
              type="text"
              value={filters.author}
              onChange={(event) =>
                onFiltersChange({ ...filters, author: event.target.value })
              }
              placeholder="Buscar por autor..."
              className="h-11 w-full rounded-xl border border-border bg-ink/80 px-3 text-sm text-cream outline-none transition-all duration-200 placeholder:text-muted/70 hover:border-gold/30 focus:border-gold focus:ring-2 focus:ring-gold/10"
            />
          </label>

          <label className="min-w-0 space-y-2">
            <span className="block text-xs font-medium tracking-wide text-muted">
              Año de publicación
            </span>

            <input
              type="number"
              min="0"
              max={new Date().getFullYear()}
              value={filters.year}
              onChange={(event) =>
                onFiltersChange({ ...filters, year: event.target.value })
              }
              placeholder="Ej. 2020"
              className="h-11 w-full rounded-xl border border-border bg-ink/80 px-3 text-sm text-cream outline-none transition-all duration-200 placeholder:text-muted/70 hover:border-gold/30 focus:border-gold focus:ring-2 focus:ring-gold/10"
            />
          </label>

          <label className="min-w-0 space-y-2">
            <span className="block text-xs font-medium tracking-wide text-muted">
              Ordenar por
            </span>

            <select
              value={filters.sortBy}
              onChange={(event) =>
                onFiltersChange({
                  ...filters,
                  sortBy: event.target.value as SortOption,
                })
              }
              className="h-11 w-full rounded-xl border border-border bg-ink/80 px-3 text-sm text-cream outline-none transition-all duration-200 hover:border-gold/30 focus:border-gold focus:ring-2 focus:ring-gold/10"
            >
              <option value="relevance">Orden original</option>
              <option value="availability">Disponibilidad</option>
              <option value="year-desc">Más recientes</option>
              <option value="year-asc">Más antiguos</option>
              <option value="title">Título A-Z</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border/70 bg-ink/35 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-leather/25 text-gold">
              <BookOpen size={17} />
            </div>

            <div>
              <p className="text-sm font-medium text-cream">
                Libros con portada
              </p>
              <p className="mt-0.5 text-xs text-muted">
                Ocultar libros que no tengan imagen de portada.
              </p>
            </div>
          </div>

          <label className="relative inline-flex cursor-pointer items-center">
            <input
              type="checkbox"
              checked={filters.coverOnly}
              onChange={(event) =>
                onFiltersChange({ ...filters, coverOnly: event.target.checked })
              }
              className="peer sr-only"
              aria-label="Mostrar únicamente libros con portada"
            />

            <span className="relative h-6 w-11 rounded-full border border-border bg-ink transition-colors duration-300 after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-muted after:shadow-sm after:transition-transform peer-checked:border-gold peer-checked:bg-gold/80 peer-checked:after:translate-x-5 peer-checked:after:bg-ink peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-gold peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-oak" />
          </label>
        </div>
      </div>
    </section>
  )
}

// --------------------------------------------------
// SECCIÓN DE GÉNERO
// --------------------------------------------------

interface GenreSectionProps {
  genre: Genre
  books: Book[]
  loading: boolean
  savedBookIds: string[]
  onAdd: (book: Book) => void
  onDetails: (book: Book) => void
  filters: BookFilters
}

function GenreSection({
  genre,
  books,
  loading,
  savedBookIds,
  onAdd,
  onDetails,
  filters,
}: GenreSectionProps) {
  const filteredBooks = filterAndSortBooks(books, filters)

  return (
    <section id={genre.id} className="scroll-mt-28 space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl text-cream">
            {genre.name}
          </h2>

          <p className="mt-1 text-sm text-muted">
            {genre.description}
          </p>
        </div>

        <span className="shrink-0 text-xs text-muted">
          {loading ? 'Cargando...' : `${filteredBooks.length} libros`}
        </span>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-3 rounded-xl border border-border bg-oak p-8 text-muted">
          <LoaderCircle size={20} className="animate-spin text-gold" />
          <span className="text-sm">Cargando libros...</span>
        </div>
      ) : filteredBooks.length > 0 ? (
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
          {filteredBooks.map((book) => (
            <BookCard
              key={book.id}
              book={book}
              savedBookIds={savedBookIds}
              onAdd={onAdd}
              onDetails={onDetails}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-oak p-8 text-center">
          <BookOpen size={30} className="mx-auto mb-3 text-gold/70" />

          <p className="text-sm text-muted">
            No hay libros disponibles para mostrar en esta categoría.
          </p>
        </div>
      )}
    </section>
  )
}

// --------------------------------------------------
// COMPONENTE PRINCIPAL DISCOVER
// --------------------------------------------------

function Discover() {
  const navigate = useNavigate()

  // Estado de búsqueda
  const [searchTerm, setSearchTerm] = useState('')
  const [books, setBooks] = useState<Book[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [hasActiveSearch, setHasActiveSearch] = useState(false)

  // Estado de sugerencias
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [suggestions, setSuggestions] = useState<Book[]>([])
  const [loadingSuggestions, setLoadingSuggestions] = useState(false)

  // Estado de géneros
  const [genreBooks, setGenreBooks] = useState<Record<string, Book[]>>({})
  const [genreLoading, setGenreLoading] = useState(true)
  const [genreError, setGenreError] = useState('')

  // Estado de recomendaciones
  const [recommendedBooks, setRecommendedBooks] = useState<RecommendedBook[]>([])
  const [recommendationsLoading, setRecommendationsLoading] = useState(false)
  const [recommendationsError, setRecommendationsError] = useState('')

  // Estado de biblioteca personal
  const [savedBookIds, setSavedBookIds] = useState<string[]>(() =>
    getSavedBooks().map((book) => book.id)
  )
  const [selectedBook, setSelectedBook] = useState<Book | null>(null)
  const [successMessage, setSuccessMessage] = useState('')

  // Estado de filtros
  const [filters, setFilters] = useState<BookFilters>({
    availability: 'all',
    author: '',
    year: '',
    coverOnly: false,
    sortBy: 'relevance',
  })

  const hasActiveFilters =
    filters.availability !== 'all' ||
    Boolean(filters.author.trim()) ||
    Boolean(filters.year) ||
    filters.coverOnly ||
    filters.sortBy !== 'relevance'

  function resetFilters() {
    setFilters({
      availability: 'all',
      author: '',
      year: '',
      coverOnly: false,
      sortBy: 'relevance',
    })
  }

  const searchRequestId = useRef(0)
  const suggestionRequestId = useRef(0)
  const recommendationRequestId = useRef(0)

  // Cargar los libros de todos los géneros.
  useEffect(() => {
    let active = true

    async function loadGenres() {
      setGenreLoading(true)
      setGenreError('')

      const results = await Promise.all(
        GENRES.map(async (genre) => {
          try {
            const genreResults = await fetchBooksByGenre(genre.subject)

            return {
              id: genre.id,
              books: genreResults,
            }
          } catch {
            return {
              id: genre.id,
              books: [],
            }
          }
        })
      )

      if (active) {
        const mappedResults: Record<string, Book[]> = {}

        results.forEach((result) => {
          mappedResults[result.id] = result.books
        })

        setGenreBooks(mappedResults)

        const hasResults = results.some(
          (result) => result.books.length > 0
        )

        if (!hasResults) {
          setGenreError(
            'No pudimos cargar las secciones. Comprueba tu conexión e inténtalo nuevamente.'
          )
        }

        setGenreLoading(false)
      }
    }

    void loadGenres()

    return () => {
      active = false
    }
  }, [])

  // Cargar recomendaciones y mantenerlas sincronizadas con la biblioteca.
  useEffect(() => {
    let active = true

    async function loadRecommendations() {
      const requestId = ++recommendationRequestId.current
      const savedBooks = getSavedBooks()

      setSavedBookIds(savedBooks.map((book) => book.id))
      setRecommendationsError('')

      if (savedBooks.length === 0) {
        setRecommendedBooks([])
        setRecommendationsLoading(false)
        return
      }

      setRecommendationsLoading(true)

      try {
        const results = await getRecommendedBooks(savedBooks)

        if (
          active &&
          requestId === recommendationRequestId.current
        ) {
          setRecommendedBooks(results)
        }
      } catch {
        if (
          active &&
          requestId === recommendationRequestId.current
        ) {
          setRecommendedBooks([])
          setRecommendationsError(
            'No pudimos generar recomendaciones en este momento.'
          )
        }
      } finally {
        if (
          active &&
          requestId === recommendationRequestId.current
        ) {
          setRecommendationsLoading(false)
        }
      }
    }

    void loadRecommendations()

    window.addEventListener('library-updated', loadRecommendations)

    return () => {
      active = false
      recommendationRequestId.current += 1
      window.removeEventListener('library-updated', loadRecommendations)
    }
  }, [])

  // Búsqueda predictiva.
  useEffect(() => {
    const query = searchTerm.trim()

    if (query.length < 2 || !showSuggestions) {
      suggestionRequestId.current += 1
      setSuggestions([])
      setLoadingSuggestions(false)
      return
    }

    let active = true
    const requestId = ++suggestionRequestId.current

    const timeout = window.setTimeout(async () => {
      try {
        setLoadingSuggestions(true)

        const results = await searchBooks(query)

        if (
          active &&
          requestId === suggestionRequestId.current
        ) {
          setSuggestions(results.slice(0, 6))
        }
      } catch {
        if (
          active &&
          requestId === suggestionRequestId.current
        ) {
          setSuggestions([])
        }
      } finally {
        if (
          active &&
          requestId === suggestionRequestId.current
        ) {
          setLoadingSuggestions(false)
        }
      }
    }, 350)

    return () => {
      active = false
      window.clearTimeout(timeout)
    }
  }, [searchTerm, showSuggestions])

  // Ejecutar búsqueda completa.
  async function performSearch(query: string) {
    const normalizedQuery = query.trim()

    if (!normalizedQuery) {
      clearSearch()
      return
    }

    const requestId = ++searchRequestId.current

    try {
      setLoading(true)
      setError('')
      setHasActiveSearch(true)
      setShowSuggestions(false)
      setSuggestions([])

      const results = await searchBooks(normalizedQuery)

      if (requestId !== searchRequestId.current) {
        return
      }

      setBooks(results)
    } catch {
      if (requestId === searchRequestId.current) {
        setError(
          'Ocurrió un problema al buscar los libros. Inténtalo nuevamente.'
        )
        setBooks([])
      }
    } finally {
      if (requestId === searchRequestId.current) {
        setLoading(false)
      }
    }
  }

  // Agregar libro a la biblioteca personal.
  function handleAddBook(status: ReadingStatus) {
    if (!selectedBook) return

    const bookToAdd = selectedBook
    const wasAdded = addBookToLibrary(bookToAdd, status)

    if (!wasAdded) {
      setSuccessMessage(
        'Este libro ya está en tu biblioteca.'
      )
      setSelectedBook(null)
      return
    }

    setSavedBookIds((previousBooks) => {
      if (previousBooks.includes(bookToAdd.id)) {
        return previousBooks
      }

      return [...previousBooks, bookToAdd.id]
    })

    setSuccessMessage(
      status === 'reading'
        ? '¡Comenzaste una nueva lectura!'
        : '¡Libro guardado para después!'
    )

    setSelectedBook(null)
  }

  // Enviar búsqueda.
  async function handleSearch(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()
    await performSearch(searchTerm)
  }

  // Seleccionar sugerencia.
  function handleSelectSuggestion(book: Book) {
    searchRequestId.current += 1
    suggestionRequestId.current += 1

    setSearchTerm(book.title)
    setShowSuggestions(false)
    setSuggestions([])
    setLoadingSuggestions(false)

    setError('')
    setLoading(false)
    setHasActiveSearch(true)

    setBooks([book])
  }

  // Limpiar búsqueda y volver a las secciones.
  function clearSearch() {
    searchRequestId.current += 1
    suggestionRequestId.current += 1

    setSearchTerm('')
    setSuggestions([])
    setShowSuggestions(false)
    setLoadingSuggestions(false)

    setBooks([])
    setError('')
    setLoading(false)
    setHasActiveSearch(false)
  }

  // Abrir la ficha independiente de un libro.
  function handleOpenBook(book: Book) {
    const bookId = book.id.replace('/works/', '')

    navigate(`/book/${bookId}`, {
      state: { book },
    })
  }

  // ------------------------------------------------
  // INTERFAZ
  // ------------------------------------------------

  return (
    <div className="mx-auto max-w-7xl space-y-10">

      {/* Encabezado */}
      <section>
        <div className="mb-3 flex items-center gap-2 text-gold">
          <BookOpen size={18} />

          <span className="text-xs uppercase tracking-widest">
            Catálogo público
          </span>
        </div>

        <h1 className="font-serif text-3xl text-cream md:text-4xl">
          Descubre nuevas historias
        </h1>

        <p className="mt-3 text-muted">
          Explora nuestra colección y encuentra tu próxima lectura.
        </p>
      </section>

      {/* Buscador */}
      <form
        onSubmit={handleSearch}
        className="flex flex-col gap-3 sm:flex-row"
      >
        <div className="relative flex-1">
          <div className="relative">
            <Search
              size={20}
              aria-hidden="true"
              className="absolute left-4 top-1/2 -translate-y-1/2 text-muted"
            />

            <input
              type="text"
              value={searchTerm}
              onChange={(event) => {
                setSearchTerm(event.target.value)
                setShowSuggestions(true)
              }}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => {
                window.setTimeout(() => {
                  setShowSuggestions(false)
                }, 150)
              }}
              placeholder="Buscar por título o autor..."
              autoComplete="off"
              aria-label="Buscar libros por título o autor"
              aria-expanded={
                showSuggestions &&
                (loadingSuggestions || suggestions.length > 0)
              }
              aria-controls="book-suggestions"
              className="w-full rounded-lg border border-border bg-oak py-3 pl-12 pr-12 text-cream outline-none transition-colors placeholder:text-muted focus:border-gold"
            />

            {searchTerm && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Limpiar búsqueda"
                className="absolute right-4 top-1/2 -translate-y-1/2 text-muted transition-colors hover:text-gold"
              >
                <X size={18} />
              </button>
            )}
          </div>

          {/* Sugerencias */}
          {showSuggestions && searchTerm.trim().length >= 2 && (
            <div
              id="book-suggestions"
              className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-border bg-oak shadow-2xl"
            >
              <div className="border-b border-border px-4 py-3">
                <p className="text-xs uppercase tracking-widest text-muted">
                  {loadingSuggestions
                    ? 'Buscando sugerencias...'
                    : 'Sugerencias de libros'}
                </p>
              </div>

              {loadingSuggestions && (
                <div className="flex items-center gap-3 px-4 py-4 text-muted">
                  <LoaderCircle
                    size={17}
                    className="animate-spin text-gold"
                  />

                  <span className="text-sm">
                    Buscando coincidencias...
                  </span>
                </div>
              )}

              {!loadingSuggestions && suggestions.length > 0 && (
                <div className="py-2">
                  {suggestions.map((book) => (
                    <button
                      key={book.id}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => handleSelectSuggestion(book)}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-leather/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold"
                    >
                      <div className="h-12 w-10 shrink-0 overflow-hidden rounded bg-ink">
                        {book.coverUrl ? (
                          <img
                            src={book.coverUrl}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <BookOpen
                              size={18}
                              className="text-gold"
                            />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-cream">
                          {book.title}
                        </p>

                        <p className="truncate text-xs text-muted">
                          {book.author}
                        </p>
                      </div>

                      <ArrowUpRight
                        size={15}
                        className="shrink-0 text-muted"
                      />
                    </button>
                  ))}
                </div>
              )}

              {!loadingSuggestions &&
                suggestions.length === 0 &&
                searchTerm.trim().length >= 2 && (
                  <p className="px-4 py-4 text-sm text-muted">
                    No encontramos sugerencias.
                  </p>
                )}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-lg bg-gold px-6 py-3 font-semibold text-ink transition-colors hover:bg-gold-light disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <LoaderCircle size={18} className="animate-spin" />
          ) : (
            <Search size={18} />
          )}

          Buscar libros
        </button>
      </form>

            {/* Resultados de búsqueda */}
      {hasActiveSearch ? (
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-2 text-xs uppercase tracking-widest text-gold">
                Resultados de búsqueda
              </p>

              <h2 className="font-serif text-2xl text-cream">
                {searchTerm}
              </h2>

              {!loading && (
                <p className="mt-1 text-sm text-muted">
                  {books.length} libros encontrados
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={clearSearch}
              className="flex items-center gap-2 text-sm text-muted transition-colors hover:text-gold"
            >
              <X size={16} />
              Limpiar búsqueda
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-3 rounded-xl border border-border bg-oak p-10 text-muted">
              <LoaderCircle size={22} className="animate-spin text-gold" />
              <span>Buscando libros...</span>
            </div>
          ) : error ? (
            <div
              role="alert"
              className="flex items-center gap-3 rounded-xl border border-red-900/50 bg-oak p-6"
            >
              <AlertCircle size={20} className="shrink-0 text-red-400" />
              <p className="text-sm text-cream">{error}</p>
            </div>
          ) : books.length > 0 ? (
            <>
              <AdvancedFilters
                filters={filters}
                hasActiveFilters={hasActiveFilters}
                onFiltersChange={setFilters}
                onReset={resetFilters}
              />

              <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
                {filterAndSortBooks(books, filters).map((book) => (
                  <BookCard
                    key={book.id}
                    book={book}
                    savedBookIds={savedBookIds}
                    onAdd={setSelectedBook}
                    onDetails={handleOpenBook}
                  />
                ))}
              </div>

              {filterAndSortBooks(books, filters).length === 0 && (
                <div className="rounded-xl border border-border bg-oak p-8 text-center">
                  <BookOpen
                    size={30}
                    className="mx-auto mb-3 text-gold/70"
                  />

                  <p className="text-sm text-muted">
                    No encontramos libros que coincidan con los filtros seleccionados.
                  </p>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-xl border border-border bg-oak p-10 text-center">
              <BookOpen
                size={35}
                className="mx-auto mb-3 text-gold/70"
              />

              <h3 className="font-serif text-lg text-cream">
                No encontramos resultados
              </h3>

              <p className="mt-2 text-sm text-muted">
                Prueba con otro título o nombre de autor.
              </p>
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Recomendaciones */}
          <section className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-gold/25 bg-leather/30 text-gold">
                <Sparkles size={21} />
              </div>

              <div>
                <h2 className="font-serif text-2xl text-cream">
                  Recomendados para ti
                </h2>

                <p className="mt-1 text-sm text-muted">
                  Lecturas seleccionadas a partir de los temas de tu biblioteca.
                </p>
              </div>
            </div>

            {recommendationsLoading ? (
              <div className="flex items-center gap-3 rounded-xl border border-border bg-oak p-8 text-muted">
                <LoaderCircle size={20} className="animate-spin text-gold" />
                <span className="text-sm">Buscando lecturas para ti...</span>
              </div>
            ) : recommendationsError ? (
              <div
                role="status"
                className="rounded-xl border border-border bg-oak p-6 text-sm text-muted"
              >
                {recommendationsError}
              </div>
            ) : recommendedBooks.length > 0 ? (
              <>
                <p className="text-xs text-muted">
                  Basados en las materias de los libros que has guardado.
                </p>

                <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
                  {recommendedBooks.map((book) => (
                    <BookCard
                      key={book.id}
                      book={book}
                      savedBookIds={savedBookIds}
                      onAdd={setSelectedBook}
                      onDetails={handleOpenBook}
                      recommendationReason={book.recommendationReason}
                    />
                  ))}
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-border bg-oak p-6">
                <div className="flex items-start gap-3">
                  <BookOpen size={22} className="mt-0.5 shrink-0 text-gold" />

                  <div>
                    <h3 className="font-medium text-cream">
                      {savedBookIds.length === 0
                        ? 'Construye tu biblioteca'
                        : 'Todavía no tenemos recomendaciones'}
                    </h3>

                    <p className="mt-1 text-sm leading-relaxed text-muted">
                      {savedBookIds.length === 0
                        ? 'Agrega algunos libros a tu biblioteca. Así podremos descubrir temas que te interesan y sugerirte nuevas lecturas.'
                        : 'Necesitamos libros con materias identificadas para encontrar lecturas relacionadas. Sigue explorando el catálogo y vuelve más tarde.'}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Filtros después de las recomendaciones */}
          <AdvancedFilters
            filters={filters}
            hasActiveFilters={hasActiveFilters}
            onFiltersChange={setFilters}
            onReset={resetFilters}
          />

          {/* Navegación por géneros */}
          <nav
            aria-label="Explorar géneros literarios"
            className="rounded-xl border border-border bg-oak p-4"
          >
            <p className="mb-3 text-xs uppercase tracking-widest text-muted">
              Explorar por género
            </p>

            <div className="flex flex-wrap gap-2">
              {GENRES.map((genre) => (
                <a
                  key={genre.id}
                  href={`#${genre.id}`}
                  className="rounded-full border border-leather bg-leather/20 px-4 py-2 text-sm text-cream transition-colors hover:border-gold hover:bg-leather"
                >
                  {genre.name}
                </a>
              ))}
            </div>
          </nav>

          {genreError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-red-900/50 bg-oak p-5"
            >
              <div className="flex items-center gap-3">
                <AlertCircle
                  size={20}
                  className="shrink-0 text-red-400"
                />

                <p className="text-sm text-cream">
                  {genreError}
                </p>
              </div>

              <button
                type="button"
                onClick={() => window.location.reload()}
                className="shrink-0 text-sm text-gold hover:text-gold-light"
              >
                Recargar
              </button>
            </div>
          )}

          {/* Categorías */}
          <div className="space-y-12">
            {GENRES.map((genre) => (
              <GenreSection
                key={genre.id}
                genre={genre}
                books={genreBooks[genre.id] ?? []}
                loading={genreLoading}
                savedBookIds={savedBookIds}
                onAdd={setSelectedBook}
                onDetails={handleOpenBook}
                filters={filters}
              />
            ))}
          </div>
        </>
      )}

      {/* Mensaje de confirmación */}
      {successMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-[110] max-w-sm rounded-xl border border-gold/50 bg-oak px-5 py-4 text-cream shadow-xl"
        >
          <p className="text-sm">
            {successMessage}
          </p>

          <button
            type="button"
            onClick={() => setSuccessMessage('')}
            className="mt-2 text-xs text-gold hover:underline"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Modal para agregar libros */}
      {selectedBook && (
        <AddBookModal
          book={selectedBook}
          onClose={() => setSelectedBook(null)}
          onAdd={handleAddBook}
        />
      )}

      {/* Fuente del catálogo */}
      <p className="text-center text-xs text-muted">
        Información bibliográfica proporcionada por Open Library.
      </p>
    </div>
  )
}

export default Discover