import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { pdfjs } from 'react-pdf'
import {
  FlipBook,
  Page as FlipPage,
  type Book,
} from '@openpageflip/react'
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'

import '@openpageflip/core/styles.css'

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString()

type PdfDocument = Awaited<
  ReturnType<typeof pdfjs.getDocument>['promise']
>

type PdfLoadingTask = ReturnType<typeof pdfjs.getDocument>

interface PdfViewerProps {
  file: Blob
  bookId: string
  initialPage?: number
  onPageChange?: (page: number, totalPages: number) => void
}

interface PdfCanvasPageProps {
  pdf: PdfDocument
  pageNumber: number
  shouldRender: boolean
  marked: boolean
  note?: string
  color?: string
}

interface FlipEvent {
  page: number
}

/* Ajustes del paso de página */
const FLIP_DURATION = 850 // milisegundos
const FLIP_CORNER = 'bottom' // la hoja se levanta desde abajo

// Arranca suave, acelera y frena al asentarse.
const easeInOut = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2

// Colores disponibles para la cinta. El primero es el predeterminado.
const RIBBON_COLORS = [
  { name: 'Rojo', value: '#b23b2e' },
  { name: 'Dorado', value: '#c99a2e' },
  { name: 'Verde', value: '#3f7d4e' },
  { name: 'Azul', value: '#2f6391' },
  { name: 'Morado', value: '#74488f' },
]

/* ========================================
   PÁGINA PDF
======================================== */

function PdfCanvasPage({
  pdf,
  pageNumber,
  shouldRender,
  marked,
  note,
  color = RIBBON_COLORS[0].value,
}: PdfCanvasPageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const [rendered, setRendered] = useState(false)
  const [renderError, setRenderError] = useState(false)

  useEffect(() => {
    if (!shouldRender) return

    let cancelled = false
    let renderTask: ReturnType<
      Awaited<ReturnType<PdfDocument['getPage']>>['render']
    > | null = null

    async function renderPdfPage() {
      const canvas = canvasRef.current

      if (!canvas) return

      setRendered(false)
      setRenderError(false)

      try {
        const page = await pdf.getPage(pageNumber)

        if (cancelled) return

        const viewport = page.getViewport({ scale: 1.35 })

        const context = canvas.getContext('2d', {
          alpha: false,
        })

        if (!context) {
          throw new Error('No se pudo crear el contexto del PDF.')
        }

        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)

        renderTask = page.render({
          canvas,
          canvasContext: context,
          viewport,
        })

        await renderTask.promise

        if (!cancelled) {
          setRendered(true)
        }
      } catch (error) {
        if (cancelled) return

        const errorName =
          error instanceof Error ? error.name : ''

        if (errorName === 'RenderingCancelledException') return

        console.error(
          `[PDF VIEWER] Error al renderizar la página ${pageNumber}:`,
          error,
        )

        setRenderError(true)
      }
    }

    void renderPdfPage()

    return () => {
      cancelled = true
      renderTask?.cancel()
    }
  }, [pdf, pageNumber, shouldRender])

  return (
    <div className="pdf-flip-page-content">
      {/* CINTA: va dentro de la hoja para que gire con ella */}
      {marked && (
        <div
          role="img"
          aria-label={note ? `Marcador: ${note}` : 'Página marcada'}
          style={{
            position: 'absolute',
            top: 0,
            // Pegada al borde exterior de cada hoja.
            [pageNumber % 2 === 0 ? 'left' : 'right']: '7%',
            width: '6%',
            height: '11%',
            // Sombra en los bordes para que parezca tela.
            background: `linear-gradient(90deg, rgba(0,0,0,0.22), transparent 50%, rgba(0,0,0,0.22)), ${color}`,
            clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)',
            zIndex: 5,
            pointerEvents: 'none',
          }}
        />
      )}

      <canvas
        ref={canvasRef}
        className={`pdf-flip-canvas ${rendered ? 'is-rendered' : ''
          }`}
        aria-label={`Página ${pageNumber}`}
      />

      {!rendered && (
        <div className="pdf-flip-page-placeholder">
          {renderError ? (
            <span>No se pudo mostrar la página {pageNumber}</span>
          ) : (
            <span className="pdf-page-loading-label">
              <LoaderCircle size={18} className="animate-spin" />
              Página {pageNumber}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

/* ========================================
   VISOR PDF
======================================== */

function PdfViewer({
  file,
  bookId,
  initialPage = 1,
  onPageChange,
}: PdfViewerProps) {
  const [pdfDocument, setPdfDocument] =
    useState<PdfDocument | null>(null)

  const [numPages, setNumPages] = useState(0)
  const [pageNumber, setPageNumber] = useState(initialPage)

  const [pageAspectRatio, setPageAspectRatio] = useState(1.414)
  const [scale, setScale] = useState(1)

  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const [bookmarks, setBookmarks] = useState<number[]>([])
  const [bookmarksLoaded, setBookmarksLoaded] = useState(false)
  const [notes, setNotes] = useState<Record<number, string>>({})
  const [colors, setColors] = useState<Record<number, string>>({})

  const [isFullscreen, setIsFullscreen] = useState(false)
  const [containerWidth, setContainerWidth] = useState(0)
  const [containerHeight, setContainerHeight] = useState(0)

  const [windowHeight, setWindowHeight] = useState(window.innerHeight)

  const sectionRef = useRef<HTMLElement | null>(null)
  const viewerContainerRef = useRef<HTMLDivElement | null>(null)

  const bookRef = useRef<Book>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)

  // Página visible más reciente. Evita depender de estados antiguos
  // cuando se pulsa rápidamente una flecha.
  const currentPageRef = useRef(initialPage)

  const initialPageRef = useRef(initialPage)

  const isCover = pageNumber === 1
  const rightPage = pageNumber + 1

  const hasRightPage =
    !isCover && rightPage <= numPages

  /* ========================================
     NORMALIZACIÓN DE PÁGINAS
  ======================================== */

  const normalizePage = useCallback(
    (page: number, totalPages: number) => {
      if (totalPages <= 0) return 1

      const validPage = Math.min(
        Math.max(Math.floor(page), 1),
        totalPages,
      )

      if (validPage === 1) return 1

      return validPage % 2 === 0
        ? validPage
        : validPage - 1
    },
    [],
  )

  /* ========================================
     ACTUALIZACIÓN CENTRAL DE PÁGINA
  ======================================== */

  const updateVisiblePage = useCallback(
    (pageIndex: number) => {
      if (numPages <= 0 || !Number.isFinite(pageIndex)) {
        return
      }

      // OpenPageFlip utiliza índices desde cero.
      const visiblePage = Math.min(
        numPages,
        Math.max(1, Math.floor(pageIndex) + 1),
      )

      currentPageRef.current = visiblePage
      setPageNumber(visiblePage)
    },
    [numPages],
  )

  /* ========================================
     CARGA DEL PDF
  ======================================== */

  useEffect(() => {
    let cancelled = false
    let loadingTask: PdfLoadingTask | null = null

    async function loadPdf() {
      setIsLoading(true)
      setError(null)
      setPdfDocument(null)
      setNumPages(0)

      setPageNumber(1)
      currentPageRef.current = 1

      try {
        const data = new Uint8Array(await file.arrayBuffer())

        if (cancelled) return

        loadingTask = pdfjs.getDocument({ data })

        const pdf = await loadingTask.promise

        if (cancelled) {
          await loadingTask.destroy()
          return
        }

        const firstPage = await pdf.getPage(1)
        const firstViewport = firstPage.getViewport({
          scale: 1,
        })

        const ratio =
          firstViewport.height / firstViewport.width

        const firstVisiblePage = normalizePage(
          initialPageRef.current,
          pdf.numPages,
        )

        currentPageRef.current = firstVisiblePage

        setPageAspectRatio(
          Number.isFinite(ratio) && ratio > 0
            ? ratio
            : 1.414,
        )

        setNumPages(pdf.numPages)
        setPageNumber(firstVisiblePage)

        setPdfDocument(pdf)
        setIsLoading(false)
      } catch (loadError) {
        if (!cancelled) {
          console.error(
            '[PDF VIEWER] No se pudo cargar el PDF:',
            loadError,
          )

          setError(
            'No se pudo cargar el documento PDF. Comprueba que el archivo sea válido.',
          )

          setIsLoading(false)
        }
      }
    }

    void loadPdf()

    return () => {
      cancelled = true

      if (loadingTask) {
        void loadingTask.destroy()
      }
    }
  }, [file, normalizePage])

  /* ========================================
     DIMENSIONES RESPONSIVE
  ======================================== */

  useEffect(() => {
    const container = viewerContainerRef.current

    if (!container) return

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]

      if (entry) {
        setContainerWidth(entry.contentRect.width)
        setContainerHeight(entry.contentRect.height)
      }
    })

    observer.observe(container)

    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const handleResize = () => setWindowHeight(window.innerHeight)

    window.addEventListener('resize', handleResize)

    return () => window.removeEventListener('resize', handleResize)
  }, [])


  useEffect(() => {
    if (!pdfDocument || isFullscreen) return

    const timer = window.setTimeout(() => {
      sectionRef.current?.scrollIntoView({ block: 'start' })
    }, 150)

    return () => window.clearTimeout(timer)
  }, [pdfDocument, isFullscreen])

  /* ========================================
     MARCADORES
  ======================================== */

  useEffect(() => {
    setBookmarksLoaded(false)

    try {
      const saved = localStorage.getItem(
        `open-house-bookmarks-${bookId}`,
      )

      const parsed: unknown = saved
        ? JSON.parse(saved)
        : []

      if (Array.isArray(parsed)) {
        const valid = parsed.filter(
          (page): page is number =>
            Number.isInteger(page) &&
            page > 0,
        )

        setBookmarks(
          [...new Set(valid)].sort((a, b) => a - b),
        )
      } else {
        setBookmarks([])
      }
    } catch {
      setBookmarks([])
    }

    try {
      const savedNotes: unknown = JSON.parse(
        localStorage.getItem(`open-house-bookmark-notes-${bookId}`) ?? '{}',
      )

      setNotes(
        savedNotes && typeof savedNotes === 'object'
          ? (savedNotes as Record<number, string>)
          : {},
      )
    } catch {
      setNotes({})
    }

    try {
      const savedColors: unknown = JSON.parse(
        localStorage.getItem(`open-house-bookmark-colors-${bookId}`) ?? '{}',
      )

      setColors(
        savedColors && typeof savedColors === 'object'
          ? (savedColors as Record<number, string>)
          : {},
      )
    } catch {
      setColors({})
    }

    setBookmarksLoaded(true)
  }, [bookId])

  useEffect(() => {
    if (!bookmarksLoaded) return

    try {
      localStorage.setItem(
        `open-house-bookmark-colors-${bookId}`,
        JSON.stringify(colors),
      )
    } catch {
      console.error('[PDF VIEWER] No se pudieron guardar los colores.')
    }
  }, [bookId, colors, bookmarksLoaded])

  useEffect(() => {
    if (!bookmarksLoaded) return

    try {
      localStorage.setItem(
        `open-house-bookmark-notes-${bookId}`,
        JSON.stringify(notes),
      )
    } catch {
      console.error('[PDF VIEWER] No se pudieron guardar las notas.')
    }
  }, [bookId, notes, bookmarksLoaded])

  useEffect(() => {
    if (!bookmarksLoaded) return

    try {
      localStorage.setItem(
        `open-house-bookmarks-${bookId}`,
        JSON.stringify(bookmarks),
      )
    } catch {
      console.error(
        '[PDF VIEWER] No se pudieron guardar los marcadores.',
      )
    }
  }, [bookId, bookmarks, bookmarksLoaded])

  /* ========================================
     PANTALLA COMPLETA
  ======================================== */

  useEffect(() => {
    function handleFullscreenChange() {
      setIsFullscreen(
        document.fullscreenElement === sectionRef.current,
      )
    }

    document.addEventListener(
      'fullscreenchange',
      handleFullscreenChange,
    )

    return () => {
      document.removeEventListener(
        'fullscreenchange',
        handleFullscreenChange,
      )
    }
  }, [])

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
      } else {
        await sectionRef.current?.requestFullscreen()
      }
    } catch (fullscreenError) {
      console.error(
        '[PDF VIEWER] No se pudo cambiar a pantalla completa:',
        fullscreenError,
      )
    }
  }, [])

  /* ========================================
     PROGRESO
  ======================================== */

  useEffect(() => {
    if (numPages > 0) {
      onPageChange?.(pageNumber, numPages)
    }
  }, [pageNumber, numPages, onPageChange])


  const handleFlip = useCallback(
    (event: FlipEvent) => {
      if (
        !event ||
        typeof event.page !== 'number' ||
        !Number.isFinite(event.page)
      ) {
        console.warn(
          '[PDF VIEWER] Evento onFlip no válido:',
          event,
        )
        return
      }

      console.log(
        '[PDF VIEWER] Giro confirmado:',
        {
          pageIndex: event.page,
          visiblePage: event.page + 1,
        },
      )

      updateVisiblePage(event.page)
    },
    [updateVisiblePage],
  )


  // La portada ocupa la mitad derecha del libro. Se desplaza un
  // cuarto del ancho para centrarla (1 = centrada, 0 = libro abierto).
  const centerCover = useCallback((amount: number) => {
    const stage = stageRef.current
    if (!stage) return

    const isSpread = bookRef.current?.orientation !== 'portrait'
    stage.style.transform = `translateX(${isSpread ? -25 * amount : 0}%)`
  }, [])

  // Se mueve a la par de la hoja mientras gira.
  const handleFlipProgress = useCallback(
    ({ from, to, progress }: { from: number; to: number; progress: number }) => {
      const start = from === 0 ? 1 : 0
      const end = to === 0 ? 1 : 0
      centerCover(start + (end - start) * progress)
    },
    [centerCover],
  )

  useLayoutEffect(() => {
    centerCover(pageNumber === 1 ? 1 : 0)
  }, [pageNumber, pdfDocument, containerWidth, containerHeight, windowHeight, scale, centerCover])

  /* ========================================
     NAVEGACIÓN
  ======================================== */

  // Si ya hay una hoja en movimiento, OpenPageFlip la termina
  // y empieza la siguiente, así ninguna pulsación se pierde.
  const turnPage = useCallback(async (direction: 'next' | 'prev') => {
    try {
      await (direction === 'next'
        ? bookRef.current?.flipNext(FLIP_CORNER)
        : bookRef.current?.flipPrev(FLIP_CORNER))
    } catch (navigationError) {
      console.error('[PDF VIEWER] Error al cambiar de página:', navigationError)
    }
  }, [])

  const turnNext = useCallback(() => turnPage('next'), [turnPage])
  const turnPrevious = useCallback(() => turnPage('prev'), [turnPage])

  /* ========================================
     NAVEGACIÓN POR TECLADO
  ======================================== */

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target

      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (
          target instanceof HTMLElement &&
          target.isContentEditable
        )
      ) {
        return
      }

      if (
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.repeat
      ) {
        return
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault()
        turnNext()
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        turnPrevious()
      }

      if (
        event.key === 'Escape' &&
        document.fullscreenElement
      ) {
        void document.exitFullscreen()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [turnNext, turnPrevious])

  /* ========================================
     MARCADORES: ACCIONES
  ======================================== */

  const toggleBookmark = useCallback(() => {
    if (numPages === 0) return

    const currentPage = currentPageRef.current

    setBookmarks((current) =>
      current.includes(currentPage)
        ? current.filter((page) => page !== currentPage)
        : [...current, currentPage].sort((a, b) => a - b),
    )
  }, [numPages])

  const removeBookmark = (page: number) => {
    setBookmarks((current) => current.filter((item) => item !== page))

    setNotes((current) => {
      const next = { ...current }
      delete next[page]
      return next
    })

    setColors((current) => {
      const next = { ...current }
      delete next[page]
      return next
    })
  }

  const goToBookmark = useCallback(
    (page: number) => {
      const book = bookRef.current

      if (!book || page < 1 || page > numPages) {
        return
      }

      const destination = normalizePage(page, numPages)

      if (destination === currentPageRef.current) return

      void bookRef.current?.flipTo(destination - 1, FLIP_CORNER)
    },
    [numPages, normalizePage],
  )

  /* ========================================
     TAMAÑO DEL LIBRO
  ======================================== */

  const availableWidth = Math.max(
    280,
    containerWidth > 0
      ? containerWidth - (isFullscreen ? 32 : 64)
      : 680,
  )

  // El libro tiene que caber también a lo alto. En pantalla completa
  // manda el alto del recuadro; en la vista normal, el de la ventana
  // menos los controles y los márgenes (150 px).
  const availableHeight = isFullscreen
    ? containerHeight > 0
      ? containerHeight - 32
      : windowHeight - 150
    : Math.max(320, windowHeight - 150)

  const fittedWidth = Math.min(
    Math.floor(availableWidth / 2),
    Math.floor(availableHeight / pageAspectRatio),
  )

  const pageWidth = Math.floor(fittedWidth * Math.min(scale, 1))

  const pageHeight = Math.round(
    pageWidth * pageAspectRatio,
  )

  /* ========================================
     RENDERIZADO OPTIMIZADO
  ======================================== */

  const shouldRenderPage = useCallback(
    (page: number) => {
      if (page === 1) return true

      return (
        page >= Math.max(2, pageNumber - 4) &&
        page <= pageNumber + 8
      )
    },
    [pageNumber],
  )

  const pdfPages = useMemo(
    () =>
      Array.from(
        { length: numPages },
        (_, index) => index + 1,
      ),
    [numPages],
  )

  const innerPageCount = Math.max(0, numPages - 1)

  const needsBlankPage =
    innerPageCount % 2 !== 0

  const isBookmarked = bookmarks.includes(pageNumber)

  const hasNextSpread =
    pageNumber === 1
      ? numPages >= 2
      : pageNumber + 2 <= numPages

  /* ========================================
     RENDERIZADO
  ======================================== */

  return (
    <section
      ref={sectionRef}
      className={`flex w-full flex-col items-center gap-5 ${isFullscreen
          ? 'h-screen w-screen overflow-hidden bg-[#17120f] p-3 md:p-5'
          : 'min-h-[calc(100vh-1.5rem)] scroll-mt-2 gap-3'
        }`}
    >
      {/* CONTROLES */}
      <div
        className={`flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-oak p-3 ${isFullscreen
            ? 'shrink-0 rounded-lg p-2 md:px-4'
            : ''
          }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => turnPrevious()}
            disabled={
              isLoading ||
              numPages === 0 ||
              pageNumber <= 1
            }
            className="rounded-lg border border-leather p-2 text-cream transition hover:bg-leather disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Apertura anterior"
          >
            <ChevronLeft size={20} />
          </button>

          <span className="min-w-32 text-center text-sm text-cream">
            {isLoading
              ? 'Cargando documento...'
              : error
                ? 'Error al cargar'
                : isCover
                  ? `Página 1 de ${numPages}`
                  : hasRightPage
                    ? `Páginas ${pageNumber} - ${rightPage} de ${numPages}`
                    : `Página ${pageNumber} de ${numPages}`}
          </span>

          <button
            type="button"
            onClick={() => turnNext()}
            disabled={
              isLoading ||
              numPages === 0 ||
              !hasNextSpread
            }
            className="rounded-lg border border-leather p-2 text-cream transition hover:bg-leather disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Apertura siguiente"
          >
            <ChevronRight size={20} />
          </button>

          <button
            type="button"
            onClick={toggleBookmark}
            disabled={numPages === 0 || isLoading}
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${isBookmarked
                ? 'border-gold bg-leather text-gold'
                : 'border-leather text-cream hover:bg-leather'
              }`}
            aria-label={
              isBookmarked
                ? 'Quitar marcador'
                : 'Guardar marcador'
            }
          >
            <Bookmark
              size={17}
              fill={
                isBookmarked ? 'currentColor' : 'none'
              }
            />

            <span className="hidden sm:inline">
              {isBookmarked
                ? 'Página marcada'
                : 'Marcar página'}
            </span>
          </button>
        </div>

        {/* ZOOM Y PANTALLA COMPLETA */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setScale((current) =>
                Math.max(
                  0.6,
                  Number((current - 0.1).toFixed(1)),
                ),
              )
            }
            disabled={scale <= 0.6}
            className="rounded-lg p-2 text-cream hover:bg-leather disabled:opacity-40"
            aria-label="Reducir tamaño"
          >
            <ZoomOut size={18} />
          </button>

          <span className="min-w-12 text-center text-xs text-muted">
            {Math.round(scale * 100)}%
          </span>

          <button
            type="button"
            onClick={() =>
              setScale((current) =>
                Math.min(
                  1.8,
                  Number((current + 0.1).toFixed(1)),
                ),
              )
            }
            disabled={scale >= 1.8}
            className="rounded-lg p-2 text-cream hover:bg-leather disabled:opacity-40"
            aria-label="Aumentar tamaño"
          >
            <ZoomIn size={18} />
          </button>

          <span className="mx-1 h-6 w-px bg-border" />

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="rounded-lg p-2 text-cream transition hover:bg-leather"
            aria-label={
              isFullscreen
                ? 'Salir de pantalla completa'
                : 'Expandir lector'
            }
          >
            {isFullscreen ? (
              <Minimize2 size={18} />
            ) : (
              <Maximize2 size={18} />
            )}
          </button>
        </div>
      </div>

      {/* CONTENEDOR DEL LIBRO */}
      <div
        ref={viewerContainerRef}
        // Sin barras de desplazamiento mientras gira una hoja: si aparecen,
        // el libro cambia de ancho, se vuelve a crear y corta la animación.
        className={`w-full rounded-xl border border-border bg-[#29221c] p-3 ${isFullscreen
            ? 'min-h-0 flex-1 overflow-hidden rounded-lg p-2 md:p-4'
            : 'overflow-hidden'
          }`}
      >
        {isLoading && (
          <div className="flex min-h-[500px] items-center justify-center gap-3 text-muted">
            <LoaderCircle size={22} className="animate-spin" />
            Preparando las páginas del libro...
          </div>
        )}

        {error && (
          <p className="py-10 text-center text-red-400">
            {error}
          </p>
        )}

        {!isLoading && !error && pdfDocument && numPages > 0 && (
          <div
            ref={stageRef}
            className="pdf-flipbook-stage mx-auto"
            style={{
              maxWidth: `${pageWidth * 2}px`,
              width: '100%',
              padding: '8px 0',
            }}
          >
            <FlipBook
              key={`${bookId}-${numPages}`}
              ref={bookRef}
              className="pdf-flipbook"
              width={pageWidth}
              height={pageHeight}
              size="stretch"
              cover
              // Solo se usa al crear el libro. Al hacer zoom se vuelve
              // a crear, y así se abre en la página que estabas leyendo.
              startPage={pageNumber - 1}
              flipDuration={FLIP_DURATION}
              easing={easeInOut}
              shadowOpacity={0.6}
              onFlip={handleFlip}
              onFlipProgress={handleFlipProgress}
            >
              {/* PORTADA */}
              <FlipPage
                density="hard"
                className="pdf-flip-page pdf-flip-cover"
              >
                <PdfCanvasPage
                  pdf={pdfDocument}
                  pageNumber={1}
                  shouldRender={shouldRenderPage(1)}
                  marked={bookmarks.includes(1)}
                  note={notes[1]}
                  color={colors[1]}
                />
              </FlipPage>

              {/* PÁGINAS INTERIORES */}
              {pdfPages.slice(1).map((page) => (
                <FlipPage
                  key={`pdf-page-${page}`}
                  className="pdf-flip-page"
                >
                  <PdfCanvasPage
                    pdf={pdfDocument}
                    pageNumber={page}
                    shouldRender={shouldRenderPage(page)}
                    marked={bookmarks.includes(page)}
                    note={notes[page]}
                    color={colors[page]}
                  />
                </FlipPage>
              ))}

              {needsBlankPage && (
                <FlipPage className="pdf-flip-page pdf-flip-empty">
                  <div
                    className="pdf-flip-empty-paper"
                    aria-label="Página en blanco"
                  />
                </FlipPage>
              )}

              {/* CONTRAPORTADA */}
              <FlipPage
                density="hard"
                className="pdf-flip-page pdf-flip-back-cover"
              >
                <div className="pdf-flip-back-cover-inner" />
              </FlipPage>
            </FlipBook>
          </div>
        )}
      </div>

      {/* MARCADORES GUARDADOS */}
      {!isFullscreen && bookmarks.length > 0 && (
        <div className="w-full rounded-xl border border-border bg-oak p-4">
          <div className="mb-3 flex items-center gap-2">
            <Bookmark size={17} className="text-gold" />

            <h3 className="font-serif text-sm text-cream">
              Mis páginas marcadas
            </h3>

            <span className="text-xs text-muted">
              ({bookmarks.length})
            </span>
          </div>

          <ul className="flex flex-col gap-2">
            {bookmarks.map((page) => (
              <li key={page} className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    goToBookmark(page)
                    sectionRef.current?.scrollIntoView({ block: 'start' })
                  }}
                  disabled={isLoading}
                  className={`w-28 shrink-0 rounded-lg border px-3 py-2 text-xs transition disabled:cursor-not-allowed disabled:opacity-40 ${pageNumber === normalizePage(page, numPages)
                      ? 'border-gold bg-leather text-gold'
                      : 'border-border text-cream hover:border-gold hover:bg-leather'
                    }`}
                >
                  Página {page}
                </button>

                <input
                  type="text"
                  value={notes[page] ?? ''}
                  onChange={(event) =>
                    setNotes((current) => ({
                      ...current,
                      [page]: event.target.value,
                    }))
                  }
                  maxLength={120}
                  placeholder="Añade un nombre o una nota"
                  aria-label={`Nota de la página ${page}`}
                  className="min-w-40 flex-1 rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-cream placeholder:text-muted focus:border-gold focus:outline-none"
                />

                <div
                  role="group"
                  aria-label={`Color de la cinta de la página ${page}`}
                  className="flex shrink-0 gap-1"
                >
                  {RIBBON_COLORS.map(({ name, value }) => {
                    const selected =
                      (colors[page] ?? RIBBON_COLORS[0].value) === value

                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() =>
                          setColors((current) => ({
                            ...current,
                            [page]: value,
                          }))
                        }
                        aria-label={name}
                        aria-pressed={selected}
                        title={name}
                        style={{ backgroundColor: value }}
                        className={`h-6 w-6 rounded-full border-2 ${selected ? 'border-cream' : 'border-transparent'
                          }`}
                      />
                    )
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => removeBookmark(page)}
                  aria-label={`Borrar marcador de la página ${page}`}
                  className="shrink-0 rounded-lg border border-border px-3 py-2 text-sm text-muted hover:border-gold hover:text-cream"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!isFullscreen && (
        <p className="text-xs text-muted">
          Utiliza las flechas del teclado o arrastra los bordes
          de las páginas para navegar.
        </p>
      )}
    </section>
  )
}

export default PdfViewer