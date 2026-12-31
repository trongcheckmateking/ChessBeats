import { useLanguage } from './i18n/locale.js'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Box, CircularProgress, CssBaseline, ThemeProvider, createTheme } from '@mui/material'
import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './components/AppLayout.jsx'
import { readTheme, writeTheme } from './utils/storage.js'

// Lazy route chunks keep heavy practice and replay screens out of the entry bundle.
const LoginCard = lazy(() => import('./components/LoginCard.jsx'))
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage.jsx'))
const AccountPage = lazy(() => import('./pages/AccountPage.jsx'))
const HomePage = lazy(() => import('./pages/HomePage.jsx'))
const PlayPage = lazy(() => import('./pages/PlayPage.jsx'))
const MusicPage = lazy(() => import('./pages/MusicPage.jsx'))
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'))
const HistoryPage = lazy(() => import('./pages/HistoryPage.jsx'))
const LobbyPage = lazy(() => import('./pages/LobbyPage.jsx'))
const RoomPage = lazy(() => import('./pages/RoomPage.jsx'))
const LearnPage = lazy(() => import('./pages/LearnPage.jsx'))
const AnalysisPage = lazy(() => import('./pages/AnalysisPage.jsx'))
const LabPage = lazy(() => import('./pages/LabPage.jsx'))

export default function App() {
  const language = useLanguage()
  useEffect(() => { document.documentElement.lang = language }, [language])
  const [darkMode, setDarkMode] = useState(() => readTheme('dark') !== 'light')

  const theme = useMemo(
    () => createTheme({
      palette: {
        mode: darkMode ? 'dark' : 'light',
        primary: { main: '#81b64c', light: '#9fd169', dark: '#5e8c31', contrastText: '#11160d' },
        secondary: { main: '#b58863' },
        success: { main: '#68b848' },
        warning: { main: '#f59e0b' },
        error: { main: '#ef4444' },
        background: darkMode
          ? { default: '#161714', paper: '#20211d' }
          : { default: '#f3f4f0', paper: '#ffffff' },
      },
      shape: { borderRadius: 14 },
      typography: {
        fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        h3: { fontWeight: 850, letterSpacing: '-0.03em' },
        h4: { fontWeight: 850, letterSpacing: '-0.02em' },
        h5: { fontWeight: 800, letterSpacing: '-0.015em' },
        h6: { fontWeight: 800, letterSpacing: '-0.01em' },
        button: { textTransform: 'none', fontWeight: 750 },
      },
      components: {
        MuiCard: {
          styleOverrides: {
            root: {
              backgroundImage: 'none',
              border: darkMode ? '1px solid rgba(255, 255, 255, 0.08)' : '1px solid rgba(0, 0, 0, 0.08)',
              boxShadow: darkMode
                ? '0 14px 36px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.04)'
                : '0 10px 28px rgba(0, 0, 0, 0.06)',
            },
          },
        },
        MuiButton: {
          defaultProps: {
            disableElevation: true,
          },
          styleOverrides: {
            root: {
              borderRadius: 10,
              transition: 'transform 0.16s ease, box-shadow 0.16s ease, background-color 0.16s ease, border-color 0.16s ease',
            },
            containedPrimary: {
              background: 'linear-gradient(180deg, #8ec455 0%, #6da33b 100%)',
              color: '#0f160a',
              fontWeight: 800,
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.28), 0 4px 14px rgba(129, 182, 76, 0.24)',
              '&:hover': {
                background: 'linear-gradient(180deg, #98ce5e 0%, #76ad43 100%)',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35), 0 6px 18px rgba(129, 182, 76, 0.34)',
              },
            },
          },
        },
        MuiChip: {
          styleOverrides: {
            root: {
              fontWeight: 700,
            },
          },
        },
      },
    }),
    [darkMode],
  )

  useEffect(() => {
    const color = darkMode ? '#141512' : '#f3f4f0'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color)
  }, [darkMode])

  function toggleTheme() {
    setDarkMode((current) => {
      const next = !current
      writeTheme(next ? 'dark' : 'light')
      return next
    })
  }

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Suspense fallback={<Box sx={{ minHeight: '50vh', display: 'grid', placeItems: 'center' }}><CircularProgress size={28} /></Box>}>
        <Routes>
          <Route element={<AppLayout darkMode={darkMode} onToggleTheme={toggleTheme} />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/forgot-password" element={<LoginCard initialMode="forgot" />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/account" element={<AccountPage />} />
            <Route path="/online" element={<LobbyPage />} />
            <Route path="/room/:roomId" element={<RoomPage />} />
            <Route path="/play" element={<PlayPage />} />
            <Route path="/learn" element={<LearnPage />} />
            <Route path="/learn/review" element={<LearnPage mode="review" />} />
            <Route path="/learn/lesson/:id" element={<LearnPage mode="lesson" />} />
            <Route path="/learn/puzzles/:id?" element={<LearnPage mode="puzzle" />} />
            <Route path="/analysis" element={<AnalysisPage />} />
            <Route path="/lab" element={<LabPage />} />
            <Route path="/music" element={<MusicPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/history" element={<HistoryPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </ThemeProvider>
  )
}
