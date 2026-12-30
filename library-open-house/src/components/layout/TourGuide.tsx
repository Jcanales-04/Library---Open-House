import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

interface Step {
  title: string
  text: string
  selector?: string // qué se resalta
  route?: string // pantalla donde está
}


const WELCOME_STEPS: Step[] = [
  {
    route: '/',
    title: '¡Te damos la bienvenida!',
    text: 'Este recorrido rápido te enseña dónde está cada cosa. Puedes saltarlo cuando quieras.',
  },
  {
    route: '/',
    selector: 'aside a[href="/"]',
    title: 'Inicio',
    text: 'Un resumen de tu actividad, tu colección y el libro que puedes continuar leyendo.',
  },
  {
    route: '/library',
    selector: 'aside a[href="/library"]',
    title: 'Mi biblioteca',
    text: 'Aquí están tus libros. Puedes filtrarlos, actualizar tu avance, editarlos o eliminarlos.',
  },
  {
    route: '/library',
    selector: 'input[placeholder^="Buscar en mi biblioteca"]',
    title: 'Busca entre tus libros',
    text: 'Escribe aquí para encontrar un libro que ya tienes guardado.',
  },
  {
    route: '/discover',
    selector: 'aside a[href="/discover"]',
    title: 'Descubrir libros',
    text: 'Explora libros nuevos, mira sus detalles y agrégalos a tu biblioteca.',
  },
  {
    route: '/discover',
    selector: 'input[placeholder^="Buscar por título"]',
    title: 'Busca por título o autor',
    text: 'Escribe lo que quieras encontrar.',
  },
  {
    route: '/reader',
    selector: 'aside a[href="/reader"]',
    title: 'Lector',
    text: 'Tu rincón para importar archivos PDF y leerlos como un libro. Al abrir el primero te explicaremos sus botones.',
  },
  {
    route: '/statistics',
    selector: 'aside a[href="/statistics"]',
    title: 'Estadísticas',
    text: 'Sigue tu progreso, tus logros y tus lecturas actuales.',
  },
  {
    route: '/',
    title: '¡Listo!',
    text: 'Ya conoces la biblioteca. Para empezar, ve a Lector e importa un PDF.',
  },
]

// Recorrido del lector
const READER_STEPS: Step[] = [
  {
    selector: '[aria-label="Apertura anterior"]',
    title: 'Página anterior',
    text: 'Retrocede una hoja. También funciona la flecha izquierda del teclado.',
  },
  {
    selector: '[aria-label="Apertura siguiente"]',
    title: 'Página siguiente',
    text: 'Avanza una hoja. También puedes usar la flecha derecha o arrastrar el borde de la página.',
  },
  {
    selector: '[aria-label="Guardar marcador"], [aria-label="Quitar marcador"]',
    title: 'Marcar página',
    text: 'Pone una cinta en la página. Debajo del libro puedes escribirle una nota, cambiar su color o borrarla.',
  },
  {
    selector: '[aria-label="Reducir tamaño"]',
    title: 'Tamaño del libro',
    text: 'Con estas lupas reduces el libro y lo vuelves a ampliar.',
  },
  {
    selector: '[aria-label="Expandir lector"]',
    title: 'Pantalla completa',
    text: 'Lee sin distracciones. Para salir, usa el mismo botón o la tecla Esc.',
  },
]

const WELCOME_KEY = 'open-house-tour-welcome'
const READER_KEY = 'open-house-tour-reader'

function wasSeen(key: string) {
  try {
    return localStorage.getItem(key) === 'visto'
  } catch {
    return true 
  }
}

function markSeen(key: string) {
  try {
    localStorage.setItem(key, 'visto')
  } catch {
   
  }
}

function TourGuide() {
  const navigate = useNavigate()

  const [tour, setTour] = useState<'welcome' | 'reader' | null>(() =>
    wasSeen(WELCOME_KEY) ? null : 'welcome',
  )
  const [index, setIndex] = useState(0)
  const [target, setTarget] = useState<DOMRect | null>(null)
  const [cardHeight, setCardHeight] = useState(200)
  const cardRef = useRef<HTMLDivElement | null>(null)

  const steps = tour === 'reader' ? READER_STEPS : WELCOME_STEPS
  const step = tour ? steps[index] : null

  const close = useCallback(() => {
    markSeen(tour === 'reader' ? READER_KEY : WELCOME_KEY)
    setTour(null)
    setIndex(0)
  }, [tour])

  const next = useCallback(() => {
    if (index >= steps.length - 1) close()
    else setIndex(index + 1)
  }, [index, steps.length, close])

  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), [])

  // Espera a que se abra un libro por primera vez.
  useEffect(() => {
    if (tour || wasSeen(READER_KEY)) return

    const timer = window.setInterval(() => {
      if (document.querySelector('.pdf-flipbook')) {
        setIndex(0)
        setTour('reader')
      }
    }, 800)

    return () => window.clearInterval(timer)
  }, [tour])

  useEffect(() => {
    if (step?.route) navigate(step.route)
  }, [step, navigate])

  // Sigue al elemento resaltado, aunque tarde en aparecer o se mueva.
  useEffect(() => {
    if (!step) return

    let scrolled = false

    const measure = () => {
      const element = step.selector
        ? document.querySelector(step.selector)
        : null

      if (element && !scrolled) {
        element.scrollIntoView({ block: 'nearest' })
        scrolled = true
      }

      setTarget(element ? element.getBoundingClientRect() : null)
    }

    setTarget(null)
    measure()
    const timer = window.setInterval(measure, 200)

    return () => window.clearInterval(timer)
  }, [step])

  useLayoutEffect(() => {
    if (cardRef.current) setCardHeight(cardRef.current.offsetHeight)
  }, [step])

  // Mientras dura el recorrido, las flechas no pasan páginas del libro.
  useEffect(() => {
    if (!tour) return

    const handleKey = (event: KeyboardEvent) => {
      if (!['ArrowLeft', 'ArrowRight', 'Escape'].includes(event.key)) return

      event.preventDefault()
      event.stopImmediatePropagation()

      if (event.key === 'ArrowRight') next()
      else if (event.key === 'ArrowLeft') back()
      else close()
    }

    window.addEventListener('keydown', handleKey, true)

    return () => window.removeEventListener('keydown', handleKey, true)
  }, [tour, next, back, close])

  if (!step) return null

  // Coloca la tarjeta a la derecha del menú, o debajo / encima del elemento.
  const width = Math.min(340, window.innerWidth - 24)
  const clamp = (value: number, max: number) =>
    Math.max(12, Math.min(value, max - 12))

  let left = (window.innerWidth - width) / 2
  let top = (window.innerHeight - cardHeight) / 2

  if (target) {
    if (target.right + width + 24 < window.innerWidth && target.width < 260) {
      left = target.right + 16
      top = target.top
    } else {
      left = target.left
      top =
        target.bottom + cardHeight + 24 < window.innerHeight
          ? target.bottom + 16
          : target.top - cardHeight - 16
    }
  }

  return (
    <div className="fixed inset-0 z-[100]">
      {target ? (
        <div
          className="pointer-events-none fixed rounded-lg border-2 border-gold"
          style={{
            top: target.top - 6,
            left: target.left - 6,
            width: target.width + 12,
            height: target.height + 12,
            boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.65)',
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-black/65" />
      )}

      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-label={step.title}
        className="fixed rounded-xl border border-gold bg-oak p-5 shadow-2xl"
        style={{
          width,
          left: clamp(left, window.innerWidth - width),
          top: clamp(top, window.innerHeight - cardHeight),
        }}
      >
        <p className="text-xs text-muted">
          Paso {index + 1} de {steps.length}
        </p>
        <h3 className="mt-1 font-serif text-lg text-cream">{step.title}</h3>
        <p className="mt-2 text-sm leading-6 text-parchment">{step.text}</p>

        <div className="mt-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={close}
            className="text-xs text-muted hover:text-gold"
          >
            Saltar recorrido
          </button>

          <div className="flex gap-2">
            {index > 0 && (
              <button
                type="button"
                onClick={back}
                className="rounded-lg border border-border px-3 py-2 text-sm text-cream hover:border-gold"
              >
                Atrás
              </button>
            )}
            <button
              key={`${tour}-${index}`}
              type="button"
              autoFocus
              onClick={next}
              className="rounded-lg border border-gold bg-leather px-4 py-2 text-sm text-cream"
            >
              {index === steps.length - 1 ? 'Entendido' : 'Siguiente'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default TourGuide