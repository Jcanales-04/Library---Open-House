
import type {
  Book,
  BookAvailability,
} from '../types/book'

export type BookAvailabilityStatus =
  | 'readable'
  | 'preview'
  | 'borrow'
  | 'restricted'
  | 'unavailable'
  | 'unknown'

export interface BookAvailabilityResult {
  status: BookAvailabilityStatus

  archiveId: string | null

  availabilityIdentifier: string | null

  isArchiveIdVerified: boolean

  canRead: boolean
  canBrowse: boolean
  canBorrow: boolean

  isRestricted: boolean
  isPrintDisabled: boolean

  message: string
}

function getValidatedArchiveId(
  availability?: BookAvailability,
  archiveIds: string[] = []
): string | null {
  const identifier = availability?.identifier?.trim()

  if (!identifier) {
    return null
  }

  return archiveIds.includes(identifier)
    ? identifier
    : null
}

export function checkBookAvailability(
  availability?: BookAvailability,
  archiveIds: string[] = []
): BookAvailabilityResult {
  const availabilityIdentifier =
    availability?.identifier?.trim() || null

  const archiveId = getValidatedArchiveId(
    availability,
    archiveIds
  )

  const isArchiveIdVerified = archiveId !== null

  if (!availability) {
    return {
      status: archiveIds.length > 0 ? 'unknown' : 'unavailable',
      archiveId: null,
      availabilityIdentifier: null,
      isArchiveIdVerified: false,
      canRead: false,
      canBrowse: false,
      canBorrow: false,
      isRestricted: false,
      isPrintDisabled: false,
      message:
        'No tenemos información suficiente para validar la edición.',
    }
  }

  const canRead = availability.is_readable === true

  const canBrowse =
    availability.available_to_browse === true ||
    availability.is_browseable === true ||
    availability.is_previewable === true

  const canBorrow =
    availability.available_to_borrow === true

  const isRestricted =
    availability.is_restricted === true

  const isPrintDisabled =
    availability.is_printdisabled === true

  const baseResult = {
    archiveId,
    availabilityIdentifier,
    isArchiveIdVerified,
    canRead,
    canBrowse,
    canBorrow,
    isRestricted,
    isPrintDisabled,
  }

  if (canRead) {
    return {
      ...baseResult,
      status: 'readable',
      message: isArchiveIdVerified
        ? 'Esta edición permite lectura digital y su identificador ha sido validado.'
        : 'La disponibilidad indica lectura digital, pero no hemos podido validar su identificador de Internet Archive.',
    }
  }

  if (canBorrow) {
    return {
      ...baseResult,
      status: 'borrow',
      message: isArchiveIdVerified
        ? 'Esta edición permite solicitar un préstamo digital.'
        : 'La disponibilidad indica un préstamo digital, pero no hemos podido validar su identificador.',
    }
  }

  if (canBrowse) {
    return {
      ...baseResult,
      status: 'preview',
      message: isRestricted
        ? 'Puedes consultar una vista previa, pero existen restricciones de acceso.'
        : 'Puedes consultar una vista previa de esta edición.',
    }
  }

  if (isRestricted) {
    return {
      ...baseResult,
      status: 'restricted',
      message: 'Esta edición tiene restricciones de acceso.',
    }
  }

  return {
    ...baseResult,
    status: 'unavailable',
    message: 'No hay lectura digital disponible actualmente.',
  }
}

export function getBookAvailability(
  book: Book
): BookAvailabilityResult {
  return checkBookAvailability(
    book.availability,
    book.archiveIds ?? []
  )
}