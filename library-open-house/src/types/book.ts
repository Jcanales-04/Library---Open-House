
// Información de disponibilidad digital.
export interface BookAvailability {
  identifier?: string
  status?: string
  available_to_browse?: boolean
  available_to_borrow?: boolean
  available_to_waitlist?: boolean
  is_browseable?: boolean
  is_lendable?: boolean
  is_previewable?: boolean
  is_printdisabled?: boolean
  is_readable?: boolean
  is_restricted?: boolean
  isbn?: string
  openlibrary_edition?: string
  openlibrary_work?: string
}

// Información general de un libro.
export interface Book {
  id: string
  title: string
  author: string
  coverUrl: string | null
  publishedYear: number | null
  openLibraryUrl: string
  hasFullText: boolean
  ebookAccess?: string

  // Información de Internet Archive.
  archiveIds?: string[]

  // Información para autores y géneros.
  authorKeys?: string[]
  subjects?: string[]

  // Número de páginas conocido por Open Library.
  numberOfPages?: number | null

  // Información de disponibilidad digital.
  availability?: BookAvailability
}

// Datos originales recibidos desde Open Library.
export interface OpenLibraryBook {
  key: string
  title: string
  author_name?: string[]
  author_key?: string[]
  cover_i?: number
  first_publish_year?: number
  has_fulltext?: boolean
  ebook_access?: string

  // Identificadores de Internet Archive.
  ia?: string[]

  // Materias o temas del libro.
  subject?: string[]

  // Información adicional.
  number_of_pages_median?: number
  public_scan_b?: boolean

  // Información de disponibilidad digital.
  availability?: BookAvailability
}

// Respuesta de búsqueda de Open Library.
export interface OpenLibraryResponse {
  numFound: number
  docs: OpenLibraryBook[]
}

// -----------------------------------------
// NUEVOS TIPOS PARA LAS FICHAS DE LIBROS
// -----------------------------------------

// Descripción de una obra en Open Library.
// La API puede devolver un texto o un objeto con value.
export type OpenLibraryDescription =
  | string
  | {
      value: string
      type?: string
    }

// Referencia de un autor dentro de una obra.
export interface OpenLibraryAuthorReference {
  author?: {
    key: string
  }
  type?: {
    key: string
  }
}

// Información de una obra.
export interface OpenLibraryWork {
  key: string
  title?: string
  description?: OpenLibraryDescription
  subjects?: string[]
  covers?: number[]
  authors?: OpenLibraryAuthorReference[]
  first_publish_date?: string
}

// Información de un autor.
export interface OpenLibraryAuthor {
  key: string
  name?: string
  bio?: OpenLibraryDescription
  personal_name?: string
  birth_date?: string
  death_date?: string
}

// Información de una edición.
export interface OpenLibraryEdition {
  key: string
  title?: string
  publishers?: string[]
  publish_date?: string
  isbn_10?: string[]
  isbn_13?: string[]
  number_of_pages?: number
  languages?: Array<{
    key: string
  }>
  physical_format?: string
  covers?: number[]
}

// Respuesta de la consulta de ediciones.
export interface OpenLibraryEditionsResponse {
  size: number
  entries: OpenLibraryEdition[]
}

// Información bibliográfica completa para la ficha.
export interface BookDetailData {
  work: OpenLibraryWork
  editions: OpenLibraryEdition[]
  authors: OpenLibraryAuthor[]
}

// Estados de lectura.
export type ReadingStatus =
  | 'pending'
  | 'reading'
  | 'finished'

// Procedencia del libro.
export type BookSource =
  | 'openlibrary'
  | 'pdf'

// Información de un libro guardado.
export interface SavedBook extends Book {
  status: ReadingStatus
  addedAt: string
  currentPage: number
  totalPages: number | null

  // Información adicional para archivos PDF.
  source?: BookSource
  pdfFileName?: string
  lastReadAt?: string
}