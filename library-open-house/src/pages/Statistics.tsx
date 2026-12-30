
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import {
  LibraryBig,
  BookOpen,
  Bookmark,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Trophy,
  Star,
  Lock,
  Medal,
} from 'lucide-react'

import type { SavedBook } from '../types/book'

import { getSavedBooks } from '../services/localLibraryService'

import {
  syncAchievements,
} from '../services/achievementService'

import type {
  Achievement,
} from '../services/achievementService'

const LIBRARY_UPDATED_EVENT = 'library-updated'
const STORAGE_KEY = 'library-open-house-books'

function Statistics() {
  const [books, setBooks] = useState<SavedBook[]>([])
  const [achievements, setAchievements] = useState<Achievement[]>([])

  // Mantener la biblioteca y los logros sincronizados.
  useEffect(() => {
    const updateBooks = () => {
      const currentBooks = getSavedBooks()

      setBooks(currentBooks)

      // Comprobar si se han conseguido nuevos logros.
      const updatedAchievements = syncAchievements(currentBooks)

      setAchievements(updatedAchievements)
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

  // Calcular estadísticas.
  const statistics = useMemo(() => {
    const total = books.length

    const finished = books.filter(
      (book) => book.status === 'finished'
    ).length

    const reading = books.filter(
      (book) => book.status === 'reading'
    ).length

    const pending = books.filter(
      (book) => book.status === 'pending'
    ).length

    const completionRate = total > 0
      ? Math.round((finished / total) * 100)
      : 0

    return {
      total,
      finished,
      reading,
      pending,
      completionRate,
    }
  }, [books])

  // Libros que se están leyendo.
  // Mostrar primero el libro leído más recientemente.
  const readingBooks = useMemo(() => {
    return books
      .filter((book) => book.status === 'reading')
      .sort((a, b) => {
        const dateA = new Date(
          a.lastReadAt || a.addedAt
        ).getTime()

        const dateB = new Date(
          b.lastReadAt || b.addedAt
        ).getTime()

        return dateB - dateA
      })
  }, [books])

  // Mensajes dinámicos según el progreso del lector.
  const encouragement = useMemo(() => {
    const { total, finished, reading } = statistics

    if (finished >= 10) {
      return {
        eyebrow: 'UN CAMINO LLENO DE HISTORIAS',
        title: '¡Diez historias o más, qué gran recorrido!',
        description:
          'Has construido una colección de experiencias y conocimientos. Cada libro terminado representa una nueva historia que ahora forma parte de ti.',
        highlight: 'Tu curiosidad te está llevando lejos.',
        icon: Trophy,
      }
    }

    if (finished >= 5) {
      return {
        eyebrow: 'TU CONSTANCIA MERECE CELEBRARSE',
        title: '¡Ya llevas cinco libros o más!',
        description:
          'Has demostrado que puedes llegar hasta la última página. Sigue explorando, todavía quedan muchísimas historias por descubrir.',
        highlight: 'Cada libro terminado es un nuevo logro.',
        icon: Trophy,
      }
    }

    if (finished >= 1) {
      return {
        eyebrow: 'UN LOGRO QUE MERECE CELEBRARSE',
        title: '¡Felicidades por tus libros terminados!',
        description:
          'Has llegado hasta el final de una historia y eso merece reconocerse. Cada libro que terminas abre la puerta a nuevos mundos y conocimientos.',
        highlight: 'Sigue así, tu próxima historia te espera.',
        icon: Star,
      }
    }

    if (reading > 0) {
      return {
        eyebrow: 'VAS POR BUEN CAMINO',
        title: '¡Sigue disfrutando tu lectura!',
        description:
          'Ya has comenzado una nueva historia. No necesitas apresurarte: disfruta cada capítulo y avanza a tu propio ritmo.',
        highlight: 'Lo importante es disfrutar el camino.',
        icon: BookOpen,
      }
    }

    if (total === 0) {
      return {
        eyebrow: 'EL COMIENZO DE UNA HISTORIA',
        title: 'Tu próxima aventura comienza aquí.',
        description:
          'Toda gran colección empieza con un primer libro. Descubre una historia que despierte tu curiosidad y comienza tu propio camino como lector.',
        highlight: 'Todo gran viaje comienza con una página.',
        icon: Sparkles,
      }
    }

    return {
      eyebrow: 'ES MOMENTO DE DESCUBRIR',
      title: 'Tienes nuevas historias esperándote.',
      description:
        'Tu biblioteca ya está tomando forma. Elige uno de tus libros pendientes y date la oportunidad de descubrir algo nuevo.',
      highlight: 'Una buena historia siempre merece su momento.',
      icon: Sparkles,
    }
  }, [statistics])

  // Distribución de la colección.
  const statusItems = [
    {
      label: 'Terminados',
      count: statistics.finished,
      percentage: statistics.total > 0
        ? (statistics.finished / statistics.total) * 100
        : 0,
      color: 'bg-emerald-500',
      icon: CheckCircle2,
    },
    {
      label: 'En progreso',
      count: statistics.reading,
      percentage: statistics.total > 0
        ? (statistics.reading / statistics.total) * 100
        : 0,
      color: 'bg-gold',
      icon: BookOpen,
    },
    {
      label: 'Pendientes',
      count: statistics.pending,
      percentage: statistics.total > 0
        ? (statistics.pending / statistics.total) * 100
        : 0,
      color: 'bg-leather',
      icon: Bookmark,
    },
  ]

  // Calcular el progreso cuando conocemos el total de páginas.
  function getReadingProgress(book: SavedBook): number | null {
    if (!book.totalPages || book.totalPages <= 0) {
      return null
    }

    return Math.min(
      100,
      Math.round((book.currentPage / book.totalPages) * 100)
    )
  }

  // Formatear fecha del logro.
  function formatAchievementDate(date: string): string {
    return new Date(date).toLocaleDateString('es-HN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
  }

  const EncouragementIcon = encouragement.icon

  const unlockedAchievements = achievements.filter(
    (achievement) => achievement.unlockedAt !== null
  )

  return (
    <div className="mx-auto max-w-6xl space-y-8">

      {/* Encabezado */}
      <section>
        <div className="mb-3 flex items-center gap-2 text-gold">
          <LibraryBig size={19} />

          <span className="text-xs uppercase tracking-widest">
            Tu espacio de lectura
          </span>
        </div>

        <h1 className="font-serif text-3xl text-cream md:text-4xl">
          Tu progreso
        </h1>

        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
          Cada libro tiene algo que enseñarte.
          Descubre cuánto has avanzado en tu camino como lector.
        </p>
      </section>

      {/* Mensaje de motivación */}
      <section className="
        relative overflow-hidden
        rounded-2xl border border-gold/30
        bg-gradient-to-br from-oak to-leather/40
        p-6 md:p-8
      ">
        <div className="
          pointer-events-none absolute
          -right-8 -top-8 opacity-[0.06]
        ">
          <EncouragementIcon size={210} strokeWidth={1} />
        </div>

        <div className="relative z-10 max-w-2xl">

          <div className="mb-5 flex items-center gap-2 text-gold">
            <Sparkles size={17} />

            <span className="text-xs font-medium tracking-[0.18em]">
              {encouragement.eyebrow}
            </span>
          </div>

          <h2 className="
            max-w-xl font-serif text-2xl
            leading-tight text-cream md:text-3xl
          ">
            {encouragement.title}
          </h2>

          <p className="
            mt-4 max-w-xl text-sm
            leading-relaxed text-muted md:text-base
          ">
            {encouragement.description}
          </p>

          <div className="
            mt-6 flex items-center gap-2
            text-sm font-medium text-gold
          ">
            <Star size={16} />
            {encouragement.highlight}
          </div>

          <Link
            to="/discover"
            className="
              mt-7 inline-flex items-center
              gap-2 rounded-lg bg-gold
              px-5 py-3 text-sm font-semibold
              text-ink transition-colors
              hover:bg-gold-light
            "
          >
            Descubrir nuevas historias
            <ArrowRight size={17} />
          </Link>

        </div>
      </section>

      {/* Indicadores principales */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">

        <article className="
          flex items-center gap-5
          rounded-xl border border-border
          bg-oak p-6
        ">
          <div className="
            flex h-14 w-14 shrink-0
            items-center justify-center
            rounded-xl bg-leather/30
          ">
            <LibraryBig size={27} className="text-gold" />
          </div>

          <div>
            <p className="font-serif text-4xl text-cream">
              {statistics.total}
            </p>

            <p className="mt-1 text-sm text-muted">
              Libros en tu biblioteca
            </p>
          </div>
        </article>

        <article className="
          flex items-center gap-5
          rounded-xl border border-border
          bg-oak p-6
        ">
          <div className="
            flex h-14 w-14 shrink-0
            items-center justify-center
            rounded-xl bg-emerald-950/30
          ">
            <CheckCircle2
              size={27}
              className="text-emerald-400"
            />
          </div>

          <div>
            <p className="font-serif text-4xl text-cream">
              {statistics.finished}
            </p>

            <p className="mt-1 text-sm text-muted">
              Libros terminados
            </p>
          </div>
        </article>

      </section>

      {/* Sistema de logros */}
      <section className="
        rounded-xl border border-border
        bg-oak p-6 md:p-8
      ">

        <div className="
          mb-6 flex flex-col gap-3
          sm:flex-row sm:items-center
          sm:justify-between
        ">

          <div className="flex items-center gap-3">
            <div className="
              flex h-12 w-12 items-center
              justify-center rounded-xl
              bg-leather/30
            ">
              <Trophy size={24} className="text-gold" />
            </div>

            <div>
              <h2 className="font-serif text-xl text-cream">
                Tus logros
              </h2>

              <p className="mt-1 text-sm text-muted">
                Cada historia completada merece celebrarse.
              </p>
            </div>
          </div>

          <span className="
            w-fit rounded-full border border-gold/30
            bg-leather/20 px-3 py-1.5
            text-xs font-medium text-gold
          ">
            {unlockedAchievements.length} de {achievements.length} desbloqueados
          </span>

        </div>

        <div className="
          grid grid-cols-1 gap-4
          sm:grid-cols-2
        ">

          {achievements.map((achievement) => {
            const isUnlocked = achievement.unlockedAt !== null

            return (
              <article
                key={achievement.id}
                className={`
                  relative overflow-hidden
                  rounded-xl border p-5
                  transition-all duration-300
                  ${isUnlocked
                    ? 'border-gold/40 bg-gradient-to-br from-leather/40 to-ink/50'
                    : 'border-border bg-ink/40 opacity-75'
                  }
                `}
              >

                {isUnlocked && (
                  <div className="
                    absolute right-3 top-3
                    flex items-center gap-1
                    rounded-full border border-emerald-800/40
                    bg-emerald-950/40 px-2 py-1
                    text-[10px] font-medium text-emerald-400
                  ">
                    <CheckCircle2 size={12} />
                    Desbloqueado
                  </div>
                )}

                <div className="flex items-start gap-4">

                  <div className={`
                    flex h-14 w-14 shrink-0
                    items-center justify-center
                    rounded-xl border text-3xl
                    ${isUnlocked
                      ? 'border-gold/40 bg-gold/10'
                      : 'border-border bg-oak grayscale'
                    }
                  `}>
                    {isUnlocked
                      ? achievement.icon
                      : <Lock size={23} className="text-muted" />}
                  </div>

                  <div className="min-w-0 flex-1">

                    <h3 className={`
                      font-serif text-lg
                      ${isUnlocked ? 'text-gold' : 'text-cream'}
                    `}>
                      {achievement.title}
                    </h3>

                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      {isUnlocked
                        ? achievement.description
                        : achievement.requirement}
                    </p>

                    {isUnlocked && achievement.unlockedAt && (
                      <p className="
                        mt-3 flex items-center gap-1.5
                        text-[11px] text-emerald-400
                      ">
                        <CheckCircle2 size={12} />
                        Conseguido el {formatAchievementDate(achievement.unlockedAt)}
                      </p>
                    )}

                    {!isUnlocked && (
                      <p className="
                        mt-3 flex items-center gap-1.5
                        text-[11px] text-muted
                      ">
                        <Lock size={11} />
                        Aún por conseguir
                      </p>
                    )}

                  </div>
                </div>

              </article>
            )
          })}

        </div>

        {achievements.length > 0 &&
          unlockedAchievements.length === achievements.length && (
            <div className="
              mt-5 flex items-center gap-3
              rounded-lg border border-gold/30
              bg-leather/20 p-4
            ">
              <Medal size={24} className="shrink-0 text-gold" />

              <p className="text-sm text-cream">
                ¡Has conseguido todos los logros disponibles!
                Tu recorrido como lector merece celebrarse.
              </p>
            </div>
          )}

      </section>

      {/* Estado de la biblioteca */}
      <section className="
        rounded-xl border border-border
        bg-oak p-6 md:p-8
      ">

        <div className="mb-7">
          <h2 className="font-serif text-xl text-cream">
            Tu camino como lector
          </h2>

          <p className="mt-2 text-sm text-muted">
            Cada estado representa una parte de tu recorrido.
          </p>
        </div>

        <div className="space-y-7">

          {statusItems.map((item) => {
            const Icon = item.icon

            return (
              <div key={item.label}>

                <div className="
                  mb-3 flex items-center
                  justify-between gap-3
                ">
                  <div className="flex items-center gap-3">
                    <Icon size={18} className="text-gold" />

                    <span className="text-sm text-cream">
                      {item.label}
                    </span>
                  </div>

                  <span className="text-sm text-muted">
                    {item.count}
                  </span>
                </div>

                <div className="
                  h-2.5 overflow-hidden
                  rounded-full bg-ink
                ">
                  <div
                    className={`
                      h-full rounded-full
                      transition-all duration-700
                      ${item.color}
                    `}
                    style={{
                      width: `${item.percentage}%`,
                    }}
                  />
                </div>

              </div>
            )
          })}

        </div>

        <div className="
          mt-8 border-t border-border pt-6
        ">
          <div className="
            mb-3 flex items-center
            justify-between gap-3
          ">
            <div>
              <h3 className="text-sm font-medium text-cream">
                Colección completada
              </h3>

              <p className="mt-1 text-xs text-muted">
                Libros terminados respecto al total.
              </p>
            </div>

            <span className="font-serif text-3xl text-gold">
              {statistics.completionRate}%
            </span>
          </div>

          <div className="
            h-2.5 overflow-hidden
            rounded-full bg-ink
          ">
            <div
              className="
                h-full rounded-full
                bg-gold transition-all duration-700
              "
              style={{
                width: `${statistics.completionRate}%`,
              }}
            />
          </div>
        </div>

      </section>

      {/* Lecturas actuales */}
      <section className="
        rounded-xl border border-border
        bg-oak p-6 md:p-8
      ">

        <div className="mb-6 flex items-center gap-3">
          <div className="
            flex h-11 w-11 items-center
            justify-center rounded-lg
            bg-leather/30
          ">
            <BookOpen size={22} className="text-gold" />
          </div>

          <div>
            <h2 className="font-serif text-xl text-cream">
              Tus lecturas actuales
            </h2>

            <p className="mt-1 text-sm text-muted">
              Sigue avanzando a tu propio ritmo.
            </p>
          </div>
        </div>

        {readingBooks.length > 0 ? (

          <div className="space-y-5">

            {readingBooks.map((book) => {
              const progress = getReadingProgress(book)
              const isPdf = book.source === 'pdf'

              return (
                <article
                  key={book.id}
                  className="
                    rounded-lg border border-border
                    bg-ink/40 p-4
                  "
                >

                  <div className="
                    flex flex-col gap-4
                    sm:flex-row sm:items-center
                    sm:justify-between
                  ">

                    <div className="min-w-0">

                      <h3 className="
                        line-clamp-2 font-serif
                        text-lg text-cream
                      ">
                        {book.title}
                      </h3>

                      <p className="mt-1 text-sm text-muted">
                        {book.author}
                      </p>

                      <span className="
                        mt-2 inline-flex rounded-full
                        border border-gold/30
                        bg-leather/20 px-2.5 py-1
                        text-[10px] font-medium text-gold
                      ">
                        {isPdf ? 'Documento PDF' : 'Internet Archive / Open Library'}
                      </span>

                    </div>

                    <Link
                      to="/reader"
                      state={{ bookId: book.id }}
                      className="
                        inline-flex shrink-0
                        items-center justify-center
                        gap-2 rounded-lg border
                        border-gold px-4 py-2.5
                        text-xs font-medium text-gold
                        transition-colors
                        hover:bg-leather/30
                      "
                    >
                      <BookOpen size={15} />
                      Continuar leyendo
                    </Link>

                  </div>

                  {/* Información del progreso */}
                  <div className="mt-5">

                    <div className="
                      mb-2 flex flex-wrap
                      items-center justify-between gap-2
                      text-xs text-muted
                    ">
                      <span>Tu avance</span>

                      {progress !== null ? (
                        <span className="text-gold">
                          {progress}%
                        </span>
                      ) : (
                        <span className="text-gold">
                          Página {book.currentPage || 1}
                        </span>
                      )}
                    </div>

                    {/* Barra solo cuando conocemos el total */}
                    {progress !== null && (
                      <>
                        <div className="
                          h-1.5 overflow-hidden
                          rounded-full bg-oak
                        ">
                          <div
                            className="
                              h-full rounded-full
                              bg-gold transition-all
                            "
                            style={{
                              width: `${progress}%`,
                            }}
                          />
                        </div>

                        <p className="mt-2 text-xs text-muted">
                          Página {book.currentPage} de {book.totalPages}
                        </p>
                      </>
                    )}

                    {/* Información para libros sin total de páginas */}
                    {progress === null && (
                      <p className="text-xs text-muted">
                        Última página registrada: {book.currentPage || 1}.
                        El total de páginas todavía no está disponible.
                      </p>
                    )}

                  </div>

                </article>
              )
            })}

          </div>

        ) : (

          <div className="py-8 text-center">

            <BookOpen
              size={34}
              className="mx-auto mb-4 text-gold/70"
            />

            <h3 className="font-serif text-lg text-cream">
              Una nueva lectura te espera
            </h3>

            <p className="mx-auto mt-2 max-w-md text-sm text-muted">
              Todavía no tienes libros en progreso.
              Elige una historia y comienza cuando quieras.
            </p>

          </div>

        )}

      </section>

      {/* Cierre motivacional */}
      <section className="
        rounded-xl border border-gold/20
        bg-oak/70 px-6 py-7 text-center
      ">

        <div className="
          mx-auto mb-4 flex h-12 w-12
          items-center justify-center
          rounded-full bg-leather/30
        ">
          <Sparkles size={23} className="text-gold" />
        </div>

        <h2 className="font-serif text-xl text-cream">
          No se trata de leer más rápido,
          sino de disfrutar cada historia.
        </h2>

        <p className="
          mx-auto mt-3 max-w-lg
          text-sm leading-relaxed text-muted
        ">
          Regálate un momento para leer, aprender y descubrir.
          Tu próxima página puede convertirse en algo extraordinario.
        </p>

      </section>

    </div>
  )
}

export default Statistics