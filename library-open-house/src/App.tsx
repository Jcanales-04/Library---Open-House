
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'

import MainLayout from './components/layout/MainLayout'

import Dashboard from './pages/Dashboard'
import Library from './pages/Library'
import Reader from './pages/Reader'
import Statistics from './pages/Statistics'
import Discover from './pages/Discover'
import BookDetail from './pages/BookDetail'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/library" element={<Library />} />
          <Route path="/reader" element={<Reader />} />
          <Route path="/statistics" element={<Statistics />} />
          <Route path="/discover" element={<Discover />} />

          {/* Ficha independiente de cada libro */}
          <Route path="/book/:bookId" element={<BookDetail />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App