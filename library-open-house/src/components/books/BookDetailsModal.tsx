
import { useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  Calendar,
  X,
  PlusCircle,
  ExternalLink,
  LoaderCircle,
  AlertCircle,
  Tag,
} from 'lucide-react'

import type { Book } from '../../types/book'
import { getBookAvailability } from '../../services/bookAvailabilityService'

interface BookDetailsModalProps {
  book: Book
  onClose: () => void
  onAdd: (book: Book) => void
}

interface WorkDetails {
  description: string | null
  subjects: string[]
  firstPublishDate: string | null
}

interface OpenLibraryWorkResponse {
  description?: string | { value?: string }
  subjects?: string[]
  first_publish_date?: string
}

function BookDetailsModal({
  book,
  onClose,
  onAdd,
}: BookDetailsModalProps) {
  const [details, setDetails] = useState<WorkDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Estados para controlar las transiciones.
  const [isVisible, setIsVisible] = useState(false)
  const [isClosing, setIsClosing] = useState(false)

  const closeTimeoutRef = useRef<number | null>(null)

  const availability = getBookAvailability(book)

  // Animación de apertura.
  useEffect(() => {
    const animationFrame = window.requestAnimationFrame(() => {
      setIsVisible(true)
    })

    return () => {
      window.cancelAnimationFrame(animationFrame)

      if (closeTimeoutRef.current !== null) {
        window.clearTimeout(closeTimeoutRef.current)
      }
    }
  }, [])

  // Cierre con transición.
  function handleClose() {
    if (isClosing) return

    setIsClosing(true)
    setIsVisible(false)

    closeTimeoutRef.current = window.setTimeout(() => {
      onClose()
    }, 450)
  }

  // Cerrar con Escape.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        handleClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isClosing])

  // Obtener información de Open Library.
  useEffect(() => {
    let active = true

    async function loadDetails() {
      try {
        setLoading(true)
        setError('')

        const response = await fetch(
          `https://openlibrary.org${book.id}.json`
        )

        if (!response.ok) {
          throw new Error('No se pudieron cargar los detalles.')
        }

        const data: OpenLibraryWorkResponse = await response.json()

        const description =
          typeof data.description === 'string'
            ? data.description
            : data.description?.value ?? null

        if (active) {
          setDetails({
            description,
            subjects: data.subjects ?? [],
            firstPublishDate: data.first_publish_date ?? null,
          })
        }
      } catch {
        if (active) {
          setError(
            'No pudimos obtener toda la información de este libro.'
          )
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    if (book.id.startsWith('/works/')) {
      void loadDetails()
    } else {
      setError('No se encontró un identificador válido para esta obra.')
      setLoading(false)
    }

    return () => {
      active = false
    }
  }, [book.id])

  function getAvailabilityLabel() {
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

  function getAvailabilityColor() {
    switch (availability.status) {
      case 'readable':
        return 'bg-green-950/40 text-green-400'

      case 'preview':
        return 'bg-blue-950/40 text-blue-400'

      case 'borrow':
        return 'bg-amber-950/40 text-amber-400'

      case 'restricted':
        return 'bg-red-950/40 text-red-400'

      default:
        return 'bg-neutral-800 text-neutral-400'
    }
  }

  // Retrasos progresivos para la aparición de los elementos.
  const getRevealStyle = (delay: number) => ({
    transitionDelay: isVisible ? `${delay}ms` : '0ms',
  })

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md transition-[opacity,backdrop-filter] duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0 ${
        isVisible ? 'opacity-100' : 'opacity-0'
      }`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          handleClose()
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="book-details-title"
        className={`relative isolate max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-gold/20 bg-oak shadow-[0_25px_80px_rgba(0,0,0,0.65),0_0_35px_rgba(198,158,90,0.08)] transition-[opacity,transform] duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0 ${
          isVisible && !isClosing
            ? 'translate-y-0 scale-100 opacity-100'
            : 'translate-y-6 scale-[0.96] opacity-0'
        }`}
      >
        {/* Iluminación ambiental dorada */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 rounded-2xl bg-[radial-gradient(ellipse_at_top_left,rgba(198,158,90,0.09),transparent_45%)]"
        />

        {/* Botón de cierre */}
        <button
          type="button"
          onClick={handleClose}
          aria-label="Cerrar ficha"
          className="absolute right-4 top-4 z-20 rounded-full border border-border bg-ink/80 p-2 text-muted backdrop-blur-sm transition-all duration-300 hover:rotate-90 hover:border-gold/50 hover:bg-leather/40 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold motion-reduce:transition-none"
        >
          <X size={20} />
        </button>

        <div className="relative z-10 grid gap-7 p-6 sm:grid-cols-[190px_1fr] sm:p-8">

          {/* Portada */}
          <div
            className={`transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0 ${
              isVisible
                ? 'translate-y-0 scale-100 opacity-100'
                : 'translate-y-5 scale-[0.94] opacity-0'
            }`}
            style={getRevealStyle(70)}
          >
            <div className="group relative aspect-[3/4] overflow-hidden rounded-xl border border-gold/15 bg-ink shadow-[0_12px_30px_rgba(0,0,0,0.4)]">
              {book.coverUrl ? (
                <img
                  src={book.coverUrl}
                  alt={`Portada de ${book.title}`}
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] motion-reduce:transition-none"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-gold">
                  <BookOpen size={48} />
                  <span className="text-xs text-muted">
                    Sin portada
                  </span>
                </div>
              )}

              <div className="pointer-events-none absolute inset-0 border border-white/5" />
            </div>

            <div
              className={`mt-4 transition-all duration-500 ease-out motion-reduce:duration-0 ${
                isVisible
                  ? 'translate-y-0 opacity-100'
                  : 'translate-y-3 opacity-0'
              }`}
              style={getRevealStyle(180)}
            >
              <span
                className={`inline-block rounded-md px-3 py-2 text-xs ${getAvailabilityColor()}`}
                title={availability.message}
              >
                {getAvailabilityLabel()}
              </span>
            </div>
          </div>

          {/* Información del libro */}
          <div className="space-y-5">

            {/* Encabezado */}
            <div
              className={`transition-all duration-600 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0 ${
                isVisible
                  ? 'translate-y-0 opacity-100'
                  : 'translate-y-4 opacity-0'
              }`}
              style={getRevealStyle(130)}
            >
              <p className="mb-2 text-xs uppercase tracking-[0.2em] text-gold">
                Ficha bibliográfica
              </p>

              <h2
                id="book-details-title"
                className="pr-8 font-serif text-2xl text-cream sm:text-3xl"
              >
                {book.title}
              </h2>

              <p className="mt-2 text-sm text-muted">
                {book.author}
              </p>
            </div>

            {/* Información editorial */}
            <div
              className={`flex flex-wrap gap-4 text-xs text-muted transition-all duration-600 ease-out motion-reduce:duration-0 ${
                isVisible
                  ? 'translate-y-0 opacity-100'
                  : 'translate-y-3 opacity-0'
              }`}
              style={getRevealStyle(200)}
            >
              {book.publishedYear && (
                <span className="flex items-center gap-2">
                  <Calendar size={15} className="text-gold" />
                  Publicado en {book.publishedYear}
                </span>
              )}

              {book.numberOfPages && (
                <span className="flex items-center gap-2">
                  <BookOpen size={15} className="text-gold" />
                  {book.numberOfPages} páginas aproximadamente
                </span>
              )}
            </div>

            {/* Sinopsis */}
            <div
              className={`border-t border-border pt-5 transition-all duration-600 ease-out motion-reduce:duration-0 ${
                isVisible
                  ? 'translate-y-0 opacity-100'
                  : 'translate-y-3 opacity-0'
              }`}
              style={getRevealStyle(260)}
            >
              <h3 className="mb-3 font-serif text-lg text-cream">
                Sobre este libro
              </h3>

              {loading ? (
                <div className="flex items-center gap-3 py-4 text-sm text-muted">
                  <LoaderCircle
                    size={18}
                    className="animate-spin text-gold"
                  />
                  Consultando información...
                </div>
              ) : error ? (
                <div className="flex items-start gap-2 text-sm text-muted">
                  <AlertCircle
                    size={17}
                    className="mt-0.5 shrink-0 text-amber-400"
                  />
                  <p>{error}</p>
                </div>
              ) : details?.description ? (
                <p className="whitespace-pre-line text-sm leading-7 text-muted">
                  {details.description}
                </p>
              ) : (
                <p className="text-sm leading-7 text-muted">
                  Todavía no hay una descripción disponible para
                  esta obra en Open Library.
                </p>
              )}

              {details?.firstPublishDate && (
                <p className="mt-3 text-xs text-muted">
                  Primera publicación: {details.firstPublishDate}
                </p>
              )}
            </div>

            {/* Temas */}
            {!loading &&
              details?.subjects &&
              details.subjects.length > 0 && (
                <div
                  className={`border-t border-border pt-5 transition-all duration-600 ease-out motion-reduce:duration-0 ${
                    isVisible
                      ? 'translate-y-0 opacity-100'
                      : 'translate-y-3 opacity-0'
                  }`}
                  style={getRevealStyle(320)}
                >
                  <h3 className="mb-3 flex items-center gap-2 font-serif text-lg text-cream">
                    <Tag size={17} className="text-gold" />
                    Temas y categorías
                  </h3>

                  <div className="flex flex-wrap gap-2">
                    {details.subjects.slice(0, 12).map((subject) => (
                      <span
                        key={subject}
                        className="rounded-full border border-leather bg-leather/20 px-3 py-1.5 text-xs text-muted transition-colors duration-300 hover:border-gold/40 hover:text-gold motion-reduce:transition-none"
                      >
                        {subject}
                      </span>
                    ))}
                  </div>
                </div>
              )}

            {/* Disponibilidad */}
            <div
              className={`border-t border-border pt-5 transition-all duration-600 ease-out motion-reduce:duration-0 ${
                isVisible
                  ? 'translate-y-0 opacity-100'
                  : 'translate-y-3 opacity-0'
              }`}
              style={getRevealStyle(380)}
            >
              <p className="mb-2 text-xs uppercase tracking-wider text-gold">
                Disponibilidad digital
              </p>

              <p className="text-sm leading-6 text-muted">
                {availability.message}
              </p>
            </div>

            {/* Acciones */}
            <div
              className={`flex flex-col gap-3 pt-2 transition-all duration-600 ease-out motion-reduce:duration-0 sm:flex-row ${
                isVisible
                  ? 'translate-y-0 opacity-100'
                  : 'translate-y-3 opacity-0'
              }`}
              style={getRevealStyle(440)}
            >
              <button
                type="button"
                onClick={() => onAdd(book)}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-gold px-4 py-3 text-sm font-semibold text-ink shadow-[0_4px_18px_rgba(198,158,90,0.12)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-gold-light hover:shadow-[0_8px_25px_rgba(198,158,90,0.2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold motion-reduce:transition-none"
              >
                <PlusCircle size={17} />
                Agregar a mi biblioteca
              </button>

              <a
                href={book.openLibraryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 rounded-lg border border-leather px-4 py-3 text-sm text-cream transition-all duration-300 hover:-translate-y-0.5 hover:border-gold hover:bg-leather/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold motion-reduce:transition-none"
              >
                Open Library
                <ExternalLink size={15} />
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

export default BookDetailsModal