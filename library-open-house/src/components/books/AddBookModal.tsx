import { useEffect } from 'react'

import {
  X,
  BookOpen,
  Bookmark,
  Sparkles,
} from 'lucide-react'

import type {
  Book,
  ReadingStatus,
} from '../../types/book'

interface AddBookModalProps {
  book: Book
  onClose: () => void
  onAdd: (status: ReadingStatus) => void
}

function AddBookModal({
  book,
  onClose,
  onAdd,
}: AddBookModalProps) {

  // Cerrar ventana con Escape
  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleEscape)

    return () => {
      window.removeEventListener('keydown', handleEscape)
    }
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
    >

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className="w-full max-w-md bg-ink border border-border rounded-2xl shadow-2xl overflow-hidden"
      >

        {/* Encabezado */}
        <div className="flex items-center justify-between p-5 border-b border-border">

          <div>
            <span className="text-xs text-gold uppercase tracking-widest">
              Mi biblioteca
            </span>

            <h2
              id="modal-title"
              className="font-serif text-xl text-cream mt-1"
            >
              Agregar libro
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="text-muted hover:text-cream transition-colors"
          >
            <X size={21} />
          </button>

        </div>

        {/* Información del libro */}
        <div className="p-5">

          <div className="flex gap-4 items-center">

            <div className="w-20 h-28 shrink-0 bg-oak rounded-lg overflow-hidden">

              {book.coverUrl ? (
                <img
                  src={book.coverUrl}
                  alt={`Portada de ${book.title}`}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <BookOpen className="text-gold" size={30} />
                </div>
              )}

            </div>

            <div className="min-w-0">

              <h3 className="font-serif text-cream font-semibold text-lg">
                {book.title}
              </h3>

              <p className="text-muted text-sm mt-2">
                {book.author}
              </p>

              {book.publishedYear && (
                <p className="text-muted text-xs mt-2">
                  {book.publishedYear}
                </p>
              )}

            </div>

          </div>

          <div className="border-t border-border my-6" />

          <h3 className="text-cream font-medium mb-2">
            ¿Qué deseas hacer con este libro?
          </h3>

          <p className="text-muted text-sm mb-5">
            Elige cómo quieres organizar tu próxima lectura.
          </p>

          {/* Comenzar a leer */}
          <button
            type="button"
            onClick={() => onAdd('reading')}
            className="w-full flex items-center gap-4 p-4 rounded-xl border border-border bg-oak hover:border-gold hover:bg-leather/30 transition-all text-left group"
          >

            <div className="w-11 h-11 rounded-lg bg-leather flex items-center justify-center text-gold">
              <BookOpen size={22} />
            </div>

            <div className="flex-1">

              <p className="text-cream font-medium">
                Comenzar a leer
              </p>

              <p className="text-muted text-xs mt-1">
                Agregar como libro en progreso.
              </p>

            </div>

            <Sparkles
              size={18}
              className="text-muted group-hover:text-gold"
            />

          </button>

          {/* Guardar para después */}
          <button
            type="button"
            onClick={() => onAdd('pending')}
            className="w-full flex items-center gap-4 p-4 rounded-xl border border-border bg-oak hover:border-gold hover:bg-leather/30 transition-all text-left group mt-3"
          >

            <div className="w-11 h-11 rounded-lg bg-leather flex items-center justify-center text-gold">
              <Bookmark size={22} />
            </div>

            <div className="flex-1">

              <p className="text-cream font-medium">
                Guardar para después
              </p>

              <p className="text-muted text-xs mt-1">
                Agregar como lectura pendiente.
              </p>

            </div>

            <Bookmark
              size={18}
              className="text-muted group-hover:text-gold"
            />

          </button>

        </div>

        {/* Pie */}
        <div className="px-5 py-4 border-t border-border">

          <p className="text-center text-xs text-muted">
            Tu biblioteca personal se guarda en este dispositivo.
          </p>

        </div>

      </div>

    </div>
  )
}

export default AddBookModal