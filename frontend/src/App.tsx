import { lazy, Suspense, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ThemeProvider, createTheme } from '@mui/material'
import Header from './components/Shared/Header'
import Footer from './components/Shared/Footer'

const Login = lazy(() => import('./components/Login/Login'))
const Fridges = lazy(() => import('./components/Fridges/Fridges'))
const Landing = lazy(() => import('./components/Landing/Landing'))
const Signup = lazy(() => import('./components/Signup/Signup'))

const theme = createTheme({
  typography: {
    fontFamily: 'inherit',
    button: { textTransform: 'none', fontWeight: 800, fontSize: 17 },
  },
  palette: { primary: { main: '#c83e25' }, secondary: { main: '#00695c' } },
  components: {
    MuiTextField: { defaultProps: { color: 'secondary' } },
  },
  shape: { borderRadius: 16 },
})

export default function App() {
  const [createdEmail, setCreatedEmail] = useState('')
  return (
    <ThemeProvider theme={theme}>
      <BrowserRouter>
        <Header />
        <main>
          <Suspense fallback={<p role="status">Loading…</p>}>
            <Routes>
              <Route path="/landing" element={<Landing />} />
              <Route
                path="/"
                element={
                  import.meta.env.VITE_STATIC_HOSTING === 'true' ? (
                    <Navigate to="/landing" replace />
                  ) : (
                    <Fridges startup />
                  )
                }
              />
              <Route
                path="/signup"
                element={<Signup onCreated={setCreatedEmail} />}
              />
              <Route
                path="/login"
                element={
                  <Login
                    createdEmail={createdEmail}
                    clearEmail={() => setCreatedEmail('')}
                  />
                }
              />
              <Route path="/fridges" element={<Fridges />} />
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
