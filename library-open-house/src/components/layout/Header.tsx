import { Search, Bell } from 'lucide-react'
import { useLocation } from 'react-router-dom'

const pageTitles: Record<string, string> = {
  '/': 'Inicio',
  '/library': 'Mi biblioteca',
  '/discover': 'Descubrir libros',
  '/reader': 'Lector digital',
  '/statistics': 'Estadísticas',
}

function Header() {
  const location = useLocation()

  const currentTitle = pageTitles[location.pathname] || 'Library'

  return (
    <header className="h-20 border-b border-border px-8 flex items-center justify-between bg-ink">

      <div>
        <p className="text-muted text-xs">
          Library: Open House
        </p>

        <h2 className="text-cream text-xl font-serif">
          {currentTitle}
        </h2>
      </div>

      <div className="flex items-center gap-5">

        <button
          type="button"
          aria-label="Buscar libros"
          className="text-muted hover:text-gold transition-colors"
        >
          <Search size={21} />
        </button>

        <button
          type="button"
          aria-label="Notificaciones"
          className="text-muted hover:text-gold transition-colors"
        >
          <Bell size={21} />
        </button>

        <div className="w-10 h-10 rounded-full bg-leather border border-gold/40 flex items-center justify-center">
          <BookOpenIcon />
        </div>

      </div>

    </header>
  )
}

function BookOpenIcon() {
  return <span className="text-gold font-serif text-lg">O</span>
}

export default Header