
import type { BookAvailability } from './book'

// Modalidades de lectura disponibles en Open House.
export type ReaderSource =
  | 'pdf'
  | 'internet-archive'

// Tipos de acceso que puede tener una edición digital.
export type ReaderAccessMode =
  | 'full'
  | 'preview'
  | 'borrow'
  | 'restricted'
  | 'unavailable'
  | 'unknown'

// Estado general del lector.
export type ReaderStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'error'

// Información necesaria para abrir un libro de Internet Archive.
export interface InternetArchiveBook {
  archiveId: string
  openLibraryWorkKey?: string
  openLibraryEditionKey?: string
  title: string
  author: string
  coverUrl: string | null
  availability?: BookAvailability
  accessMode: ReaderAccessMode
}

// Información de navegación hacia el lector.
export interface ReaderNavigationState {
  bookId: string
  source: ReaderSource
}

// Progreso de lectura.
export interface ReaderProgress {
  currentPage: number
  totalPages: number | null
  updatedAt?: string
}

// Configuración general de una sesión de lectura.
export interface ReaderSession {
  source: ReaderSource
  status: ReaderStatus
  title: string
  author: string
  currentPage: number
  totalPages: number | null
  errorMessage?: string
}

// Resultado de una comprobación de acceso.
export interface ReaderAccessResult {
  canOpen: boolean
  accessMode: ReaderAccessMode
  message: string
}
