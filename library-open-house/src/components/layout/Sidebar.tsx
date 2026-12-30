import {
  House,
  LibraryBig,
  BookOpen,
  ChartNoAxesColumnIncreasing,
  Compass,
} from 'lucide-react'

import { NavLink } from 'react-router-dom'

const navigationItems = [
  {
    name: 'Inicio',
    path: '/',
    icon: House,
    end: true,
  },
  {
    name: 'Mi biblioteca',
    path: '/library',
    icon: LibraryBig,
  },
  {
    name: 'Descubrir libros',
    path: '/discover',
    icon: Compass,
  },
  {
    name: 'Lector',
    path: '/reader',
    icon: BookOpen,
  },
  {
    name: 'Estadísticas',
    path: '/statistics',
    icon: ChartNoAxesColumnIncreasing,
  },
]

function Sidebar() {
  return (
    <aside className="w-64 min-h-screen bg-oak border-r border-border p-5 flex flex-col">

      {/* Identidad de la biblioteca */}
      <div className="mb-10">
        <h1 className="text-gold text-2xl font-serif font-bold">
          Library
        </h1>

        <p className="text-parchment text-sm tracking-widest">
          OPEN HOUSE
        </p>

        <p className="text-muted text-xs mt-2">
          Un hogar para tus historias.
        </p>
      </div>

      {/* Navegación */}
      <nav className="flex flex-col gap-2">

        <p className="text-muted text-xs uppercase tracking-widest mb-3">
          Menú principal
        </p>

        {navigationItems.map((item) => {
          const Icon = item.icon

          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                  isActive
                    ? 'bg-leather text-cream border border-gold/30'
                    : 'text-muted hover:bg-ink hover:text-gold'
                }`
              }
            >
              <Icon size={19} />

              <span className="text-sm font-medium">
                {item.name}
              </span>

            </NavLink>
          )
        })}

      </nav>

      {/* Información inferior */}
      <div className="mt-auto pt-6 border-t border-border">
        <p className="text-gold text-sm font-serif">
          Library: Open House
        </p>

        <p className="text-muted text-xs mt-1">
          Tu espacio de lectura.
        </p>
      </div>

    </aside>
  )
}

export default Sidebar