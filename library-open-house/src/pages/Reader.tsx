import {

  useCallback,

  useEffect,

  useRef,

  useState,

  type ChangeEvent,

} from 'react'

import {

  ensurePdfThumbnail,

  createAndSavePdfThumbnail,

} from '../services/pdfThumbnailService'

import { useLocation } from 'react-router-dom'

import {

  BookOpen,

  FileUp,

  ArrowLeft,

  LoaderCircle,

  FileText,

  ExternalLink,

  BookMarked,

  AlertCircle,

  Search,

  Clock3,

  CheckCircle2,

  Sparkles,

} from 'lucide-react'

import type { SavedBook } from '../types/book'

import type {

  InternetArchiveResult,

} from '../services/internetArchiveService'

import {

  addPdfBook,

  getSavedBooks,

  updateReadingProgress,

} from '../services/localLibraryService'

import {
  getPdfFile,
  getPdfThumbnail,
} from '../services/pdfStorageService'

import {

  getInternetArchiveBook,

} from '../services/internetArchiveService'

import {

  getBookAvailability,

} from '../services/bookAvailabilityService'

import PdfViewer from '../components/books/PdfViewer'

interface BookReaderMessage {

  type?: string

  fragment?: string

  data?: {

    type?: string

    fragment?: string

  }

}

function Reader() {

  const location = useLocation()

  const requestedBookId = (

    location.state as { bookId?: string } | null

  )?.bookId

  const requestedBookRef = useRef<string | null>(null)

  const archiveIframeRef = useRef<HTMLIFrameElement | null>(null)

  const lastSavedArchivePageRef = useRef<number | null>(null)

  const [books, setBooks] = useState<SavedBook[]>([])

  const [searchTerm, setSearchTerm] = useState('')

  const [selectedBookId, setSelectedBookId] =

    useState<string | null>(null)

  const [selectedPdf, setSelectedPdf] =

    useState<Blob | null>(null)

  const [pdfThumbnailUrls, setPdfThumbnailUrls] =
    useState<Record<string, string>>({})

  const [archiveResult, setArchiveResult] =

    useState<InternetArchiveResult | null>(null)

  // Página inicial del lector de Internet Archive.

  const [archiveStartPage, setArchiveStartPage] =

    useState(1)

  const [loading, setLoading] = useState(false)

  const [uploading, setUploading] = useState(false)

  const [error, setError] = useState('')

  // Obtener todos los libros guardados.

  const loadBooks = useCallback(() => {

    setBooks(getSavedBooks())

  }, [])

  useEffect(() => {

    loadBooks()

  }, [loadBooks])

  // Cargar las portadas de los PDF guardados en IndexedDB.
  useEffect(() => {
    let cancelled = false
    const createdObjectUrls: string[] = []

    async function loadPdfThumbnails() {
      const pdfBooks = books.filter((book) => book.source === 'pdf')
      const thumbnails: Record<string, string> = {}

      await Promise.all(
        pdfBooks.map(async (book) => {
          try {
            let thumbnail = await getPdfThumbnail(book.id)

            if (!thumbnail) {
              const pdfFile = await getPdfFile(book.id)
              if (!pdfFile) return

              await ensurePdfThumbnail(book.id, pdfFile)
              thumbnail = await getPdfThumbnail(book.id)
            }

            if (!thumbnail || cancelled) return

            const objectUrl = URL.createObjectURL(thumbnail)
            createdObjectUrls.push(objectUrl)
            thumbnails[book.id] = objectUrl
          } catch (thumbnailError) {
            console.error(
              `No se pudo cargar la portada de "${book.title}":`,
              thumbnailError
            )
          }
        })
      )

      if (!cancelled) setPdfThumbnailUrls(thumbnails)
    }

    void loadPdfThumbnails()

    return () => {
      cancelled = true
      createdObjectUrls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [books])

  // Libro actualmente seleccionado.

  // Se declara antes de los efectos que lo necesitan.

  const selectedBook = books.find(

    (book) => book.id === selectedBookId

  )

  const selectedBookAvailability =

    selectedBook && selectedBook.source !== 'pdf'

      ? getBookAvailability(selectedBook)

      : null

  // Subir un PDF.

  async function handleUpload(

    event: ChangeEvent<HTMLInputElement>

  ) {

    const file = event.target.files?.[0]

    if (!file) return

    setError('')

    setUploading(true)

    try {

      const newBook = await addPdfBook(file)

      loadBooks()

      setSelectedBookId(newBook.id)

      setArchiveResult(null)

      setArchiveStartPage(1)

      lastSavedArchivePageRef.current = null

      const pdf = await getPdfFile(newBook.id)

      if (!pdf) {

        throw new Error('No se pudo recuperar el archivo PDF.')

      }

      // Generar y guardar la portada.

      try {

        await createAndSavePdfThumbnail(newBook.id, pdf)

      } catch (thumbnailError) {

        console.error(

          'No se pudo generar la portada del PDF:',

          thumbnailError

        )

      }

      setSelectedPdf(pdf)

    } catch (error) {

      setError(

        error instanceof Error

          ? error.message

          : 'Ocurrió un error al subir el PDF.'

      )

    } finally {

      setUploading(false)

      event.target.value = ''

    }

  }

  // Abrir automáticamente un libro solicitado desde Mi biblioteca.

  useEffect(() => {

    if (!requestedBookId || books.length === 0) return

    if (requestedBookRef.current === requestedBookId) return

    const requestedBook = books.find(

      (book) => book.id === requestedBookId

    )

    if (!requestedBook) return

    const bookToOpen: SavedBook = requestedBook

    requestedBookRef.current = bookToOpen.id

    let cancelled = false

    async function openRequestedBook() {

      setLoading(true)

      setError('')

      setSelectedPdf(null)

      setArchiveResult(null)

      setArchiveStartPage(

        Math.max(1, Math.floor(bookToOpen.currentPage || 1))

      )

      lastSavedArchivePageRef.current = null

      try {

        // Abrir PDF.

        if (bookToOpen.source === 'pdf') {

          const pdf = await getPdfFile(bookToOpen.id)

          if (!pdf) {

            throw new Error('No se encontró el archivo PDF.')

          }

          if (!cancelled) {

            setSelectedBookId(bookToOpen.id)

            setSelectedPdf(pdf)

          }

          return

        }

        // Consultar Internet Archive.

        console.log(

          'Información del libro solicitado:',

          {

            title: bookToOpen.title,

            author: bookToOpen.author,

            id: bookToOpen.id,

            archiveIds: bookToOpen.archiveIds,

            availability: bookToOpen.availability,

            identifier: bookToOpen.availability?.identifier,

          }

        )

        const result = await getInternetArchiveBook(bookToOpen)

        if (!cancelled) {

          setSelectedBookId(bookToOpen.id)

          setArchiveResult(result)

          lastSavedArchivePageRef.current = null

        }

      } catch (error) {

        if (!cancelled) {

          setError(

            error instanceof Error

              ? error.message

              : 'No se pudo abrir el libro.'

          )

          setSelectedBookId(null)

          setSelectedPdf(null)

          setArchiveResult(null)

          requestedBookRef.current = null

        }

      } finally {

        if (!cancelled) {

          setLoading(false)

        }

      }

    }

    void openRequestedBook()

    return () => {

      cancelled = true

    }

  }, [requestedBookId, books])

  // Abrir un libro guardado.

  async function handleOpenBook(book: SavedBook) {

    setError('')

    setLoading(true)

    setSelectedBookId(null)

    setSelectedPdf(null)

    setArchiveResult(null)

    setArchiveStartPage(

      Math.max(1, Math.floor(book.currentPage || 1))

    )

    lastSavedArchivePageRef.current = null

    try {

      // Abrir PDF.

      if (book.source === 'pdf') {

        const pdf = await getPdfFile(book.id)

        if (!pdf) {

          throw new Error('No se encontró el archivo PDF.')

        }

        setSelectedBookId(book.id)

        setSelectedPdf(pdf)

        return

      }

      // Consultar Internet Archive.

      console.log(

        'Información del libro seleccionado:',

        {

          title: book.title,

          author: book.author,

          id: book.id,

          archiveIds: book.archiveIds,

          availability: book.availability,

          identifier: book.availability?.identifier,

        }

      )

      const result = await getInternetArchiveBook(book)

      setSelectedBookId(book.id)

      setArchiveResult(result)

    } catch (error) {

      setError(

        error instanceof Error

          ? error.message

          : 'No se pudo abrir el libro.'

      )

    } finally {

      setLoading(false)

    }

  }

  // Guardar el progreso de los PDF.

  const handlePageChange = useCallback(

    (page: number, totalPages: number) => {

      if (!selectedBookId) return

      updateReadingProgress(

        selectedBookId,

        page,

        totalPages

      )

      loadBooks()

    },

    [selectedBookId, loadBooks]

  )

  // Escuchar los cambios de página de Internet Archive.

  useEffect(() => {

    if (

      !archiveResult?.readerUrl ||

      !selectedBookId ||

      !selectedBook ||

      selectedBook.source === 'pdf'

    ) {

      return

    }

    // Capturar valores seguros para el listener.

    const bookId = selectedBookId

    const currentBook = selectedBook

    function handleArchiveMessage(event: MessageEvent) {

      console.log('Mensaje recibido desde iframe:', {

        origin: event.origin,

        data: event.data,

      })

      // El resto de tu código continúa aquí...

      let hostname = ''

      try {

        hostname = new URL(event.origin).hostname

      } catch {

        return

      }

      const isArchiveOrigin =

        hostname === 'archive.org' ||

        hostname.endsWith('.archive.org')

      if (!isArchiveOrigin) return

      // Comprobar que el mensaje procede de nuestro iframe.

      if (

        event.source !== archiveIframeRef.current?.contentWindow

      ) {

        return

      }

      if (

        typeof event.data !== 'object' ||

        event.data === null

      ) {

        return

      }

      const message = event.data as BookReaderMessage

      const messageType = message.type ?? message.data?.type

      const fragment = message.fragment ?? message.data?.fragment

      if (

        messageType !== 'bookReaderFragmentChange' ||

        typeof fragment !== 'string'

      ) {

        return

      }

      // Internet Archive puede enviar el fragmento con o sin #,

      // y puede incluir el número de página después de "page/".

      const pageMatch = fragment.match(

        /(?:^|[#/])page\/(?:n)?(\d+)(?:[/?#]|$)/i

      )

      if (!pageMatch) return

      const currentPage = Number(pageMatch[1])

      if (

        !Number.isSafeInteger(currentPage) ||

        currentPage < 1

      ) {

        return

      }

      // Evitar guardar varias veces la misma página.

      if (

        lastSavedArchivePageRef.current === currentPage

      ) {

        return

      }

      lastSavedArchivePageRef.current = currentPage

      // Guardar el progreso en localStorage.

      updateReadingProgress(

        bookId,

        currentPage,

        currentBook.totalPages ?? null

      )

      loadBooks()

      console.log(

        'Progreso de Internet Archive guardado:',

        {

          title: currentBook.title,

          currentPage,

        }

      )

    }

    window.addEventListener(

      'message',

      handleArchiveMessage

    )

    return () => {

      window.removeEventListener(

        'message',

        handleArchiveMessage

      )

    }

  }, [

    archiveResult?.readerUrl,

    selectedBookId,

    selectedBook,

    loadBooks,

  ])

  // Volver a la lista de libros.

  function handleCloseReader() {

    setSelectedBookId(null)

    setSelectedPdf(null)

    setArchiveResult(null)

    setError('')

    setArchiveStartPage(1)

    lastSavedArchivePageRef.current = null

    loadBooks()

  }

  // Construir la URL con la última página guardada.

  const archiveReaderUrl = archiveResult?.readerUrl

    ? `${archiveResult.readerUrl}#page/n${archiveStartPage}/mode/2up`

    : null

  // Libro destacado para retomar la lectura.

  const featuredBook =

    books.find((book) => book.status === 'reading' && book.currentPage > 1) ??

    books.find((book) => book.currentPage > 1) ??

    books[0]

  const filteredBooks = books.filter((book) => {

    const search = searchTerm.trim().toLowerCase()

    if (!search) return true

    return (

      book.title.toLowerCase().includes(search) ||

      book.author.toLowerCase().includes(search)

    )

  })

  const readingCount = books.filter(

    (book) => book.status === 'reading'

  ).length

  const finishedCount = books.filter(

    (book) => book.status === 'finished'

  ).length

  const knownPages = books.reduce(

    (total, book) => total + (book.totalPages ?? 0),

    0

  )

  const featuredProgress =

    featuredBook?.totalPages && featuredBook.totalPages > 0

      ? Math.min(

        100,

        Math.round(

          (featuredBook.currentPage / featuredBook.totalPages) * 100

        )

      )

      : 0

  return (

    <section className="mx-auto max-w-7xl space-y-8 pb-8">

      {/* Encabezado editorial */}

      {!selectedPdf && !archiveResult && (

        <>

          <div className="relative isolate overflow-hidden rounded-2xl border border-gold/20 bg-[#241a13] px-6 py-8 md:px-10 md:py-10">

            <div

              className="pointer-events-none absolute inset-0 -z-10 opacity-50"

              style={{

                background:

                  'radial-gradient(circle at 82% 20%, rgba(190, 143, 70, .24), transparent 34%), linear-gradient(115deg, rgba(20, 15, 12, .96), rgba(64, 43, 27, .72))',

              }}

            />

            <div className="absolute -right-8 -top-12 -z-10 select-none font-serif text-[220px] leading-none text-gold/[0.07]">

              ❧

            </div>

            <div className="relative max-w-2xl">

              <div className="mb-4 inline-flex items-center gap-2 text-xs uppercase tracking-[0.24em] text-gold">

                <BookOpen size={17} />

                <span>Library: Open House</span>

              </div>

              <p className="mb-2 text-sm italic text-[#c5ad8c]">

                Un refugio entre páginas, historias y nuevos mundos.

              </p>

              <h1 className="font-serif text-4xl leading-tight text-[#f4ead8] md:text-5xl">

                Tu rincón de lectura

              </h1>

              <p className="mt-4 max-w-xl text-sm leading-7 text-[#b8a58d] md:text-base">

                Cada libro guarda una historia. Encuentra tu próxima lectura

                o vuelve al lugar donde la dejaste.

              </p>

            </div>

            <div className="relative mt-8 flex flex-wrap gap-3">

              <a

                href="#mi-estanteria"

                className="inline-flex items-center gap-2 rounded-lg border border-gold/50 bg-[#8a623b] px-5 py-3 text-sm font-medium text-[#fff7e9] transition hover:bg-[#9a7047]"

              >

                <BookMarked size={17} />

                Explorar mi estantería

              </a>

              <span className="inline-flex items-center gap-2 rounded-lg border border-[#c8a56a]/20 bg-black/20 px-4 py-3 text-sm text-[#d0bea3]">

                <Sparkles size={16} className="text-gold" />

                Un hogar para tus historias

              </span>

            </div>

          </div>

          {/* Resumen de actividad */}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">

            <article className="flex items-center gap-4 rounded-xl border border-border bg-oak/80 p-4">

              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-leather/35 text-gold">

                <BookOpen size={21} />

              </div>

              <div>

                <p className="text-xs uppercase tracking-wider text-muted">

                  En tu biblioteca

                </p>

                <p className="mt-1 font-serif text-2xl text-cream">

                  {books.length}

                  <span className="ml-1 text-sm font-sans text-muted">

                    libros

                  </span>

                </p>

              </div>

            </article>

            <article className="flex items-center gap-4 rounded-xl border border-border bg-oak/80 p-4">

              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-leather/35 text-gold">

                <Clock3 size={21} />

              </div>

              <div>

                <p className="text-xs uppercase tracking-wider text-muted">

                  En lectura

                </p>

                <p className="mt-1 font-serif text-2xl text-cream">

                  {readingCount}

                  <span className="ml-1 text-sm font-sans text-muted">

                    libros

                  </span>

                </p>

              </div>

            </article>

            <article className="flex items-center gap-4 rounded-xl border border-border bg-oak/80 p-4">

              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-leather/35 text-gold">

                <CheckCircle2 size={21} />

              </div>

              <div>

                <p className="text-xs uppercase tracking-wider text-muted">

                  Finalizados

                </p>

                <p className="mt-1 font-serif text-2xl text-cream">

                  {finishedCount}

                  <span className="ml-1 text-sm font-sans text-muted">

                    libros

                  </span>

                </p>

              </div>

            </article>

          </div>

        </>

      )}

      {/* Mensaje de error */}

      {error && (

        <div className="flex items-start gap-3 rounded-lg border border-red-900 bg-red-950/30 p-4 text-sm text-red-300">

          <AlertCircle size={19} className="mt-0.5 shrink-0" />

          <p>{error}</p>

        </div>

      )}

      {/* Indicador de carga */}

      {loading && (

        <div className="flex items-center justify-center gap-3 rounded-xl border border-border bg-oak px-6 py-10 text-muted">

          <LoaderCircle size={22} className="animate-spin" />

          <span>Preparando tu libro...</span>

        </div>

      )}

      {/* Visor PDF */}

      {!loading && selectedPdf && selectedBook && (

        <div className="space-y-5">

          <div className="flex flex-wrap items-center justify-between gap-3">

            <div>

              <h2 className="font-serif text-xl text-cream">

                {selectedBook.title}

              </h2>

              <p className="mt-1 text-sm text-muted">

                {selectedBook.pdfFileName}

              </p>

            </div>

            <button

              type="button"

              onClick={handleCloseReader}

              className="flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm text-cream transition hover:border-gold hover:bg-oak"

            >

              <ArrowLeft size={16} />

              Mis libros

            </button>

          </div>

          <PdfViewer

            key={selectedBook.id}

            file={selectedPdf}

            bookId={selectedBook.id}

            initialPage={selectedBook.currentPage || 1}

            onPageChange={handlePageChange}

          />

        </div>

      )}

      {/* Lector de Internet Archive */}

      {!loading &&

        !selectedPdf &&

        selectedBook &&

        selectedBook.source !== 'pdf' &&

        archiveResult && (

          <div className="space-y-5">

            <div className="flex flex-wrap items-center justify-between gap-4">

              <div>

                <h2 className="font-serif text-xl text-cream">

                  {archiveResult.book.title}

                </h2>

                <p className="mt-1 text-sm text-muted">

                  {archiveResult.book.author}

                </p>

                <span className="mt-2 inline-flex rounded-full border border-gold/30 bg-leather/20 px-3 py-1 text-xs text-gold-light">

                  Internet Archive

                </span>

              </div>

              <button

                type="button"

                onClick={handleCloseReader}

                className="flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm text-cream transition hover:border-gold hover:bg-oak"

              >

                <ArrowLeft size={16} />

                Mis libros

              </button>

            </div>

            {archiveResult.canAttemptReader && archiveReaderUrl ? (

              <div className="overflow-hidden rounded-xl border border-border bg-oak">

                <div className="flex items-center justify-between border-b border-border px-4 py-3">

                  <div className="flex items-center gap-2 text-sm text-gold">

                    <BookOpen size={17} />

                    <span>Lector de Internet Archive</span>

                  </div>

                  <a

                    href={archiveResult.detailsUrl}

                    target="\_blank"

                    rel="noopener noreferrer"

                    className="flex items-center gap-1.5 text-xs text-muted transition hover:text-gold"

                  >

                    Abrir en Archive

                    <ExternalLink size={13} />

                  </a>

                </div>

                <div className="bg-white">

                  <iframe

                    ref={archiveIframeRef}

                    key={archiveResult.book.archiveId}

                    src={archiveReaderUrl}

                    title={`Lector de ${archiveResult.book.title}`}

                    className="block h-[75vh] min-h-[500px] w-full border-0"

                    allow="fullscreen"

                    allowFullScreen

                  />

                </div>

              </div>

            ) : (

              <div className="rounded-xl border border-border bg-oak p-6 md:p-8">

                <div className="mx-auto max-w-xl text-center">

                  <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-gold/30 bg-leather/30">

                    <BookMarked size={30} className="text-gold" />

                  </div>

                  <h3 className="font-serif text-xl text-cream">

                    No hay lectura integrada disponible

                  </h3>

                  <p className="mt-3 text-sm leading-relaxed text-muted">

                    {selectedBookAvailability?.message ??

                      'Internet Archive no confirmó una modalidad de lectura para esta edición.'}

                  </p>

                  <p className="mt-3 text-xs text-muted">

                    Identificador consultado:{' '}

                    <span className="text-gold">

                      {archiveResult.book.archiveId}

                    </span>

                  </p>

                  <a

                    href={archiveResult.detailsUrl}

                    target="\_blank"

                    rel="noopener noreferrer"

                    className="mt-6 inline-flex items-center justify-center gap-2 rounded-lg border border-gold bg-leather px-5 py-3 text-sm font-medium text-cream transition hover:bg-leather/70"

                  >

                    Consultar en Internet Archive

                    <ExternalLink size={16} />

                  </a>

                </div>

              </div>

            )}

            <p className="text-center text-xs text-muted">

              La disponibilidad y las condiciones de acceso dependen de cada

              edición en Internet Archive.

            </p>

          </div>

        )}

      {/* Pantalla principal */}

      {!selectedPdf && !archiveResult && (

        <div className="space-y-8">

          {/* Continuar leyendo */}

          {featuredBook && (

            <section className="overflow-hidden rounded-2xl border border-gold/25 bg-gradient-to-br from-[#392719] via-[#2b2017] to-[#1c1712] p-5 md:p-7">

              <div className="mb-5 flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-gold">

                <Clock3 size={16} />

                <span>Tu lectura actual</span>

              </div>

              <div className="flex flex-col gap-6 sm:flex-row sm:items-center">

                <div className="mx-auto w-32 shrink-0 sm:mx-0">

                  <div className="aspect-[2/3] overflow-hidden rounded-md border border-gold/30 bg-[#4a3523] shadow-[8px_10px_22px_rgba(0,0,0,0.35)]">

                    {(pdfThumbnailUrls[featuredBook.id] || featuredBook.coverUrl) ? (
                    <img
                      src={pdfThumbnailUrls[featuredBook.id] || featuredBook.coverUrl!}

                        alt={`Portada de ${featuredBook.title}`}

                        className="h-full w-full object-cover"

                      />

                    ) : (

                      <div className="flex h-full flex-col items-center justify-center gap-3 p-3 text-center text-gold">

                        <BookOpen size={34} />

                        <span className="line-clamp-4 font-serif text-sm">

                          {featuredBook.title}

                        </span>

                      </div>

                    )}

                  </div>

                </div>

                <div className="min-w-0 flex-1 text-center sm:text-left">

                  <p className="text-xs uppercase tracking-wider text-[#c6a878]">

                    Continúa donde lo dejaste

                  </p>

                  <h2 className="mt-2 font-serif text-2xl text-[#f5ead8] md:text-3xl">

                    {featuredBook.title}

                  </h2>

                  <p className="mt-2 text-sm text-[#c2ad91]">

                    {featuredBook.author}

                  </p>

                  <div className="mt-5">

                    <div className="mb-2 flex items-center justify-between gap-3 text-xs text-[#c2ad91]">

                      <span>

                        {featuredBook.totalPages

                          ? `Página ${featuredBook.currentPage} de ${featuredBook.totalPages}`

                          : featuredBook.currentPage > 0

                            ? `Última página: ${featuredBook.currentPage}`

                            : 'Lectura pendiente'}

                      </span>

                      {featuredBook.totalPages && (

                        <span>{featuredProgress}%</span>

                      )}

                    </div>

                    <div className="h-2 overflow-hidden rounded-full bg-black/35">

                      <div

                        className="h-full rounded-full bg-gradient-to-r from-[#9b7041] to-[#d6b16e] transition-all"

                        style={{ width: `${featuredProgress}%` }}

                      />

                    </div>

                  </div>

                  <button

                    type="button"

                    onClick={() => handleOpenBook(featuredBook)}

                    disabled={loading}

                    className="mt-6 inline-flex items-center justify-center gap-2 rounded-lg border border-gold/60 bg-[#8a623b] px-5 py-3 text-sm font-medium text-[#fff7e9] transition hover:bg-[#9a7047] disabled:cursor-not-allowed disabled:opacity-60"

                  >

                    <BookOpen size={17} />

                    {featuredBook.currentPage > 1

                      ? 'Continuar leyendo'

                      : 'Comenzar a leer'}

                  </button>

                </div>

              </div>

            </section>

          )}

          {/* Importar PDF */}

          <section className="rounded-2xl border border-dashed border-gold/40 bg-[#2b2017] px-5 py-8 text-center transition hover:border-gold/70 md:px-8">

            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-gold/25 bg-leather/35 text-gold">

              {uploading ? (

                <LoaderCircle size={27} className="animate-spin" />

              ) : (

                <FileUp size={27} />

              )}

            </div>

            <h2 className="mt-4 font-serif text-2xl text-cream">

              Añade un nuevo capítulo

            </h2>

            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-muted">

              Importa un documento PDF desde tu dispositivo y dale un lugar

              en tu estantería personal.

            </p>

            <label className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gold bg-leather px-5 py-3 text-sm font-medium text-cream transition hover:bg-leather/70">

              {uploading ? (

                <LoaderCircle size={17} className="animate-spin" />

              ) : (

                <FileUp size={17} />

              )}

              {uploading ? 'Guardando documento...' : 'Seleccionar archivo PDF'}

              <input

                type="file"

                accept=".pdf,application/pdf"

                onChange={handleUpload}

                disabled={uploading}

                className="hidden"

              />

            </label>

            <p className="mt-3 text-xs text-muted">

              Formato permitido: PDF

            </p>

          </section>

          {/* Estantería */}

          <section id="mi-estanteria" className="space-y-5">

            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">

              <div>

                <p className="text-xs uppercase tracking-[0.2em] text-gold">

                  Tu colección personal

                </p>

                <h2 className="mt-1 font-serif text-2xl text-cream md:text-3xl">

                  Mi estantería

                </h2>

                <p className="mt-2 text-sm text-muted">

                  {books.length} {books.length === 1 ? 'libro guardado' : 'libros guardados'}

                  {knownPages > 0 && ` · ${knownPages.toLocaleString('es-HN')} páginas registradas`}

                </p>

              </div>

              <label className="flex w-full items-center gap-2 rounded-lg border border-border bg-oak px-3 py-2.5 text-muted transition focus-within:border-gold sm:max-w-xs">

                <Search size={17} className="shrink-0" />

                <input

                  type="search"

                  value={searchTerm}

                  onChange={(event) => setSearchTerm(event.target.value)}

                  placeholder="Buscar en mi estantería..."

                  className="w-full bg-transparent text-sm text-cream outline-none placeholder:text-muted"

                />

              </label>

            </div>

            {!loading && books.length === 0 && (

              <div className="rounded-xl border border-border bg-oak px-6 py-14 text-center">

                <BookOpen

                  size={42}

                  className="mx-auto mb-4 text-gold"

                />

                <h3 className="font-serif text-xl text-cream">

                  Tu estantería está esperando historias

                </h3>

                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">

                  Agrega libros desde Descubrir libros o importa tu primer PDF

                  para comenzar a construir tu biblioteca.

                </p>

              </div>

            )}

            {!loading && books.length > 0 && filteredBooks.length === 0 && (

              <div className="rounded-xl border border-border bg-oak px-6 py-10 text-center">

                <Search size={30} className="mx-auto mb-3 text-gold" />

                <p className="font-serif text-lg text-cream">

                  No encontramos ese libro

                </p>

                <p className="mt-2 text-sm text-muted">

                  Prueba con otro título o nombre de autor.

                </p>

              </div>

            )}

            {!loading && filteredBooks.length > 0 && (

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">

                {filteredBooks.map((book) => {

                  const isPdf = book.source === 'pdf'

                  const progress =

                    book.totalPages && book.totalPages > 0

                      ? Math.min(

                        100,

                        Math.round((book.currentPage / book.totalPages) * 100)

                      )

                      : 0

                  return (

                    <article

                      key={book.id}

                      className="group flex gap-4 rounded-xl border border-border bg-oak p-4 transition duration-300 hover:-translate-y-1 hover:border-gold/50 hover:shadow-[0_12px_28px_rgba(0,0,0,0.2)]"

                    >

                      <div className="h-32 w-[86px] shrink-0 overflow-hidden rounded-md border border-gold/20 bg-[#493522] shadow-md">

                        {(pdfThumbnailUrls[book.id] || book.coverUrl) ? (
                          <img
                            src={pdfThumbnailUrls[book.id] || book.coverUrl!}

                            alt={`Portada de ${book.title}`}

                            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"

                          />

                        ) : (

                          <div className="flex h-full flex-col items-center justify-center gap-2 p-2 text-center text-gold">

                            {isPdf ? (

                              <FileText size={25} />

                            ) : (

                              <BookOpen size={25} />

                            )}

                            <span className="line-clamp-4 font-serif text-[10px] leading-4">

                              {book.title}

                            </span>

                          </div>

                        )}

                      </div>

                      <div className="flex min-w-0 flex-1 flex-col">

                        <div className="flex-1">

                          <div className="mb-2 flex flex-wrap items-center gap-2">

                            <span className="rounded-full border border-gold/20 bg-leather/20 px-2 py-0.5 text-[10px] uppercase tracking-wider text-gold">

                              {isPdf ? 'PDF personal' : 'Libro digital'}

                            </span>

                            {book.status === 'finished' && (

                              <span className="text-[10px] text-emerald-300">

                                Finalizado

                              </span>

                            )}

                          </div>

                          <h3 className="line-clamp-2 font-serif text-base leading-snug text-cream">

                            {book.title}

                          </h3>

                          <p className="mt-1 line-clamp-1 text-xs text-muted">

                            {book.author}

                          </p>

                        </div>

                        <div className="mt-4">

                          <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-muted">

                            <span>

                              {book.totalPages

                                ? `${book.currentPage} de ${book.totalPages} páginas`

                                : book.currentPage > 0

                                  ? `Última página: ${book.currentPage}`

                                  : 'Aún sin comenzar'}

                            </span>

                            {book.totalPages && (

                              <span className="text-gold">{progress}%</span>

                            )}

                          </div>

                          <div className="h-1.5 overflow-hidden rounded-full bg-black/30">

                            <div

                              className="h-full rounded-full bg-gradient-to-r from-[#9b7041] to-[#d6b16e]"

                              style={{ width: `${progress}%` }}

                            />

                          </div>

                          <button

                            type="button"

                            onClick={() => handleOpenBook(book)}

                            disabled={loading}

                            className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-gold transition hover:text-cream disabled:opacity-50"

                          >

                            {book.currentPage > 1

                              ? 'Continuar leyendo'

                              : isPdf

                                ? 'Leer PDF'

                                : 'Leer libro'}

                            <span aria-hidden="true">→</span>

                          </button>

                        </div>

                      </div>

                    </article>

                  )

                })}

              </div>

            )}

          </section>

        </div>

      )}

    </section>

  )

}

export default Reader