import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ThemeProvider, createTheme } from '@mui/material'
import Header from './components/Shared/Header'
import Footer from './components/Shared/Footer'

const Landing = lazy(() => import('./components/Landing/Landing'))
const Signup = lazy(() => import('./components/Signup/Signup'))

const theme = createTheme({
  typography: {
    fontFamily: 'inherit',
    button: { textTransform: 'none', fontWeight: 800, fontSize: 17 },
  },
  palette: { primary: { main: '#c83e25' } },
  shape: { borderRadius: 16 },
})

export default function App() {
  return (
    <ThemeProvider theme={theme}>
      <BrowserRouter>
        <Header />
        <main>
          <Suspense fallback={<p role="status">Loading…</p>}>
            <Routes>
              <Route path="/landing" element={<Landing />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="*" element={<Navigate to="/landing" replace />} />
            </Routes>
          </Suspense>
          <img src="/fridge.png" alt="" />
        </main>
        <Footer />
      </BrowserRouter>
    </ThemeProvider>
  )
}
