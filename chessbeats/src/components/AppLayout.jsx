import { useState } from 'react'
import UiIcon from './UiIcon.jsx'
import LanguageSwitch from './LanguageSwitch.jsx'
import { t as label } from '../i18n/locale.js'
import { t as translate } from "../i18n/locale.js";
import { Box, Button, Divider, Menu, MenuItem, Typography } from '@mui/material';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useNavigate } from 'react-router-dom';
import PawnMark from './PawnMark.jsx';
import ConnectionChip from './ConnectionChip.jsx';
import { useSession } from '../context/SessionContext.jsx';
const navItems = [['⌂', 'Home', '/'], ['⚡', 'Online', '/online'], ['♙', 'Play', '/play'], ['book', 'Học cờ', '/learn'], ['chart', 'Phân tích', '/analysis'], ['♪', 'Music', '/music'], ['⇄', 'Lab', '/lab'], ['▥', 'Dashboard', '/dashboard'], ['↺', 'History', '/history']];
export default function AppLayout({
  darkMode,
  onToggleTheme
}) {
  const { user, logout } = useSession();
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState(null)
  const closeMenu = () => setAnchor(null)
  return <Box sx={{
    minHeight: '100vh'
  }}>
      <Box component="aside" className="desktop-sidebar">
        <Typography component={Link} to="/" variant="h6" className="sidebar-brand" sx={{
        textDecoration: 'none'
      }}>
          <PawnMark size={32} className="brand-pawn" />
          <span>ChessBeats</span>
        </Typography>

        <Divider sx={{
        my: 2,
        borderColor: 'rgba(255,255,255,.09)'
      }} />

        <Box className="sidebar-nav">
          {translate(navItems.map(([icon, label, to]) => <Button key={to} component={NavLink} to={to} color="inherit" className="sidebar-nav-button" startIcon={<span className="sidebar-nav-icon"><UiIcon name={icon} /></span>}>
              {translate(label)}
            </Button>))}
        </Box>

        <Box sx={{
        mt: 'auto'
      }}>
          {translate(user && <Box sx={{
          mb: 1.5,
          px: 1
        }}>
              <Typography variant="body2" sx={{
            opacity: 0.75,
            mb: 0.5
          }} noWrap>{user.name}</Typography>
              <ConnectionChip />
            </Box>)}
          <Divider sx={{
          mb: 2,
          borderColor: 'rgba(255,255,255,.09)'
        }} />
          <Box className="sidebar-utility-block">
            <Box className="sidebar-account-actions">
              <Button fullWidth component={Link} to={user ? '/account' : '/online'} color="inherit" className="sidebar-utility-button" startIcon={<UiIcon name={user ? '⚙' : '↪'} />}>
                {label(user ? 'Tài khoản' : 'Đăng nhập')}
              </Button>
              {user && <Button fullWidth onClick={logout} color="inherit" className="sidebar-utility-button sidebar-logout-button" startIcon={<UiIcon name="⇥" />}>
                {label('Đăng xuất')}
              </Button>}
            </Box>
            <Box className="sidebar-language-row"><span>{label('Ngôn ngữ')}</span><LanguageSwitch /></Box>
            <Button fullWidth onClick={onToggleTheme} color="inherit" className="sidebar-utility-button" startIcon={<UiIcon name={darkMode ? '☀' : '☾'} />}>
              {translate(darkMode ? 'Light mode' : 'Dark mode')}
            </Button>
          </Box>
        </Box>
      </Box>

      <Box component="main" className="app-main-with-sidebar">
        <Outlet />
      </Box>

      <Box className="mobile-bottom-nav">
        {translate(navItems.slice(0, 5).map(([icon, label, to]) => <Button key={to} component={NavLink} to={to} color="inherit" className="mobile-nav-button">
            <span className="mobile-nav-icon"><UiIcon name={icon} /></span>
            <span>{translate(label)}</span>
          </Button>))}
        <Button className="mobile-nav-button" aria-haspopup="menu" aria-expanded={Boolean(anchor)} onClick={event => setAnchor(event.currentTarget)}>
          <span className="mobile-nav-icon"><UiIcon name="more" /></span><span>{label('Thêm')}</span>
        </Button>
        <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={closeMenu} anchorOrigin={{ vertical:'top', horizontal:'right' }} transformOrigin={{ vertical:'bottom', horizontal:'right' }}>
          {navItems.slice(5).map(([icon, title, to]) => <MenuItem key={to} component={Link} to={to} onClick={closeMenu} sx={{ gap: 1.5 }}>
            <UiIcon name={icon} size={19} /> {label(title)}
          </MenuItem>)}
          <Divider />
          <MenuItem onClick={() => { closeMenu(); navigate(user ? '/account' : '/online') }}>{label(user ? 'Tài khoản' : 'Đăng nhập')}</MenuItem>
          <MenuItem onClick={() => { onToggleTheme(); closeMenu() }}>{label(darkMode ? 'Light mode' : 'Dark mode')}</MenuItem>
          <Box sx={{ px:2, py:1 }}><LanguageSwitch /></Box>
        </Menu>
      </Box>
    </Box>;
}
