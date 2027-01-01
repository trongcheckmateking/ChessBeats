import { useEffect, useState } from 'react'
import { Box, Button, Divider, Menu, MenuItem, Typography } from '@mui/material'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import ActionIcon, { Emblem } from './ActionIcon.jsx'
import UiIcon from './UiIcon.jsx'
import LanguageSwitch from './LanguageSwitch.jsx'
import { BoardLooks, useBoardLook } from './BoardLooks.jsx'
import { t, useLanguage } from '../i18n/locale.js'
import ConnectionChip from './ConnectionChip.jsx'
import { useSession } from '../context/SessionContext.jsx'

const items = [
  ['home', 'Home', '/'],
  ['world', 'Online', '/online'],
  ['play', 'Play', '/play'],
  ['learn', 'Học cờ', '/learn'],
  ['review', 'Phân tích', '/analysis'],
  ['history', 'History', '/history'],
  ['stats', 'Dashboard', '/dashboard'],
  ['music', 'Music', '/music'],
  ['lab', 'Lab', '/lab'],
]
const mobile = [items[0], ['play', 'Play', null], items[3], items[4], ['more', 'Thêm', null]]
function Shell({ darkMode, onToggleTheme }) {
  const { user, logout } = useSession()
  const en = useLanguage() === 'en'
  const { show } = useBoardLook()
  const { pathname } = useLocation()
  const [menu, setMenu] = useState(null)
  const playing = pathname === '/play' || pathname === '/online' || pathname.startsWith('/room/')
  const other = items.slice(5).some((row) => row[2] === pathname) || pathname === '/account'
  const playMenu = menu?.key === 'play'
  const close = () => setMenu(null)
  const themeName = t(darkMode ? 'Light mode' : 'Dark mode')
  const accountName = t(user ? 'Tài khoản' : 'Đăng nhập')
  const lookName = en ? 'Board & pieces' : 'Bàn cờ và quân cờ'
  const account = user ? '/account' : '/online'
  useEffect(() => {
    close()
    window.scrollTo(0, 0)
  }, [pathname])
  return (
    <Box className={'cb-shell ' + (darkMode ? 'shell-dark' : 'shell-light')} sx={{ minHeight: '100vh' }}>
      <Box component="aside" className="desktop-sidebar">
        <Typography component={Link} to="/" className="sidebar-brand" sx={{ textDecoration: 'none' }}>
          <Emblem />
          <span>
            Chess<span>Beats</span>
          </span>
        </Typography>
        <nav className="sidebar-nav" aria-label={en ? 'Main menu' : 'Điều hướng chính'}>
          {items.map(([icon, title, to]) => (
            <Button
              key={to}
              color="inherit"
              component={NavLink}
              to={to}
              className="sidebar-nav-button"
              startIcon={<ActionIcon name={icon} size={21} />}
            >
              {t(title)}
            </Button>
          ))}
        </nav>
        <div className="sidebar-utility-block">
          {user && (
            <Box sx={{ px: 1, mb: 0.5 }}>
              <Typography noWrap variant="body2">
                {user.name}
              </Typography>
              <ConnectionChip />
            </Box>
          )}
          <Button
            component={Link}
            to={account}
            className="sidebar-utility-button"
            startIcon={<UiIcon name={user ? '⚙' : '↪'} size={19} />}
          >
            {accountName}
          </Button>
          {user && (
            <Button
              onClick={logout}
              className="sidebar-utility-button sidebar-logout-button"
              startIcon={<UiIcon name="⇥" size={19} />}
            >
              {t('Đăng xuất')}
            </Button>
          )}
          <Button
            className="sidebar-utility-button"
            onClick={show}
            startIcon={<ActionIcon name="palette" size={19} />}
          >
            {lookName}
          </Button>
          <Button
            onClick={onToggleTheme}
            className="sidebar-utility-button"
            startIcon={<UiIcon name={darkMode ? '☀' : '☾'} size={19} />}
          >
            {themeName}
          </Button>
          <div className="sidebar-language-row">
            <span>{t('Ngôn ngữ')}</span>
            <LanguageSwitch />
          </div>
        </div>
      </Box>
      <Box component="main" className="app-main-with-sidebar">
        <Outlet />
      </Box>
      <Box component="nav" className="mobile-bottom-nav" aria-label={en ? 'Mobile menu' : 'Thanh điều hướng'}>
        {mobile.map(([icon, title, to]) => {
          const active = icon === 'play' ? playing : icon === 'more' && other
          const props = to
            ? { component: NavLink, to }
            : {
                'aria-haspopup': 'menu',
                'aria-expanded': menu?.key === icon,
                onClick: (e) => setMenu({ anchor: e.currentTarget, key: icon }),
              }
          return (
            <Button
              key={icon}
              {...props}
              color="inherit"
              className={'mobile-nav-button' + (active ? ' active' : '')}
            >
              <ActionIcon name={icon} size={22} />
              <span>{icon === 'play' ? (en ? 'Play' : 'Chơi cờ') : t(title)}</span>
            </Button>
          )
        })}
        <Menu
          anchorEl={menu?.anchor || null}
          open={!!menu}
          onClose={close}
          anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
          transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          slotProps={{
            paper: {
              sx: { minWidth: 218, mb: 1, '& .MuiMenuItem-root': { gap: 1.6, fontSize: 15, minHeight: 45 } },
            },
          }}
        >
          {(playMenu ? items.slice(1, 3) : items.slice(5)).map(([icon, title, to]) => (
            <MenuItem key={to} component={Link} to={to} onClick={close}>
              <ActionIcon name={icon} size={20} />
              {to === '/play' ? (en ? 'Computer or friend' : 'Máy hoặc hai người') : t(title)}
            </MenuItem>
          ))}
          {playMenu && (
            <MenuItem component={Link} to="/learn/puzzles" onClick={close}>
              <ActionIcon name="puzzle" />
              {en ? 'Puzzles' : 'Giải thế'}
            </MenuItem>
          )}
          {!playMenu && <Divider />}
          {!playMenu && (
            <MenuItem component={Link} to={account} onClick={close}>
              <UiIcon name={user ? '⚙' : '↪'} size={18} />
              {accountName}
            </MenuItem>
          )}
          {!playMenu && (
            <MenuItem
              onClick={() => {
                close()
                show()
              }}
            >
              <ActionIcon name="palette" />
              {lookName}
            </MenuItem>
          )}
          {!playMenu && (
            <MenuItem
              onClick={() => {
                onToggleTheme()
                close()
              }}
            >
              <UiIcon name={darkMode ? '☀' : '☾'} size={18} />
              {themeName}
            </MenuItem>
          )}
          {!playMenu && (
            <Box sx={{ px: 2, py: 1 }}>
              <LanguageSwitch />
            </Box>
          )}
          {user && !playMenu && (
            <MenuItem
              onClick={() => {
                close()
                logout()
              }}
            >
              <UiIcon name="⇥" size={18} />
              {t('Đăng xuất')}
            </MenuItem>
          )}
        </Menu>
      </Box>
    </Box>
  )
}
export default function AppLayout(props) {
  return (
    <BoardLooks>
      <Shell {...props} />
    </BoardLooks>
  )
}
