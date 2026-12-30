
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Library,
  Plus,
  Sparkles,
  FileText,
  Globe2,
} from 'lucide-react'
import { Link } from 'react-router-dom'

import type { SavedBook } from '../types/book'
import { getSavedBooks } from '../services/localLibraryService'
import { getPdfThumbnail } from '../services/pdfStorageService'

const LIBRARY_UPDATED_EVENT = 'library-updated'
const STORAGE_KEY = 'library-open-house-books'

function getBookProgress(book: SavedBook): number {
  if (!book.totalPages || book.totalPages <= 0) {
    return 0
  }

  const currentPage = Math.max(book.currentPage || 0, 0)

  return Math.min(
    100,
    Math.round((currentPage / book.totalPages) * 100)
  )
}

function getStatusLabel(status: SavedBook['status']): string {
  switch (status) {
    case 'reading':
      return 'En progreso'
    case 'pending':
      return 'Pendiente'
    case 'finished':
      return 'Terminado'
    default:
      return 'Sin estado'
  }
}

function getStatusStyle(status: SavedBook['status']): string {
  switch (status) {
    case 'reading':
      return 'border-gold/30 bg-gold/10 text-gold'
    case 'pending':
      return 'border-border bg-leather/30 text-muted'
    case 'finished':
      return 'border-emerald-800/40 bg-emerald-950/30 text-emerald-400'
    default:
      return 'border-border text-muted'
  }
}

function isPdfBook(book: SavedBook): boolean {
  return book.source === 'pdf'
}

function getBookLink(book: SavedBook) {
  return {
    pathname: '/reader',
    state: { bookId: book.id },
  }
}

function Dashboard() {
  const [books, setBooks] = useState<SavedBook[]>([])
  const [pdfThumbnails, setPdfThumbnails] = useState<
    Record<string, string>
  >({})

  // Sincronizar el Dashboard con la biblioteca.
  useEffect(() => {
    const updateBooks = () => {
      setBooks(getSavedBooks())
    }

    updateBooks()

    window.addEventListener(
      LIBRARY_UPDATED_EVENT,
      updateBooks
    )

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        updateBooks()
      }
    }

    window.addEventListener(
      'storage',
      handleStorageChange
    )

    return () => {
      window.removeEventListener(
        LIBRARY_UPDATED_EVENT,
        updateBooks
      )

      window.removeEventListener(
        'storage',
        handleStorageChange
      )
    }
  }, [])

  // Recuperar miniaturas PDF desde IndexedDB.
  useEffect(() => {
    let cancelled = false
    const objectUrls: string[] = []

    async function loadPdfThumbnails() {
      const pdfBooks = books.filter(isPdfBook)

      if (pdfBooks.length === 0) {
        setPdfThumbnails({})
        return
      }

      const entries = await Promise.all(
        pdfBooks.map(async (book) => {
          try {
            const thumbnail = await getPdfThumbnail(book.id)

            if (!thumbnail) {
              return null
            }

            const imageUrl = URL.createObjectURL(thumbnail)

            objectUrls.push(imageUrl)

            return [book.id, imageUrl] as const
          } catch (error) {
            console.error(
              `No se pudo recuperar la portada de "${book.title}":`,
              error
            )

            return null
          }
        })
      )

      if (cancelled) {
        return
      }

      const thumbnails: Record<string, string> = {}

      entries.forEach((entry) => {
        if (!entry) return

        const [bookId, imageUrl] = entry
        thumbnails[bookId] = imageUrl
      })

      setPdfThumbnails(thumbnails)
    }

    void loadPdfThumbnails()

    return () => {
      cancelled = true

      objectUrls.forEach((url) => {
        URL.revokeObjectURL(url)
      })
    }
  }, [books])

  // Fecha actual.
  const currentDate = new Date().toLocaleDateString('es-HN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  // Estadísticas calculadas con datos reales.
  const statistics = useMemo(() => {
    const total = books.length

    const reading = books.filter(
      (book) => book.status === 'reading'
    )

    const pending = books.filter(
      (book) => book.status === 'pending'
    )

    const finished = books.filter(
      (book) => book.status === 'finished'
    )

    const pdf = books.filter(isPdfBook)

    const online = books.filter(
      (book) => !isPdfBook(book)
    )

    const completionPercentage = total
      ? Math.round((finished.length / total) * 100)
      : 0

    return {
      total,
      reading,
      pending,
      finished,
      pdf,
      online,
      completionPercentage,
    }
  }, [books])

  // Ordenar lecturas activas por última actividad conocida.
  const currentReadings = useMemo(() => {
    return books
      .filter((book) => book.status === 'reading')
      .sort((a, b) => {
        const aDate = (
          a as SavedBook & { lastReadAt?: string }
        ).lastReadAt ?? a.addedAt

        const bDate = (
          b as SavedBook & { lastReadAt?: string }
        ).lastReadAt ?? b.addedAt

        return (
          new Date(bDate).getTime() -
          new Date(aDate).getTime()
        )
      })
      .slice(0, 3)
  }, [books])

  // Últimos libros agregados.
  const recentBooks = useMemo(() => {
    return [...books]
      .sort(
        (a, b) =>
          new Date(b.addedAt).getTime() -
          new Date(a.addedAt).getTime()
      )
      .slice(0, 4)
  }, [books])

  function getCoverUrl(book: SavedBook): string | null {
    if (isPdfBook(book)) {
      return pdfThumbnails[book.id] ?? null
    }

    return book.coverUrl
  }

  const summaryCards = [
    {
      label: 'Libros en tu biblioteca',
      value: statistics.total,
      description: 'Tu colección personal',
      icon: Library,
    },
    {
      label: 'En progreso',
      value: statistics.reading.length,
      description: 'Historias que estás leyendo',
      icon: BookOpen,
    },
    {
      label: 'Pendientes',
      value: statistics.pending.length,
      description: 'Próximas lecturas',
      icon: Bookmark,
    },
    {
      label: 'Libros terminados',
      value: statistics.finished.length,
      description: 'Historias completadas',
      icon: CheckCircle2,
    },
  ]

  const collectionDistribution = [
    {
      label: 'Terminados',
      value: statistics.finished.length,
      color: 'bg-emerald-500',
    },
    {
      label: 'En progreso',
      value: statistics.reading.length,
      color: 'bg-gold',
    },
    {
      label: 'Pendientes',
      value: statistics.pending.length,
      color: 'bg-leather',
    },
  ]

  return (
    <div className="mx-auto max-w-7xl space-y-9 pb-10">

      {/* BIENVENIDA */}
      <section className="
        relative overflow-hidden rounded-2xl
        border border-border bg-oak
        p-6 sm:p-8 md:p-10
      ">
        <div className="relative z-10 max-w-2xl">
          <div className="mb-4 flex items-center gap-2 text-gold">
            <Sparkles size={18} />

            <span className="text-xs uppercase tracking-[0.2em]">
              Un mundo de historias te espera
            </span>
          </div>

          <p className="mb-3 text-sm capitalize text-muted">
            {currentDate}
          </p>

          <h1 className="
            font-serif text-3xl leading-tight
            text-cream md:text-5xl
          ">
            Cada libro es una puerta
            <span className="text-gold">
              {' '}a un nuevo mundo.
            </span>
          </h1>

          <p className="mt-5 max-w-xl leading-relaxed text-muted">
            Tu espacio personal para descubrir historias,
            organizar tus lecturas y disfrutar cada página
            a tu propio ritmo.
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              to="/discover"
              className="
                inline-flex items-center gap-3
                rounded-lg bg-gold px-5 py-3
                text-sm font-semibold text-ink
                transition-colors hover:bg-gold-light
              "
            >
              Descubrir libros
              <ArrowRight size={17} />
            </Link>

            <Link
              to="/library"
              className="
                inline-flex items-center gap-3
                rounded-lg border border-border
                px-5 py-3 text-sm text-cream
                transition-colors hover:border-gold/50
              "
            >
              Mi biblioteca
              <Library size={17} />
            </Link>
          </div>
        </div>

        <div className="
          pointer-events-none absolute
          -bottom-20 -right-10 text-gold
          opacity-[0.06]
        ">
          <BookOpen size={320} strokeWidth={0.7} />
        </div>
      </section>

      {/* RESUMEN GENERAL */}
      <section>
        <div className="mb-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-serif text-2xl text-cream">
              Tu actividad
            </h2>

            <p className="mt-1 text-sm text-muted">
              Un vistazo a tu biblioteca personal.
            </p>
          </div>

          <Link
            to="/statistics"
            className="
              inline-flex shrink-0 items-center gap-1
              text-sm text-gold hover:text-gold-light
            "
          >
            Ver estadísticas
            <ChevronRight size={17} />
          </Link>
        </div>

        <div className="
          grid grid-cols-1 gap-4
          sm:grid-cols-2 xl:grid-cols-4
        ">
          {summaryCards.map((card) => {
            const Icon = card.icon

            return (
              <article
                key={card.label}
                className="
                  rounded-xl border border-border
                  bg-oak p-5 transition-colors
                  hover:border-gold/40
                "
              >
                <div className="
                  flex h-11 w-11 items-center
                  justify-center rounded-lg
                  bg-leather/30
                ">
                  <Icon size={21} className="text-gold" />
                </div>

                <p className="mt-5 text-3xl font-semibold text-cream">
                  {card.value}
                </p>

                <p className="mt-1 text-sm text-muted">
                  {card.label}
                </p>

                <p className="mt-3 text-xs text-gold">
                  {card.description}
                </p>
              </article>
            )
          })}
        </div>
      </section>

      {/* LECTURAS Y COLECCIÓN */}
      <section className="
        grid grid-cols-1 gap-5 lg:grid-cols-3
      ">
        <article className="
          rounded-xl border border-border
          bg-oak p-5 sm:p-6 lg:col-span-2
        ">
          <div className="
            mb-6 flex items-center justify-between gap-3
          ">
            <div>
              <h2 className="font-serif text-xl text-cream">
                Continuar leyendo
              </h2>

              <p className="mt-1 text-xs text-muted">
                Retoma las historias que tienes en progreso.
              </p>
            </div>

            <Link
              to="/library"
              className="shrink-0 text-sm text-gold hover:text-gold-light"
            >
              Mis libros
            </Link>
          </div>

          {currentReadings.length > 0 ? (
            <div className="space-y-4">
              {currentReadings.map((book) => {
                const coverUrl = getCoverUrl(book)
                const progress = getBookProgress(book)

                return (
                  <div
                    key={book.id}
                    className="
                      flex flex-col gap-4 rounded-xl
                      border border-border bg-ink/30
                      p-4 sm:flex-row
                    "
                  >
                    <div className="
                      flex h-40 w-28 shrink-0 items-center
                      justify-center overflow-hidden
                      rounded-lg border border-gold/20
                      bg-ink
                    ">
                      {coverUrl ? (
                        <img
                          src={coverUrl}
                          alt={`Portada de ${book.title}`}
                          className={`h-full w-full ${isPdfBook(book)
                              ? 'object-contain'
                              : 'object-cover'
                            }`}
                        />
                      ) : (
                        <BookOpen
                          size={34}
                          className="text-gold/60"
                        />
                      )}
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="
                        flex items-center gap-2 text-xs text-gold
                      ">
                        {isPdfBook(book) ? (
                          <FileText size={13} />
                        ) : (
                          <Globe2 size={13} />
                        )}

                        {isPdfBook(book)
                          ? 'Documento PDF'
                          : 'Internet Archive'}
                      </div>

                      <h3 className="
                        mt-2 line-clamp-2 font-serif
                        text-lg text-cream
                      ">
                        {book.title}
                      </h3>

                      <p className="mt-1 text-sm text-muted">
                        {book.author}
                      </p>

                      {book.totalPages && book.totalPages > 0 ? (
                        <div className="mt-4">
                          <div className="
                            mb-2 flex justify-between text-xs
                          ">
                            <span className="text-muted">
                              Progreso
                            </span>

                            <span className="text-gold">
                              {progress}%
                            </span>
                          </div>

                          <div className="
                            h-2 overflow-hidden rounded-full bg-ink
                          ">
                            <div
                              className="
                                h-full rounded-full bg-gold
                                transition-all duration-500
                              "
                              style={{ width: `${progress}%` }}
                            />
                          </div>

                          <p className="mt-2 text-xs text-muted">
                            Página {book.currentPage} de {book.totalPages}
                          </p>
                        </div>
                      ) : (
                        <p className="mt-4 text-xs text-muted">
                          Progreso por páginas no disponible.
                        </p>
                      )}

                      <Link
                        to={getBookLink(book).pathname}
                        state={getBookLink(book).state}
                        className="
                          mt-4 inline-flex w-fit items-center
                          gap-2 text-sm text-gold
                          hover:text-gold-light
                        "
                      >
                        Abrir lectura
                        <ArrowRight size={16} />
                      </Link>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="
              flex flex-col items-center justify-center
              py-12 text-center
            ">
              <div className="mb-4 rounded-full bg-leather/30 p-4">
                <BookOpen size={32} className="text-gold" />
              </div>

              <h3 className="font-serif text-xl text-cream">
                Tu próxima historia te espera
              </h3>

              <p className="mt-2 max-w-sm text-sm text-muted">
                Todavía no tienes lecturas en progreso.
                Elige un libro y comienza una nueva aventura.
              </p>

              <Link
                to="/library"
                className="
                  mt-5 inline-flex items-center gap-2
                  text-sm text-gold hover:text-gold-light
                "
              >
                Ir a mi biblioteca
                <ArrowRight size={16} />
              </Link>
            </div>
          )}
        </article>

        {/* DISTRIBUCIÓN */}
        <article className="
          rounded-xl border border-border bg-oak p-6
        ">
          <div className="mb-5 flex items-center gap-2">
            <Clock3 size={21} className="text-gold" />

            <h2 className="font-serif text-xl text-cream">
              Tu colección
            </h2>
          </div>

          <p className="mb-6 text-sm leading-relaxed text-muted">
            Así se distribuyen actualmente tus libros.
          </p>

          <div className="space-y-6">
            {collectionDistribution.map((item) => {
              const percentage = statistics.total
                ? (item.value / statistics.total) * 100
                : 0

              return (
                <div key={item.label}>
                  <div className="
                    mb-2 flex justify-between text-sm
                  ">
                    <span className="text-muted">
                      {item.label}
                    </span>

                    <span className="text-cream">
                      {item.value}
                    </span>
                  </div>

                  <div className="
                    h-2 overflow-hidden rounded-full bg-ink
                  ">
                    <div
                      className={`h-full rounded-full ${item.color}`}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          <div className="mt-8 border-t border-border pt-6">
            <p className="text-sm text-muted">
              Colección completada
            </p>

            <p className="mt-2 font-serif text-3xl text-gold">
              {statistics.completionPercentage}%
            </p>

            <div className="
              mt-3 h-2 overflow-hidden rounded-full bg-ink
            ">
              <div
                className="
                  h-full rounded-full bg-gold
                  transition-all duration-500
                "
                style={{
                  width: `${statistics.completionPercentage}%`,
                }}
              />
            </div>
          </div>

          <div className="mt-8 border-t border-border pt-6">
            <h3 className="font-serif text-lg text-cream">
              Formatos disponibles
            </h3>

            <div className="mt-4 space-y-3">
              <div className="
                flex items-center justify-between text-sm
              ">
                <span className="
                  flex items-center gap-2 text-muted
                ">
                  <FileText size={16} className="text-gold" />
                  Documentos PDF
                </span>

                <span className="text-cream">
                  {statistics.pdf.length}
                </span>
              </div>

              <div className="
                flex items-center justify-between text-sm
              ">
                <span className="
                  flex items-center gap-2 text-muted
                ">
                  <Globe2 size={16} className="text-gold" />
                  Catálogo en línea
                </span>

                <span className="text-cream">
                  {statistics.online.length}
                </span>
              </div>
            </div>
          </div>

          <Link
            to="/statistics"
            className="
              mt-8 flex items-center justify-between
              border-t border-border pt-5
              text-sm text-gold hover:text-gold-light
            "
          >
            Consultar estadísticas
            <ChevronRight size={17} />
          </Link>
        </article>
      </section>

      {/* LIBROS RECIENTES */}
      <section>
        <div className="
          mb-5 flex items-center justify-between gap-4
        ">
          <div>
            <h2 className="font-serif text-2xl text-cream">
              Añadidos recientemente
            </h2>

            <p className="mt-1 text-sm text-muted">
              Tus últimas incorporaciones a la biblioteca.
            </p>
          </div>

          <Link
            to="/library"
            className="
              inline-flex shrink-0 items-center gap-1
              text-sm text-gold hover:text-gold-light
            "
          >
            Ver todos
            <ChevronRight size={17} />
          </Link>
        </div>

        {recentBooks.length > 0 ? (
          <div className="
            grid grid-cols-2 gap-4
            sm:grid-cols-3 lg:grid-cols-4
          ">
            {recentBooks.map((book) => {
              const coverUrl = getCoverUrl(book)

              return (
                <article
                  key={book.id}
                  className="
                    group rounded-xl border border-border
                    bg-oak p-3 transition-colors
                    hover:border-gold/50
                  "
                >
                  <Link
                    to="/reader"
                    state={{ bookId: book.id }}
                    className="block"
                  >
                    <div className="
                      flex aspect-[3/4] items-center
                      justify-center overflow-hidden
                      rounded-lg border border-gold/20
                      bg-ink
                    ">
                      {coverUrl ? (
                        <img
                          src={coverUrl}
                          alt={`Portada de ${book.title}`}
                          loading="lazy"
                          className={`
                            h-full w-full
                            ${isPdfBook(book)
                              ? 'object-contain'
                              : 'object-cover'
                            }
                            transition-transform duration-300
                            group-hover:scale-105
                          `}
                        />
                      ) : (
                        <BookOpen
                          size={42}
                          className="text-gold/60"
                        />
                      )}
                    </div>

                    <div className="mt-4">
                      <span className={`
                        inline-block rounded-full border
                        px-2 py-1 text-[10px]
                        ${getStatusStyle(book.status)}
                      `}>
                        {getStatusLabel(book.status)}
                      </span>

                      <h3 className="
                        mt-3 line-clamp-2 font-serif
                        text-base text-cream
                        transition-colors group-hover:text-gold
                      ">
                        {book.title}
                      </h3>

                      <p className="
                        mt-1 line-clamp-1 text-xs text-muted
                      ">
                        {book.author}
                      </p>

                      <div className="
                        mt-3 flex items-center gap-2
                        text-xs text-gold
                      ">
                        {isPdfBook(book) ? (
                          <FileText size={13} />
                        ) : (
                          <Globe2 size={13} />
                        )}

                        <span>
                          {isPdfBook(book)
                            ? 'PDF personal'
                            : 'Libro en línea'}
                        </span>
                      </div>
                    </div>
                  </Link>
                </article>
              )
            })}
          </div>
        ) : (
          <div className="
            rounded-xl border border-border
            bg-oak px-6 py-12 text-center
          ">
            <div className="
              mx-auto mb-4 flex h-14 w-14
              items-center justify-center
              rounded-full bg-leather/30
            ">
              <Bookmark size={26} className="text-gold" />
            </div>

            <h3 className="font-serif text-xl text-cream">
              Tu biblioteca está esperando
            </h3>

            <p className="
              mx-auto mt-2 max-w-md text-sm text-muted
            ">
              Todavía no has agregado libros.
              Descubre nuevas historias y comienza
              tu colección personal.
            </p>

            <Link
              to="/discover"
              className="
                mt-5 inline-flex items-center gap-2
                rounded-lg bg-gold px-5 py-3
                text-sm font-semibold text-ink
                transition-colors hover:bg-gold-light
              "
            >
              <Plus size={17} />
              Agregar mi primer libro
            </Link>
          </div>
        )}
      </section>

      {/* MENSAJE FINAL */}
      <section className="
     mt-10 rounded-xl border border-border
    bg-oak px-6 py-10 text-center
    ">
        <div className="
          mx-auto mb-5 flex h-12 w-12
          items-center justify-center
          rounded-full bg-leather/30
        ">
          <Sparkles size={23} className="text-gold" />
        </div>

        <h2 className="
          font-serif text-xl text-cream sm:text-2xl
        ">
          Cada página es un nuevo descubrimiento.
        </h2>

        <p className="
          mx-auto mt-3 max-w-xl text-sm
          leading-relaxed text-muted
        ">
          No se trata de leer más rápido, sino de disfrutar
          cada historia. Continúa construyendo tu propio
          universo de libros, una página a la vez.
        </p>
      </section>
    </div>
  )
}

export default Dashboard