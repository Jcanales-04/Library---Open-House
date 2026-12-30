import type {
  Book,
  OpenLibraryBook,
  OpenLibraryResponse,
  OpenLibraryWork,
  OpenLibraryEdition,
  OpenLibraryEditionsResponse,
  OpenLibraryAuthor,
  BookDetailData,
} from '../types/book'

const API_URL = 'https://openlibrary.org'

// Preparar los términos para las búsquedas de Open Library.
function prepareSearchTerms(searchTerm: string): string {
  return searchTerm
    .trim()
    .split(/\s+/)
    .map((word) => {
      const safeWord = word.replace(
        /[+\-&|!(){}\[\]^"~*?:\\/]/g,
        '\\$&'
      )

      return `${safeWord}*`
    })
    .join(' AND ')
}

// Convertir los datos originales en nuestro tipo Book.
function mapOpenLibraryBook(book: OpenLibraryBook): Book {
  return {
    id: book.key,

    title: book.title,

    author: book.author_name?.join(', ')
      ?? 'Autor desconocido',

    coverUrl: book.cover_i
      ? `https://covers.openlibrary.org/b/id/${book.cover_i}-M.jpg`
      : null,

    publishedYear: book.first_publish_year ?? null,

    openLibraryUrl: `${API_URL}${book.key}`,

    hasFullText: book.has_fulltext ?? false,

    ebookAccess: book.ebook_access,

    archiveIds: book.ia ?? [],

    authorKeys: book.author_key ?? [],

    subjects: book.subject ?? [],

    numberOfPages: book.number_of_pages_median ?? null,

    availability: book.availability,
  }
}

async function fetchOpenLibraryData<T>(
  url: string
): Promise<T> {
  const response = await fetch(url)

  if (!response.ok) {
    throw new Error(
      `Error al consultar Open Library: ${response.status}`
    )
  }

  return response.json() as Promise<T>
}

// Consultar libros en Open Library.
async function fetchBooks(
  searchParams: URLSearchParams
): Promise<Book[]> {
  const response = await fetch(
    `${API_URL}/search.json?${searchParams.toString()}`
  )

  if (!response.ok) {
    throw new Error('No se pudieron obtener los libros.')
  }

  const data: OpenLibraryResponse = await response.json()

  return data.docs.map(mapOpenLibraryBook)
}

// Buscar libros por título o autor.
export async function searchBooks(
  searchTerm: string
): Promise<Book[]> {
  const params = new URLSearchParams()

  const query = searchTerm.trim()

  if (query) {
    const searchTerms = prepareSearchTerms(query)

    params.set('q', `title:(${searchTerms})`)
  } else {
    params.set('q', 'ebook_access:public')
  }

  params.set(
    'fields',
    [
      'key',
      'title',
      'author_name',
      'author_key',
      'cover_i',
      'first_publish_year',
      'has_fulltext',
      'ebook_access',
      'ia',
      'subject',
      'number_of_pages_median',
      'public_scan_b',
      'availability',
    ].join(',')
  )

  params.set('limit', '12')
  params.set('lang', 'es')

  const titleResults = await fetchBooks(params)

  if (titleResults.length === 0 && query) {
    const authorParams = new URLSearchParams(params)

    authorParams.set(
      'q',
      `author:(${prepareSearchTerms(query)})`
    )

    return fetchBooks(authorParams)
  }

  return titleResults
}

// -----------------------------------------
// CONSULTAS PARA LAS FICHAS DE LIBROS
// -----------------------------------------

function normalizeWorkKey(workId: string): string {
  const cleanId = workId.trim()

  if (cleanId.startsWith('/works/')) {
    return cleanId
  }

  return `/works/${cleanId}`
}

// Obtener la información principal de una obra.
export async function getBookWork(
  workId: string
): Promise<OpenLibraryWork> {
  const workKey = normalizeWorkKey(workId)

  return fetchOpenLibraryData<OpenLibraryWork>(
    `${API_URL}${workKey}.json`
  )
}

// Obtener las ediciones disponibles de una obra.
export async function getBookEditions(
  workId: string
): Promise<OpenLibraryEdition[]> {
  const workKey = normalizeWorkKey(workId)

  const params = new URLSearchParams({
    limit: '20',
    offset: '0',
  })

  const data =
    await fetchOpenLibraryData<OpenLibraryEditionsResponse>(
      `${API_URL}${workKey}/editions.json?${params.toString()}`
    )

  return data.entries ?? []
}

// Obtener información de un autor.
export async function getBookAuthor(
  authorKey: string
): Promise<OpenLibraryAuthor> {
  const authorPath = authorKey.startsWith('/authors/')
    ? authorKey
    : `/authors/${authorKey}`

  return fetchOpenLibraryData<OpenLibraryAuthor>(
    `${API_URL}${authorPath}.json`
  )
}

export async function getBookAuthors(
  work: OpenLibraryWork
): Promise<OpenLibraryAuthor[]> {
  const authorReferences = work.authors ?? []

  const authorKeys = [
    ...new Set(
      authorReferences
        .map((reference) => reference.author?.key)
        .filter((key): key is string => Boolean(key))
    ),
  ].slice(0, 5)

  const authorResults = await Promise.allSettled(
    authorKeys.map((authorKey) => getBookAuthor(authorKey))
  )
  return authorResults
    .filter(
      (
        result
      ): result is PromiseFulfilledResult<OpenLibraryAuthor> =>
        result.status === 'fulfilled'
    )
    .map((result) => result.value)
}

export async function getBookDetailData(
  workId: string
): Promise<BookDetailData> {
  const [work, editions] = await Promise.all([
    getBookWork(workId),
    getBookEditions(workId),
  ])

  const authors = await getBookAuthors(work)

  return {
    work,
    editions,
    authors,
  }
}