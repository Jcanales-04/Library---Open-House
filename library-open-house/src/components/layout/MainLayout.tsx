import { Outlet } from 'react-router-dom'
import { Toaster } from 'sonner'

import Sidebar from './Sidebar'
import Header from './Header'
import TourGuide from './TourGuide'

function MainLayout() {
  return (
    <>
      <Toaster
        position="top-right"
        theme="dark"
        richColors
        closeButton
      />

      {/* Recorrido guiado para la primera visita */}
      <TourGuide />

      <div className="min-h-screen bg-ink text-parchment flex">

        {/* Navegación lateral */}
        <Sidebar />

        {/* Contenido principal */}
        <div className="flex-1 min-w-0 flex flex-col">

          <Header />

          <main className="flex-1 p-6">
            <Outlet />
          </main>

        </div>
      </div>
    </>
  )
}

export default MainLayout