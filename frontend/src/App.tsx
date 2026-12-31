import { lazy, Suspense, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ThemeProvider, createTheme } from '@mui/material'
import Header from './components/Shared/Header'
import Footer from './components/Shared/Footer'

const Login = lazy(() => import('./pages/Login/Login'))
const FridgeLayout = lazy(() => import('./pages/Fridges/FridgeLayout'))
const Dashboard = lazy(() => import('./pages/Fridges/Dashboard/Dashboard'))
const Inventory = lazy(() => import('./pages/Fridges/Inventory/Inventory'))
const Landing = lazy(() => import('./pages/Landing/Landing'))
const Signup = lazy(() => import('./pages/Signup/Signup'))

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
              <Route path="/" element={<Navigate to="/landing" replace />} />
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
              <Route
                path="/fridges"
                element={<Navigate to="/dashboard" replace />}
              />
              <Route element={<FridgeLayout />}>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/fridges/:fridgeId" element={<Inventory />} />
              </Route>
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
