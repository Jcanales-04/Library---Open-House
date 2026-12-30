
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import {
  BookOpen,
  Bookmark,
  CheckCircle2,
  Clock3,
  Trash2,
  LibraryBig,
  Search,
  BookMarked,
  FileText,
  Pencil,
  Filter,
  ChevronDown,
} from 'lucide-react'

import type {
  SavedBook,
  ReadingStatus,
} from '../types/book'

import {
  getSavedBooks,
  removeBookFromLibrary,
  updateReadingProgress,
  updateBookDetails,
} from '../services/localLibraryService'

import { getPdfThumbnail } from '../services/pdfStorageService'

type LibraryFilter = 'all' | ReadingStatus
type SourceFilter = 'all' | 'openlibrary' | 'pdf'

const LIBRARY_UPDATED_EVENT = 'library-updated'
const STORAGE_KEY = 'library-open-house-books'

function Library() {
  const navigate = useNavigate()

  const [books, setBooks] = useState<SavedBook[]>([])
  const [activeFilter, setActiveFilter] =
    useState<LibraryFilter>('all')

  const [activeSourceFilter, setActiveSourceFilter] =
    useState<SourceFilter>('all')

  const [searchTerm, setSearchTerm] = useState('')

  const [bookToDelete, setBookToDelete] =
    useState<SavedBook | null>(null)

  const [isDeleting, setIsDeleting] = useState(false)

  // Estados para editar los datos de un libro.
  const [bookToEdit, setBookToEdit] = useState<SavedBook | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editAuthor, setEditAuthor] = useState('')
  const [editYear, setEditYear] = useState('')
  const [editError, setEditError] = useState('')

  // Estados para registrar manualmente el progreso de Internet Archive.
  const [editingProgressBookId, setEditingProgressBookId] =
    useState<string | null>(null)

  const [currentPageInput, setCurrentPageInput] = useState('')
  const [totalPagesInput, setTotalPagesInput] = useState('')
  const [progressError, setProgressError] = useState('')

  // URLs temporales de las miniaturas almacenadas en IndexedDB.
  const [pdfThumbnails, setPdfThumbnails] =
    useState<Record<string, string>>({})

  // Mantener la biblioteca sincronizada.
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

    window.addEventListener('storage', handleStorageChange)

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

  // Recuperar las miniaturas de los PDF desde IndexedDB.
  useEffect(() => {
    let cancelled = false
    const objectUrls: string[] = []

    async function loadPdfThumbnails() {
      const pdfBooks = books.filter(
        (book) => book.source === 'pdf'
      )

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

      // Evitar actualizar el estado si el efecto ya fue desmontado.
      if (cancelled) {
        objectUrls.forEach((url) => URL.revokeObjectURL(url))
        return
      }

      const thumbnails: Record<string, string> = {}

      entries.forEach((entry) => {
        if (entry) {
          const [bookId, imageUrl] = entry
          thumbnails[bookId] = imageUrl
        }
      })

      setPdfThumbnails(thumbnails)
    }

    void loadPdfThumbnails()

    return () => {
      cancelled = true

      // Liberar las URLs anteriores para evitar fugas de memoria.
      objectUrls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [books])

  // Calcular estadísticas.
  const statistics = useMemo(() => ({
    total: books.length,

    pending: books.filter(
      (book) => book.status === 'pending'
    ).length,

    reading: books.filter(
      (book) => book.status === 'reading'
    ).length,

    finished: books.filter(
      (book) => book.status === 'finished'
    ).length,
  }), [books])

  // Filtrar libros.
  const filteredBooks = useMemo(() => {
    return books.filter((book) => {
      const matchesStatus =
        activeFilter === 'all' ||
        book.status === activeFilter

      // Los registros antiguos sin source se consideran libros de catálogo.
      const matchesSource =
        activeSourceFilter === 'all' ||
        (activeSourceFilter === 'pdf' && book.source === 'pdf') ||
        (activeSourceFilter === 'openlibrary' && book.source !== 'pdf')

      const normalizedSearch = searchTerm.toLowerCase().trim()

      const matchesSearch =
        book.title.toLowerCase().includes(normalizedSearch) ||
        book.author.toLowerCase().includes(normalizedSearch)

      return matchesStatus && matchesSource && matchesSearch
    })
  }, [books, activeFilter, activeSourceFilter, searchTerm])

  // Mostrar confirmación de eliminación.
  function handleRemoveBook(bookId: string) {
    const selectedBook = books.find(
      (book) => book.id === bookId
    )

    if (!selectedBook) return

    setBookToDelete(selectedBook)
  }

  // Confirmar eliminación.
  async function confirmRemoveBook() {
    if (!bookToDelete || isDeleting) return

    setIsDeleting(true)

    try {
      await removeBookFromLibrary(bookToDelete.id)

      setBooks(getSavedBooks())
      setBookToDelete(null)
    } catch {
      window.alert(
        'No se pudo eliminar el libro. Inténtalo nuevamente.'
      )
    } finally {
      setIsDeleting(false)
    }
  }

  // Abrir el formulario de edición de un libro.
  function handleEditBook(book: SavedBook) {
    setBookToEdit(book)
    setEditTitle(book.title)
    setEditAuthor(book.author)
    setEditYear(book.publishedYear ? String(book.publishedYear) : '')
    setEditError('')
  }

  // Guardar los cambios de información del libro.
  function handleSaveBookDetails() {
    if (!bookToEdit) return

    const title = editTitle.trim()
    const author = editAuthor.trim()
    const yearText = editYear.trim()
    const publishedYear = yearText === '' ? null : Number(yearText)

    if (!title || !author) {
      setEditError('El título y el autor son obligatorios.')
      return
    }

    if (
      publishedYear !== null &&
      (!Number.isInteger(publishedYear) || publishedYear < 1 || publishedYear > 9999)
    ) {
      setEditError('Ingresa un año válido o deja el campo vacío.')
      return
    }

    updateBookDetails(bookToEdit.id, {
      title,
      author,
      publishedYear,
    })

    setBooks(getSavedBooks())
    setBookToEdit(null)
    setEditError('')
  }

  function handleCancelEditBook() {
    setBookToEdit(null)
    setEditTitle('')
    setEditAuthor('')
    setEditYear('')
    setEditError('')
  }

  // Calcular progreso.
  function getReadingProgress(book: SavedBook) {
    if (!book.totalPages || book.totalPages <= 0) {
      return 0
    }

    return Math.min(
      100,
      Math.round((book.currentPage / book.totalPages) * 100)
    )
  }

  // Identificar documentos PDF.
  function isPdfBook(book: SavedBook) {
    return book.source === 'pdf'
  }

  // Identificar libros disponibles en Internet Archive.
  function isArchiveBook(book: SavedBook) {
    return (
      !isPdfBook(book) &&
      Boolean(book.archiveIds?.length || book.availability?.identifier)
    )
  }

  // Abrir el formulario de progreso manual de Internet Archive.
  function handleEditProgress(book: SavedBook) {
    setEditingProgressBookId(book.id)

    setCurrentPageInput(
      book.currentPage > 0 ? String(book.currentPage) : '1'
    )

    setTotalPagesInput(
      book.totalPages ? String(book.totalPages) : ''
    )

    setProgressError('')
  }

  // Guardar el progreso manual de Internet Archive.
  function handleSaveProgress(bookId: string) {
    const currentPage = Number(currentPageInput)
    const totalPages = Number(totalPagesInput)

    if (
      !Number.isInteger(currentPage) ||
      !Number.isInteger(totalPages) ||
      currentPage < 1 ||
      totalPages < 1
    ) {
      setProgressError('Ingresa números enteros mayores que cero.')
      return
    }

    if (currentPage > totalPages) {
      setProgressError(
        'La página actual no puede ser mayor que el total de páginas.'
      )
      return
    }

    updateReadingProgress(bookId, currentPage, totalPages)

    setBooks(getSavedBooks())
    setEditingProgressBookId(null)
    setCurrentPageInput('')
    setTotalPagesInput('')
    setProgressError('')
  }

  // Cancelar la edición del progreso.
  function handleCancelProgress() {
    setEditingProgressBookId(null)
    setCurrentPageInput('')
    setTotalPagesInput('')
    setProgressError('')
  }

  // Abrir cualquier libro en el lector.
  function handleContinueReading(book: SavedBook) {
    navigate('/reader', {
      state: { bookId: book.id },
    })
  }

  // Estilos según el estado.
  function getStatusStyle(status: ReadingStatus) {
    switch (status) {
      case 'pending':
        return 'border-amber-700/40 bg-amber-950/30 text-amber-300'

      case 'reading':
        return 'border-blue-800/50 bg-blue-950/30 text-blue-300'

      case 'finished':
        return 'border-green-800/50 bg-green-950/30 text-green-300'

      default:
        return 'border-border bg-ink text-muted'
    }
  }

  // Texto del estado.
  function getStatusLabel(status: ReadingStatus) {
    switch (status) {
      case 'pending':
        return 'Pendiente'

      case 'reading':
        return 'En progreso'

      case 'finished':
        return 'Terminado'
    }
  }

  // Configuración de filtros por estado de lectura.
  const filters = [
    { id: 'all', label: 'Todos', count: statistics.total },
    { id: 'pending', label: 'Pendientes', count: statistics.pending },
    { id: 'reading', label: 'En progreso', count: statistics.reading },
    { id: 'finished', label: 'Terminados', count: statistics.finished },
  ] as const

  // Configuración de filtros por procedencia.
  const sourceFilters = [
    { id: 'all', label: 'Todas las procedencias', count: books.length },
    { id: 'openlibrary', label: 'Open Library', count: books.filter((book) => book.source !== 'pdf').length },
    { id: 'pdf', label: 'PDF personales', count: books.filter((book) => book.source === 'pdf').length },
  ] as const

  return (
    <div className="mx-auto max-w-7xl space-y-8">

      {/* Encabezado */}
      <section>
        <div className="mb-3 flex items-center gap-2 text-gold">
          <LibraryBig size={19} />

          <span className="text-xs uppercase tracking-widest">
            Espacio personal
          </span>
        </div>

        <h1 className="font-serif text-3xl text-cream md:text-4xl">
          Mi biblioteca
        </h1>

        <p className="mt-3 text-muted">
          Organiza tus lecturas y continúa donde las dejaste.
        </p>
      </section>

      {/* Estadísticas */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">

        <div className="rounded-xl border border-border bg-oak p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted">Total de libros</span>
            <BookOpen size={19} className="text-gold" />
          </div>

          <p className="mt-3 font-serif text-3xl text-cream">
            {statistics.total}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-oak p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted">Pendientes</span>
            <Bookmark size={19} className="text-gold" />
          </div>

          <p className="mt-3 font-serif text-3xl text-cream">
            {statistics.pending}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-oak p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted">En progreso</span>
            <Clock3 size={19} className="text-gold" />
          </div>

          <p className="mt-3 font-serif text-3xl text-cream">
            {statistics.reading}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-oak p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted">Terminados</span>
            <CheckCircle2 size={19} className="text-gold" />
          </div>

          <p className="mt-3 font-serif text-3xl text-cream">
            {statistics.finished}
          </p>
        </div>

      </section>

      {/* Buscador y filtros */}
      <section className="space-y-5">

        <div className="relative">
          <Search
            size={19}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-muted"
          />

          <input
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Buscar en mi biblioteca..."
            className="
              w-full rounded-lg border border-border
              bg-oak py-3 pl-12 pr-4 text-cream
              outline-none placeholder:text-muted
              transition-colors focus:border-gold
            "
          />
        </div>

        {/* Barra unificada de filtros */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Filtro principal: estado de lectura */}
          <div
            className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-border/80 bg-ink/70 p-1.5"
            role="group"
            aria-label="Filtrar por estado de lectura"
          >
            {filters.map((filter) => (
              <button
                key={filter.id}
                type="button"
                onClick={() => setActiveFilter(filter.id)}
                aria-pressed={activeFilter === filter.id}
                className={`
                  flex shrink-0 items-center justify-center gap-2
                  rounded-lg px-3.5 py-2.5
                  text-sm font-medium transition-all duration-200
                  ${activeFilter === filter.id
                    ? 'bg-leather text-gold-light shadow-sm ring-1 ring-gold/30'
                    : 'text-muted hover:bg-oak/70 hover:text-cream'
                  }
                `}
              >
                <span>{filter.label}</span>
                <span className={`text-xs tabular-nums ${activeFilter === filter.id ? 'text-gold-light/80' : 'text-muted/70'}`}>
                  {filter.count}
                </span>
              </button>
            ))}
          </div>

          {/* Filtro secundario: procedencia */}
          <div className="flex shrink-0 items-center gap-3">
            <label
              htmlFor="source-filter"
              className="flex items-center gap-2 text-xs font-medium text-muted"
            >
              <Filter size={14} />
              <span>Procedencia</span>
            </label>

            <div className="relative">
              <select
                id="source-filter"
                value={activeSourceFilter}
                onChange={(event) => setActiveSourceFilter(event.target.value as SourceFilter)}
                className="min-w-[205px] appearance-none rounded-lg border border-border/80 bg-oak py-2.5 pl-3.5 pr-10 text-sm text-cream outline-none transition-colors hover:border-gold/50 focus:border-gold focus:ring-2 focus:ring-gold/20"
                aria-label="Filtrar por procedencia"
              >
                {sourceFilters.map((filter) => (
                  <option key={filter.id} value={filter.id} className="bg-oak text-cream">
                    {filter.label} ({filter.count})
                  </option>
                ))}
              </select>
              <ChevronDown
                size={16}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gold"
              />
            </div>
          </div>
        </div>

      </section>

      {/* Lista de libros */}
      <section>

        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-serif text-xl text-cream">
            {activeFilter === 'all'
              ? 'Todos mis libros'
              : filters.find(
                (filter) => filter.id === activeFilter
              )?.label}
            {activeSourceFilter !== 'all' && (
              <span className="ml-2 text-sm font-sans text-gold">
                · {sourceFilters.find((filter) => filter.id === activeSourceFilter)?.label}
              </span>
            )}
          </h2>

          <span className="text-sm text-muted">
            {filteredBooks.length} libros
          </span>
        </div>

        {/* Biblioteca vacía */}
        {filteredBooks.length === 0 && (
          <div className="
            rounded-xl border border-border
            bg-oak px-6 py-16 text-center
          ">
            <BookMarked
              size={45}
              className="mx-auto mb-5 text-gold"
            />

            <h3 className="font-serif text-xl text-cream">
              {books.length === 0
                ? 'Tu biblioteca está esperando historias'
                : 'No encontramos libros'}
            </h3>

            <p className="mx-auto mt-3 max-w-md text-sm text-muted">
              {books.length === 0
                ? 'Explora nuestro catálogo y agrega tus primeros libros para comenzar tu colección personal.'
                : 'Prueba con otra búsqueda o selecciona una categoría diferente.'}
            </p>
          </div>
        )}

        {/* Tarjetas */}
        {filteredBooks.length > 0 && (
          <div className="
            grid grid-cols-1 gap-5
            sm:grid-cols-2 xl:grid-cols-3
            2xl:gap-6
          ">
            {filteredBooks.map((book) => {
              const progress = getReadingProgress(book)
              const isPdf = isPdfBook(book)
              const isArchive = isArchiveBook(book)
              const isEditingProgress = editingProgressBookId === book.id

              // Los PDF muestran su miniatura; Open Library conserva su portada.
              const coverImage = isPdf
                ? pdfThumbnails[book.id]
                : book.coverUrl

              return (
                <article
                  key={book.id}
                  className="
                    group rounded-xl border border-border
                    bg-oak p-4 transition-colors
                    hover:border-gold/50
                  "
                >

                  {/* Portada */}
                  <div className="
                    aspect-[4/3] overflow-hidden
                    rounded-lg border border-border bg-ink
                  ">
                    {coverImage ? (
                      <img
                        src={coverImage}
                        alt={`Portada de ${book.title}`}
                        loading="lazy"
                        className="
                          h-full w-full object-contain
                          transition-transform duration-300
                          group-hover:scale-[1.02]
                        "
                      />
                    ) : (
                      <div className="
                        flex h-full w-full flex-col
                        items-center justify-center gap-3
                      ">
                        {isPdf ? (
                          <FileText
                            size={36}
                            className="text-gold"
                          />
                        ) : (
                          <BookOpen
                            size={36}
                            className="text-gold"
                          />
                        )}

                        <span className="text-xs text-muted">
                          Sin portada
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Información */}
                  <div className="mt-4 space-y-3">

                    <div>
                      <h3 className="
                        line-clamp-2 font-serif
                        text-base font-semibold text-cream
                      ">
                        {book.title}
                      </h3>

                      <p className="
                        mt-1 line-clamp-1 text-sm text-muted
                      ">
                        {book.author}
                      </p>
                    </div>

                    {/* Estado */}
                    <div className="space-y-1.5">
                      <span className="text-xs text-muted">
                        Estado de lectura
                      </span>

                      <div>
                        <span className={`
                          inline-flex items-center gap-1.5
                          rounded-full border px-2.5 py-1
                          text-xs font-medium
                          ${getStatusStyle(book.status)}
                        `}>
                          {book.status === 'finished' && (
                            <CheckCircle2 size={13} />
                          )}

                          {book.status === 'reading' && (
                            <Clock3 size={13} />
                          )}

                          {book.status === 'pending' && (
                            <Bookmark size={13} />
                          )}

                          {getStatusLabel(book.status)}
                        </span>
                      </div>
                    </div>

                    {/* Progreso de lectura */}
                    {(isPdf || isArchive) && book.totalPages && (
                      <div className="space-y-1.5">

                        <div className="
                          flex items-center justify-between text-xs
                        ">
                          <span className="text-muted">Progreso</span>

                          <span className="text-gold">
                            {progress}%
                          </span>
                        </div>

                        <div className="
                          h-1.5 w-full overflow-hidden
                          rounded-full bg-ink
                        ">
                          <div
                            className="
                              h-full rounded-full bg-gold
                              transition-all
                            "
                            style={{ width: `${progress}%` }}
                          />
                        </div>

                        <p className="text-xs text-muted">
                          {book.currentPage} / {book.totalPages} páginas
                        </p>
                      </div>
                    )}

                    {/* Registro manual para libros de Internet Archive */}
                    {isArchive && (
                      <div className="space-y-3 rounded-lg border border-border bg-ink/40 p-3">
                        {book.totalPages ? (
                          <p className="text-xs text-muted">
                            Progreso registrado: {book.currentPage} de{' '}
                            {book.totalPages} páginas ({progress}%).
                          </p>
                        ) : (
                          <p className="text-xs text-muted">
                            Aún no has registrado tu progreso de lectura.
                          </p>
                        )}

                        {!isEditingProgress ? (
                          <button
                            type="button"
                            onClick={() => handleEditProgress(book)}
                            className="
                              w-full rounded-lg border border-gold/50
                              px-3 py-2 text-xs font-medium text-gold-light
                              transition-colors hover:bg-leather/40
                            "
                          >
                            {book.totalPages
                              ? 'Actualizar páginas'
                              : 'Registrar páginas'}
                          </button>
                        ) : (
                          <div className="space-y-3">
                            <div className="grid grid-cols-2 gap-3">
                              <label className="space-y-1.5">
                                <span className="block text-xs text-muted">
                                  Página actual
                                </span>

                                <input
                                  type="number"
                                  min="1"
                                  step="1"
                                  value={currentPageInput}
                                  onChange={(event) => {
                                    setCurrentPageInput(event.target.value)
                                    setProgressError('')
                                  }}
                                  placeholder="Ej. 45"
                                  className="
                                    w-full rounded-lg border border-border
                                    bg-oak px-3 py-2 text-sm text-cream
                                    outline-none focus:border-gold
                                  "
                                />
                              </label>

                              <label className="space-y-1.5">
                                <span className="block text-xs text-muted">
                                  Total de páginas
                                </span>

                                <input
                                  type="number"
                                  min="1"
                                  step="1"
                                  value={totalPagesInput}
                                  onChange={(event) => {
                                    setTotalPagesInput(event.target.value)
                                    setProgressError('')
                                  }}
                                  placeholder="Ej. 320"
                                  className="
                                    w-full rounded-lg border border-border
                                    bg-oak px-3 py-2 text-sm text-cream
                                    outline-none focus:border-gold
                                  "
                                />
                              </label>
                            </div>

                            {progressError && (
                              <p className="text-xs text-red-400">
                                {progressError}
                              </p>
                            )}

                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={handleCancelProgress}
                                className="
                                  flex-1 rounded-lg border border-border
                                  px-3 py-2 text-xs text-muted
                                  transition-colors hover:bg-leather/30
                                "
                              >
                                Cancelar
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSaveProgress(book.id)}
                                className="
                                  flex-1 rounded-lg border border-gold
                                  bg-leather/40 px-3 py-2 text-xs
                                  font-medium text-gold-light
                                  transition-colors hover:bg-leather
                                "
                              >
                                Guardar progreso
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Fecha */}
                    <p className="text-xs text-muted">
                      Agregado el{' '}
                      {new Date(book.addedAt).toLocaleDateString('es-HN')}
                    </p>

                    {/* Acciones de la tarjeta */}
                    <div className="flex items-center gap-2">

                      {/* Abrir libro */}
                      <button
                        type="button"
                        onClick={() => handleContinueReading(book)}
                        className="
                          flex min-w-0 flex-1 items-center
                          justify-center gap-2
                          rounded-lg border border-gold
                          bg-leather/30 px-3 py-2.5
                          text-xs font-medium text-gold-light
                          whitespace-nowrap transition-all
                          hover:bg-leather
                        "
                      >
                        <BookOpen size={14} className="shrink-0" />

                        {isPdfBook(book)
                          ? 'Continuar leyendo'
                          : 'Leer libro'}
                      </button>

                      {/* Editar información del libro */}
                      <button
                        type="button"
                        onClick={() => handleEditBook(book)}
                        aria-label={`Editar información de ${book.title}`}
                        title="Editar libro"
                        className="
                          flex shrink-0 items-center justify-center
                          rounded-lg border border-gold/40
                          bg-leather/20 p-2.5 text-gold-light
                          transition-colors hover:bg-leather/50
                        "
                      >
                        <Pencil size={15} />
                      </button>

                      {/* Eliminar libro */}
                      <button
                        type="button"
                        onClick={() => handleRemoveBook(book.id)}
                        aria-label={`Eliminar ${book.title} de mi biblioteca`}
                        title="Eliminar libro"
                        className="
                          flex shrink-0 items-center justify-center
                          rounded-lg border border-red-900/50
                          bg-red-950/20 p-2.5 text-red-400
                          transition-colors hover:bg-red-950/50
                        "
                      >
                        <Trash2 size={15} />
                      </button>

                    </div>

                  </div>
                </article>
              )
            })}
          </div>
        )}

      </section>

      {/* Modal para editar información del libro */}
      {bookToEdit && (
        <div
          className="
            fixed inset-0 z-50 flex items-center
            justify-center bg-black/75 p-4
            backdrop-blur-sm
          "
          onClick={handleCancelEditBook}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-book-title"
            className="
              w-full max-w-md rounded-2xl
              border border-gold/30 bg-oak
              p-6 shadow-2xl
            "
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-6">
              <div className="mb-3 flex items-center gap-2 text-gold">
                <Pencil size={18} />
                <span className="text-xs uppercase tracking-widest">
                  Mi colección
                </span>
              </div>

              <h2
                id="edit-book-title"
                className="font-serif text-2xl text-cream"
              >
                Editar libro
              </h2>
              <p className="mt-2 text-sm text-muted">
                Actualiza los datos bibliográficos de tu ejemplar.
              </p>
            </div>

            <div className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-sm text-cream">Título</span>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(event) => {
                    setEditTitle(event.target.value)
                    setEditError('')
                  }}
                  maxLength={180}
                  autoFocus
                  className="w-full rounded-lg border border-border bg-ink px-3 py-2.5 text-sm text-cream outline-none focus:border-gold"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm text-cream">Autor</span>
                <input
                  type="text"
                  value={editAuthor}
                  onChange={(event) => {
                    setEditAuthor(event.target.value)
                    setEditError('')
                  }}
                  maxLength={180}
                  className="w-full rounded-lg border border-border bg-ink px-3 py-2.5 text-sm text-cream outline-none focus:border-gold"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm text-cream">Año de publicación</span>
                <input
                  type="number"
                  min="1"
                  max="9999"
                  step="1"
                  value={editYear}
                  onChange={(event) => {
                    setEditYear(event.target.value)
                    setEditError('')
                  }}
                  placeholder="Ej. 1997"
                  className="w-full rounded-lg border border-border bg-ink px-3 py-2.5 text-sm text-cream outline-none focus:border-gold"
                />
                <span className="text-xs text-muted">
                  Puedes dejarlo vacío si no conoces el año.
                </span>
              </label>

              {editError && (
                <p role="alert" className="text-sm text-red-400">
                  {editError}
                </p>
              )}
            </div>

            <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row">
              <button
                type="button"
                onClick={handleCancelEditBook}
                className="flex-1 rounded-lg border border-border px-4 py-3 text-sm text-cream transition hover:border-leather hover:bg-leather/20"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveBookDetails}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-gold bg-leather/40 px-4 py-3 text-sm font-medium text-gold-light transition hover:bg-leather"
              >
                Guardar cambios
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de confirmación */}
      {bookToDelete && (
        <div
          className="
            fixed inset-0 z-50 flex items-center
            justify-center bg-black/75 p-4
            backdrop-blur-sm
          "
          onClick={() => {
            if (!isDeleting) setBookToDelete(null)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-modal-title"
            className="
              w-full max-w-md rounded-2xl
              border border-gold/30 bg-oak
              p-6 shadow-2xl
            "
            onClick={(event) => event.stopPropagation()}
          >

            <div className="
              mx-auto mb-5 flex h-14 w-14
              items-center justify-center
              rounded-full border border-red-900/60
              bg-red-950/30
            ">
              <Trash2
                size={25}
                className="text-red-400"
              />
            </div>

            <div className="text-center">
              <h2
                id="delete-modal-title"
                className="font-serif text-2xl text-cream"
              >
                ¿Eliminar este libro?
              </h2>

              <p className="
                mt-3 text-sm leading-relaxed text-muted
              ">
                Estás a punto de eliminar{' '}

                <span className="font-medium text-gold">
                  {bookToDelete.title}
                </span>

                {' '}de tu biblioteca. Esta acción no se puede deshacer.
              </p>
            </div>

            <div className="
              mt-7 flex flex-col-reverse
              gap-3 sm:flex-row
            ">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setBookToDelete(null)}
                className="
                  flex-1 rounded-lg border border-border
                  px-4 py-3 text-sm text-cream
                  transition hover:border-leather
                  hover:bg-leather/20 disabled:opacity-50
                "
              >
                Cancelar
              </button>

              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmRemoveBook}
                className="
                  flex flex-1 items-center justify-center
                  gap-2 rounded-lg border border-red-900
                  bg-red-950/40 px-4 py-3
                  text-sm font-medium text-red-300
                  transition hover:bg-red-900/50
                  disabled:cursor-not-allowed disabled:opacity-50
                "
              >
                <Trash2 size={16} />

                {isDeleting
                  ? 'Eliminando...'
                  : 'Eliminar libro'}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  )
}

export default Library