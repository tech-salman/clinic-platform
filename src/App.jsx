import { useState, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Link, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { Analytics } from '@vercel/analytics/react'
import { useAuth } from './lib/AuthContext'
import { useLang } from './lib/i18n'
import { useTheme } from './lib/theme'
import { cartCount } from './lib/cart'
import { useSiteSettings } from './lib/siteSettings'
import Home from './pages/Home'
import Book from './pages/Book'
import Shop from './pages/Shop'
import Login from './pages/Login'
import Account from './pages/Account'
import Admin from './pages/Admin'
import Blog from './pages/Blog'
import BlogPost from './pages/BlogPost'
import ProductDetail from './pages/ProductDetail'
import Cart from './pages/Cart'
import Checkout from './pages/Checkout'
import OrderTracking from './pages/OrderTracking'
import About from './pages/About'
import Services from './pages/Services'
import DoctorProfile from './pages/DoctorProfile'
import Directory from './pages/Directory'
import DirectoryDoctor from './pages/DirectoryDoctor'
import AppointmentRequest from './pages/AppointmentRequest'
import Faq from './pages/Faq'

// Staff roles see the Dashboard link (their role dashboards live at /admin).
// Patients never see it.
const STAFF_ROLES = ['admin', 'doctor', 'receptionist', 'store_manager']
const ROLE_BADGE_LABELS = { admin: 'Admin', doctor: 'Doctor', receptionist: 'Receptionist', store_manager: 'Store Manager' }

function Navbar() {
  const { user, role, signOut } = useAuth()
  const { lang, toggleLang, t } = useLang()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  // Cart badge count (Step 38c, N-3): read from the same localStorage cart
  // Cart.jsx uses (lib/cart, key 'clinic-cart'). Re-read on every route
  // change so the badge updates when the user navigates after adding from
  // Shop / ProductDetail. No context or storage listener — the toast on the
  // Shop page gives the immediate feedback; the badge is the persistent one.
  const [cartN, setCartN] = useState(() => cartCount())
  useEffect(() => { setCartN(cartCount()) }, [location.pathname])
  // Logout always leaves the protected page: without this, a user who
  // logs out while on /admin stays on a page they may no longer open.
  async function handleLogout() {
    await signOut()
    setMenuOpen(false)
    navigate('/')
  }
  function closeMenu() {
    setMenuOpen(false)
  }
  // Escape closes the hamburger menu. Listener exists only while it is open.
  useEffect(() => {
    if (!menuOpen) return
    function onKey(e) {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])
  const linkCls = ({ isActive }) =>
    `whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-teal-50 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'}`
  // Mobile menu links: same 8 destinations as the desktop <nav>, shown
  // only below lg (the desktop nav is hidden lg:flex). Full-width rows
  // matching the other menu rows (Language / Theme / Logout).
  const mobileLinkCls = ({ isActive }) =>
    `block w-full px-4 py-2.5 text-sm font-medium transition ${isActive ? 'bg-teal-50 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'}`

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-x-4 px-4 py-3 sm:px-6">
        <Link to="/" className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-xl font-bold text-white">+</span>
          <span className="whitespace-nowrap leading-tight">
            <span className="block text-base font-bold text-slate-900">Sehat Clinic</span>
            <span className="block text-xs text-slate-500">{t('nav.tagline')}</span>
          </span>
        </Link>
        <nav className="hidden items-center gap-1 lg:flex">
          <NavLink to="/" end className={linkCls}>{t('nav.home')}</NavLink>
          <NavLink to="/about" className={linkCls}>{t('nav.about')}</NavLink>
          <NavLink to="/services" className={linkCls}>{t('nav.services')}</NavLink>
          <NavLink to="/directory" className={linkCls}>Doctors</NavLink>
          <NavLink to="/shop" className={linkCls}>{t('nav.shop')}</NavLink>
          <NavLink to="/blog" className={linkCls}>Blog</NavLink>
          <NavLink to="/cart" className={linkCls}>{t('shop.cart')}{cartN > 0 && <span className="ml-1.5 rounded-full bg-teal-600 px-2 py-0.5 text-xs font-bold text-white">{cartN}</span>}</NavLink>
          <NavLink to="/account" className={linkCls}>{t('nav.account')}</NavLink>
          {STAFF_ROLES.includes(role) && <NavLink to="/admin" className={linkCls}>{role === 'admin' ? t('nav.admin') : 'Dashboard'}</NavLink>}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {user ? (
            <>
              <span className="hidden max-w-44 truncate text-sm text-slate-600 xl:block">{user.email}</span>
              {STAFF_ROLES.includes(role) && (
                <Link to="/admin" title="Open your dashboard" className="hidden rounded-full bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-700 ring-1 ring-teal-200 hover:bg-teal-100 sm:block">
                  {ROLE_BADGE_LABELS[role] || role}
                </Link>
              )}
            </>
          ) : (
            <Link to="/login" className="btn-outline !px-4 !py-2">{t('nav.login')}</Link>
          )}
          <Link to="/book" className="btn-primary shrink-0 whitespace-nowrap !px-4 !py-2">{t('nav.bookNow')}</Link>
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              className="relative z-50 rounded-lg border border-slate-200 bg-white p-2.5 text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {menuOpen ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              )}
            </button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={closeMenu} aria-hidden="true" />
                <div className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                  <div className="border-b border-slate-100 py-1 lg:hidden dark:border-slate-800">
                    <NavLink to="/" end onClick={closeMenu} className={mobileLinkCls}>{t('nav.home')}</NavLink>
                    <NavLink to="/about" onClick={closeMenu} className={mobileLinkCls}>{t('nav.about')}</NavLink>
                    <NavLink to="/services" onClick={closeMenu} className={mobileLinkCls}>{t('nav.services')}</NavLink>
                    <NavLink to="/directory" onClick={closeMenu} className={mobileLinkCls}>Doctors</NavLink>
                    <NavLink to="/shop" onClick={closeMenu} className={mobileLinkCls}>{t('nav.shop')}</NavLink>
                    <NavLink to="/blog" onClick={closeMenu} className={mobileLinkCls}>Blog</NavLink>
                    <NavLink to="/cart" onClick={closeMenu} className={mobileLinkCls}>{t('shop.cart')}{cartN > 0 && <span className="ml-1.5 rounded-full bg-teal-600 px-2 py-0.5 text-xs font-bold text-white">{cartN}</span>}</NavLink>
                    <NavLink to="/account" onClick={closeMenu} className={mobileLinkCls}>{t('nav.account')}</NavLink>
                    {STAFF_ROLES.includes(role) && <NavLink to="/admin" onClick={closeMenu} className={mobileLinkCls}>{role === 'admin' ? t('nav.admin') : 'Dashboard'}</NavLink>}
                  </div>
                  <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                    {user ? (
                      <>
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{user.email}</p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {STAFF_ROLES.includes(role) ? (ROLE_BADGE_LABELS[role] || role) : 'Patient'}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Guest</p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Not signed in</p>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => { toggleLang(); closeMenu() }}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-sm text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span>Language</span>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{lang === 'ru' ? 'Roman Urdu' : 'English'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { toggleTheme(); closeMenu() }}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-sm text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span>Theme</span>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{theme === 'dark' ? 'Dark' : 'Light'}</span>
                  </button>
                  {user ? (
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center justify-between border-t border-slate-100 px-4 py-2.5 text-sm font-medium text-red-600 transition hover:bg-red-50 dark:border-slate-800 dark:hover:bg-red-950/40"
                    >
                      <span>{t('nav.logout')}</span>
                    </button>
                  ) : (
                    <Link
                      to="/login"
                      onClick={closeMenu}
                      className="flex w-full items-center justify-between border-t border-slate-100 px-4 py-2.5 text-sm font-medium text-teal-700 transition hover:bg-teal-50 dark:border-slate-800 dark:hover:bg-teal-950/40"
                    >
                      <span>{t('nav.login')}</span>
                    </Link>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}

function Footer() {
  const { t } = useLang()
  const s = useSiteSettings()
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 min-[480px]:grid-cols-3 sm:px-6">
        <div>
          <p className="text-base font-bold text-slate-900">{s.clinic_name}</p>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">{s.footer_about}</p>
        </div>
        <div>
          <p className="text-sm font-semibold text-slate-900">{t('footer.quick')}</p>
          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            <li><Link className="hover:text-teal-700" to="/about">{t('nav.about')}</Link></li>
            <li><Link className="hover:text-teal-700" to="/services">{t('nav.services')}</Link></li>
            <li><Link className="hover:text-teal-700" to="/book">{t('nav.book')}</Link></li>
            <li><Link className="hover:text-teal-700" to="/shop">{t('shop.title')}</Link></li>
            <li><Link className="hover:text-teal-700" to="/blog">Blog</Link></li>
            <li><Link className="hover:text-teal-700" to="/faq">FAQ</Link></li>
            <li><Link className="hover:text-teal-700" to="/account">{t('nav.account')}</Link></li>
            <li><Link className="hover:text-teal-700" to="/login">{t('nav.login')} / Sign Up</Link></li>
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold text-slate-900">{t('footer.contact')}</p>
          <p className="mt-3 text-sm text-slate-600"><a href={`tel:${s.phone}`} className="hover:text-teal-700">Phone: {s.phone}</a></p>
          <p className="mt-1 text-sm text-slate-600">Address: {s.address}</p>
          <a href={`https://wa.me/${s.whatsapp}`} target="_blank" rel="noreferrer" className="btn-primary mt-4 !bg-emerald-600 hover:!bg-emerald-700">
            {t('footer.whatsapp')}
          </a>
        </div>
      </div>
      <div className="border-t border-slate-100 py-4 text-center text-xs text-slate-400">
        {t('footer.rights')}
      </div>
    </footer>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="flex min-h-screen flex-col">
        <Navbar />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/about" element={<About />} />
            <Route path="/services" element={<Services />} />
            <Route path="/doctors/:id" element={<DoctorProfile />} />
            <Route path="/directory" element={<Directory />} />
            <Route path="/directory/:slug" element={<DirectoryDoctor />} />
            <Route path="/appointment/:slug" element={<AppointmentRequest />} />
            <Route path="/book" element={<Book />} />
            <Route path="/shop" element={<Shop />} />
            <Route path="/shop/:slug" element={<ProductDetail />} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/:slug" element={<BlogPost />} />
            <Route path="/faq" element={<Faq />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/order/:id" element={<OrderTracking />} />
            <Route path="/login" element={<Login />} />
            <Route path="/account" element={<Account />} />
            <Route path="/admin" element={<Admin />} />
          </Routes>
        </main>
        <Footer />
      </div>
      <Analytics />
    </BrowserRouter>
  )
}
