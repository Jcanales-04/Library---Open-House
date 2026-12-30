
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  BookOpen,
  BookPlus,
  CalendarDays,
  ExternalLink,
  Globe,
  Library,
  LoaderCircle,
  UserRound,
} from 'lucide-react'
import { toast } from 'sonner'

import type {
  Book,
  BookDetailData,
  OpenLibraryDescription,
  SavedBook,
} from '../types/book'

import {
  getBookDetailData,
} from '../services/openLibraryService'

import {
  addBookToLibrary,
  getSavedBooks,
} from '../services/localLibraryService'

// Convertir la descripción de Open Library a texto.
function getDescription(
  description?: OpenLibraryDescription
): string {
  if (!description) {
    return 'No hay una descripción disponible para esta obra.'
  }

  if (typeof description === 'string') {
    return description
  }

  return description.value
}

// Obtener el año de una fecha.
function getYear(date?: string): number | null {
  if (!date) return null

  const match = date.match(/\d{4}/)

  return match ? Number(match[0]) : null
}

// Convertir una clave de idioma en un nombre legible.
function getLanguageName(key: string): string {
  const languageCode = key.split('/').pop()

  const languages: Record<string, string> = {
    spa: 'Español',
    eng: 'Inglés',
    fre: 'Francés',
    ger: 'Alemán',
    ita: 'Italiano',
    por: 'Portugués',
  }

  return languageCode
    ? languages[languageCode] ?? languageCode.toUpperCase()
    : 'No especificado'
}

function BookDetail() {
  const { bookId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()

  // Recuperar el libro original si Discover envió sus datos.
  const originalBook = (
    location.state as { book?: Book } | null
  )?.book

  const [detail, setDetail] = useState<BookDetailData | null>(null)
  const [savedBooks, setSavedBooks] = useState<SavedBook[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Consultar la información bibliográfica.
  useEffect(() => {
    if (!bookId) {
      setError('No se proporcionó un identificador de libro.')
      setLoading(false)
      return
    }

    let isMounted = true

    async function loadBookDetails() {
      try {
        setLoading(true)
        setError(null)

        const data = await getBookDetailData(bookId!)

        if (isMounted) {
          setDetail(data)
        }
      } catch (error) {
        console.error(
          'Error al cargar la ficha del libro:',
          error
        )

        if (isMounted) {
          setError(
            'No pudimos obtener la información del libro. Intenta nuevamente.'
          )
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    loadBookDetails()

    return () => {
      isMounted = false
    }
  }, [bookId])

  // Mantener sincronizado el estado de la biblioteca.
  useEffect(() => {
    const updateSavedBooks = () => {
      setSavedBooks(getSavedBooks())
    }

    updateSavedBooks()

    window.addEventListener(
      'library-updated',
      updateSavedBooks
    )

    return () => {
      window.removeEventListener(
        'library-updated',
        updateSavedBooks
      )
    }
  }, [])

  const savedBook = savedBooks.find(
    (book) => book.id === bookId
  )

  // Preparar el libro para agregarlo a la biblioteca.
  function handleAddToLibrary() {
    if (!detail) return

    const work = detail.work

    const authorNames = detail.authors
      .map((author) => author.name)
      .filter((name): name is string => Boolean(name))

    const book: Book = originalBook ?? {
      id: work.key,
      title: work.title ?? 'Título desconocido',
      author: authorNames.length > 0
        ? authorNames.join(', ')
        : 'Autor desconocido',
      coverUrl: work.covers?.[0]
        ? `https://covers.openlibrary.org/b/id/${work.covers[0]}-L.jpg`
        : null,
      publishedYear: getYear(work.first_publish_date),
      openLibraryUrl: `https://openlibrary.org${work.key}`,
      hasFullText: false,
      archiveIds: [],
      authorKeys: work.authors?.map(
        (author) => author.author?.key ?? ''
      ).filter(Boolean) ?? [],
      subjects: work.subjects ?? [],
      numberOfPages: detail.editions[0]?.number_of_pages ?? null,
    }

    const wasAdded = addBookToLibrary(book, 'pending')

    if (wasAdded) {
      setSavedBooks(getSavedBooks())
      toast.success('Libro agregado a tu biblioteca.')
    } else {
      toast.info('Este libro ya está en tu biblioteca.')
    }
  }

  // Pantalla de carga.
  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-amber-700">
          <LoaderCircle
            size={38}
            className="animate-spin"
          />
          <p className="text-sm">
            Consultando información bibliográfica...
          </p>
        </div>
      </main>
    )
  }

  // Pantalla de error.
  if (error || !detail) {
    return (
      <main className="min-h-screen px-6 py-16">
        <div className="max-w-xl mx-auto text-center">
          <BookOpen
            size={44}
            className="mx-auto mb-4 text-amber-700"
          />

          <h1 className="text-2xl font-serif text-amber-950 dark:text-amber-100">
            No encontramos este libro
          </h1>

          <p className="mt-3 text-sm text-stone-600 dark:text-stone-400">
            {error}
          </p>

          <button
            onClick={() => navigate(-1)}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-amber-800 px-5 py-3 text-white hover:bg-amber-900 transition"
          >
            <ArrowLeft size={17} />
            Volver
          </button>
        </div>
      </main>
    )
  }

  const { work, editions, authors } = detail

  const description = getDescription(work.description)

  const coverId =
    work.covers?.[0] ??
    editions.find((edition) => edition.covers?.length)?.covers?.[0]

  const coverUrl = originalBook?.coverUrl ??
    (coverId
      ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`
      : null)

  const authorNames = authors
    .map((author) => author.name)
    .filter((name): name is string => Boolean(name))

  const title = work.title ?? 'Título desconocido'

  const featuredEdition = editions[0]
  const featuredLanguage = featuredEdition?.languages?.[0]
    ? getLanguageName(featuredEdition.languages[0].key)
    : null

  return (
    <main className="min-h-screen bg-[#f4efe5] px-4 py-6 text-stone-900 dark:bg-[#171411] dark:text-stone-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        {/* Navegación */}
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="group mb-7 inline-flex items-center gap-2 rounded-full border border-amber-950/10 bg-white/60 px-4 py-2 text-sm text-stone-600 transition hover:border-amber-800/30 hover:text-amber-900 dark:border-amber-100/10 dark:bg-stone-900/60 dark:text-stone-300 dark:hover:text-amber-300"
        >
          <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" />
          Volver al catálogo
        </button>

        {/* Encabezado editorial */}
        <section className="relative isolate overflow-hidden rounded-[2rem] border border-amber-950/10 bg-gradient-to-br from-[#e8dcc6] via-[#f2eadc] to-[#d9c6a7] p-6 shadow-[0_24px_70px_-40px_rgba(65,42,18,0.45)] dark:border-amber-100/10 dark:from-[#30271e] dark:via-[#241f19] dark:to-[#1b1814] sm:p-9 lg:p-12">
          <div className="pointer-events-none absolute -right-24 -top-28 -z-10 h-80 w-80 rounded-full bg-amber-700/10 blur-3xl dark:bg-amber-500/10" />
          <div className="pointer-events-none absolute -bottom-36 left-1/3 -z-10 h-72 w-72 rounded-full bg-orange-900/10 blur-3xl" />

          <div className="grid items-center gap-9 md:grid-cols-[minmax(220px,290px)_1fr] lg:gap-14">
            {/* Portada */}
            <div className="mx-auto w-full max-w-[250px] md:max-w-[290px]">
              <div className="relative rounded-xl bg-[#8b6a43]/20 p-2 shadow-[0_25px_55px_-20px_rgba(40,25,10,0.65)] ring-1 ring-black/10 dark:bg-black/20 dark:ring-white/10">
                <div className="overflow-hidden rounded-lg bg-[#ded2bd] dark:bg-stone-800">
                  {coverUrl ? (
                    <img
                      src={coverUrl}
                      alt={`Portada de ${title}`}
                      className="aspect-[2/3] w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-[2/3] flex-col items-center justify-center gap-5 bg-gradient-to-br from-[#d8c6a8] to-[#b79a70] p-7 text-[#59452d] dark:from-[#51402d] dark:to-[#30271e] dark:text-amber-100">
                      <BookOpen size={58} strokeWidth={1.2} />
                      <span className="text-center font-serif text-xl font-semibold">{title}</span>
                    </div>
                  )}
                </div>
              </div>
              <a
                href={`https://openlibrary.org${work.key}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 flex items-center justify-center gap-2 rounded-xl border border-amber-950/20 bg-white/40 px-4 py-3 text-sm font-medium text-amber-950 transition hover:bg-white/70 dark:border-amber-100/15 dark:bg-white/5 dark:text-amber-200 dark:hover:bg-white/10"
              >
                Ver en Open Library <ExternalLink size={15} />
              </a>
            </div>

            {/* Información principal */}
            <div className="flex min-w-0 flex-col">
              <div className="mb-5 flex items-center gap-3">
                <span className="h-px w-8 bg-amber-800/70 dark:bg-amber-400/70" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-amber-900/80 dark:text-amber-400">
                  Biblioteca · Ficha bibliográfica
                </span>
              </div>

              <h1 className="max-w-3xl break-words font-serif text-4xl font-semibold leading-[1.08] tracking-tight text-[#2b2118] dark:text-[#f4e7d0] sm:text-5xl lg:text-6xl">
                {title}
              </h1>

              <p className="mt-5 flex items-start gap-2.5 text-base text-stone-700 dark:text-stone-300 sm:text-lg">
                <UserRound size={19} className="mt-1 shrink-0 text-amber-800 dark:text-amber-400" />
                <span>{authorNames.length > 0 ? authorNames.join(', ') : originalBook?.author ?? 'Autor desconocido'}</span>
              </p>

              {work.first_publish_date && (
                <p className="mt-3 flex items-center gap-2 text-sm text-stone-600 dark:text-stone-400">
                  <CalendarDays size={16} className="text-amber-800 dark:text-amber-400" />
                  Primera publicación: {work.first_publish_date}
                </p>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-3">
                {savedBook ? (
                  <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-800/15 bg-emerald-800/10 px-5 py-3 text-sm font-semibold text-emerald-900 dark:border-emerald-300/15 dark:bg-emerald-300/10 dark:text-emerald-300">
                    <Library size={18} /> En tu biblioteca
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleAddToLibrary}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#70451f] px-5 py-3 text-sm font-semibold text-[#fff8eb] shadow-lg shadow-amber-950/15 transition hover:-translate-y-0.5 hover:bg-[#5c3719] hover:shadow-xl dark:bg-amber-700 dark:text-[#fff8eb] dark:hover:bg-amber-600"
                  >
                    <BookPlus size={18} /> Agregar a mi biblioteca
                  </button>
                )}
              </div>

              {/* Datos rápidos de la edición destacada */}
              <div className="mt-9 grid grid-cols-2 gap-3 border-t border-amber-950/15 pt-6 dark:border-amber-100/10 sm:grid-cols-3">
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-stone-500 dark:text-stone-500">Año</span>
                  <span className="mt-1 block font-serif text-lg text-stone-900 dark:text-amber-100">{getYear(work.first_publish_date) ?? '—'}</span>
                </div>
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-stone-500 dark:text-stone-500">Páginas</span>
                  <span className="mt-1 block font-serif text-lg text-stone-900 dark:text-amber-100">{featuredEdition?.number_of_pages ?? '—'}</span>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-stone-500 dark:text-stone-500">Idioma</span>
                  <span className="mt-1 block font-serif text-lg text-stone-900 dark:text-amber-100">{featuredLanguage ?? '—'}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Sinopsis y temas */}
        <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(240px,0.8fr)] lg:gap-14">
          <section>
            <div className="mb-5 flex items-center gap-3">
              <span className="h-7 w-1 rounded-full bg-amber-700 dark:bg-amber-500" />
              <h2 className="font-serif text-2xl font-semibold text-stone-900 dark:text-amber-100">Sobre esta obra</h2>
            </div>
            <p className="max-w-3xl whitespace-pre-line text-[15px] leading-8 text-stone-700 dark:text-stone-300">
              {description}
            </p>
          </section>

          {work.subjects && work.subjects.length > 0 && (
            <section className="border-t border-amber-950/10 pt-7 dark:border-amber-100/10 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
              <h2 className="font-serif text-xl font-semibold text-stone-900 dark:text-amber-100">Temas y categorías</h2>
              <p className="mt-2 text-xs leading-5 text-stone-500 dark:text-stone-500">Materias asociadas a esta obra en el catálogo.</p>
              <div className="mt-5 flex flex-wrap gap-2">
                {work.subjects.slice(0, 20).map((subject) => (
                  <span key={subject} className="rounded-full border border-amber-900/15 bg-[#e9ddc9] px-3 py-1.5 text-xs text-[#624725] dark:border-amber-100/10 dark:bg-amber-100/5 dark:text-amber-200">
                    {subject}
                  </span>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Autores */}
        <section className="mt-14 border-t border-amber-950/10 pt-9 dark:border-amber-100/10">
          <div className="mb-6">
            <span className="text-[10px] font-semibold uppercase tracking-[0.24em] text-amber-800 dark:text-amber-500">Contexto</span>
            <h2 className="mt-2 font-serif text-2xl font-semibold text-stone-900 dark:text-amber-100">Sobre el autor</h2>
          </div>
          {authors.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {authors.map((author) => (
                <article key={author.key} className="rounded-2xl border border-amber-950/10 bg-white/50 p-6 dark:border-amber-100/10 dark:bg-stone-900/50">
                  <h3 className="font-serif text-xl font-semibold text-stone-900 dark:text-amber-100">{author.name ?? 'Autor desconocido'}</h3>
                  {author.birth_date && <p className="mt-2 text-xs uppercase tracking-wide text-stone-500 dark:text-stone-500">Nacimiento · {author.birth_date}</p>}
                  {author.bio && <p className="mt-4 text-sm leading-7 text-stone-600 dark:text-stone-300">{getDescription(author.bio)}</p>}
                  {!author.bio && !author.birth_date && <p className="mt-3 text-sm text-stone-500 dark:text-stone-500">No hay más información biográfica disponible.</p>}
                </article>
              ))}
            </div>
          ) : (
            <p className="text-sm text-stone-500 dark:text-stone-400">No hay información biográfica disponible.</p>
          )}
        </section>

        {/* Ediciones */}
        <section className="mt-14 border-t border-amber-950/10 pt-9 dark:border-amber-100/10">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-[0.24em] text-amber-800 dark:text-amber-500">Registro editorial</span>
              <h2 className="mt-2 font-serif text-2xl font-semibold text-stone-900 dark:text-amber-100">Ediciones disponibles</h2>
            </div>
            <span className="text-xs text-stone-500 dark:text-stone-500">{editions.length} {editions.length === 1 ? 'edición' : 'ediciones'} registradas</span>
          </div>

          {editions.length > 0 ? (
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {editions.map((edition, index) => (
                <article key={edition.key} className="rounded-2xl border border-amber-950/10 bg-white/55 p-5 transition hover:border-amber-800/25 hover:bg-white/80 dark:border-amber-100/10 dark:bg-stone-900/45 dark:hover:bg-stone-900/75">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-serif text-lg font-semibold leading-snug text-stone-900 dark:text-amber-100">{edition.title ?? title}</h3>
                    <span className="shrink-0 rounded-full bg-amber-900/5 px-2.5 py-1 text-[10px] font-semibold text-amber-900 dark:bg-amber-100/10 dark:text-amber-300">#{index + 1}</span>
                  </div>
                  <div className="mt-5 grid gap-x-5 gap-y-3 text-sm sm:grid-cols-2">
                    {edition.publishers?.length ? <p className="sm:col-span-2"><span className="block text-[10px] font-semibold uppercase tracking-wider text-stone-500">Editorial</span><span className="mt-1 block text-stone-700 dark:text-stone-300">{edition.publishers.join(', ')}</span></p> : null}
                    {edition.publish_date && <p><span className="block text-[10px] font-semibold uppercase tracking-wider text-stone-500">Publicación</span><span className="mt-1 block text-stone-700 dark:text-stone-300">{edition.publish_date}</span></p>}
                    {edition.number_of_pages && <p><span className="block text-[10px] font-semibold uppercase tracking-wider text-stone-500">Extensión</span><span className="mt-1 block text-stone-700 dark:text-stone-300">{edition.number_of_pages} páginas</span></p>}
                    {edition.languages?.length ? <p><span className="block text-[10px] font-semibold uppercase tracking-wider text-stone-500">Idioma</span><span className="mt-1 flex items-center gap-1.5 text-stone-700 dark:text-stone-300"><Globe size={14} />{edition.languages.map((language) => getLanguageName(language.key)).join(', ')}</span></p> : null}
                    {edition.physical_format && <p><span className="block text-[10px] font-semibold uppercase tracking-wider text-stone-500">Formato</span><span className="mt-1 block text-stone-700 dark:text-stone-300">{edition.physical_format}</span></p>}
                    {edition.isbn_13?.length ? <p className="sm:col-span-2"><span className="block text-[10px] font-semibold uppercase tracking-wider text-stone-500">ISBN-13</span><span className="mt-1 block break-all text-stone-700 dark:text-stone-300">{edition.isbn_13.join(', ')}</span></p> : edition.isbn_10?.length ? <p className="sm:col-span-2"><span className="block text-[10px] font-semibold uppercase tracking-wider text-stone-500">ISBN-10</span><span className="mt-1 block break-all text-stone-700 dark:text-stone-300">{edition.isbn_10.join(', ')}</span></p> : null}
                  </div>
                  <a href={`https://openlibrary.org${edition.key}`} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-2 border-t border-amber-950/10 pt-4 text-xs font-semibold text-amber-800 transition hover:text-amber-950 dark:border-amber-100/10 dark:text-amber-400 dark:hover:text-amber-200">
                    Consultar esta edición <ExternalLink size={13} />
                  </a>
                </article>
              ))}
            </div>
          ) : (
            <p className="mt-5 text-sm text-stone-500 dark:text-stone-400">No hay ediciones registradas para esta obra.</p>
          )}
        </section>

        <footer className="mt-16 border-t border-amber-950/10 py-7 text-center dark:border-amber-100/10">
          <p className="text-xs text-stone-500 dark:text-stone-500">Información bibliográfica proporcionada por Open Library.</p>
        </footer>
      </div>
    </main>
  )
}

export default BookDetail