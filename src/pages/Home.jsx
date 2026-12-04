import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLang } from '../lib/i18n'
import { useSiteSettings } from '../lib/siteSettings'

// Inline SVG icons (feather-style, 24px, currentColor) — same clean style as
// the navbar/admin icons. No emoji anywhere on this page (Step 38a, U-8).
const iconProps = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }
const IconCheckup = (
  <svg {...iconProps}><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>
)
const IconOnline = (
  <svg {...iconProps}><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>
)
const IconPharmacy = (
  <svg {...iconProps}><rect x="2" y="9" width="20" height="8" rx="4" transform="rotate(-45 12 12)"></rect><line x1="8.5" y1="8.5" x2="15.5" y2="15.5"></line></svg>
)
const IconBooking = (
  <svg {...iconProps}><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
)
const IconClock = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
)
const IconPhone = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
)

export default function Home() {
  const { t } = useLang()
  const s = useSiteSettings()
  const [branches, setBranches] = useState([])
  const [doctors, setDoctors] = useState([])
  const [loading, setLoading] = useState(true)

  const services = [
    { title: t('svc.checkup'), desc: t('svc.checkupDesc'), icon: IconCheckup, link: '/book?type=physical', btn: t('home.book') },
    { title: t('svc.online'), desc: t('svc.onlineDesc'), icon: IconOnline, link: '/book?type=online', btn: t('home.book') },
    { title: t('svc.pharmacy'), desc: t('svc.pharmacyDesc'), icon: IconPharmacy, link: '/shop', btn: t('services.open') },
    { title: t('svc.booking'), desc: t('svc.bookingDesc'), icon: IconBooking, link: '/book', btn: t('home.book') },
  ]

  // Loading state (Step 38a, U-1) — same pattern as Blog.jsx: the empty
  // states below only render once loading is done, so "no doctors" never
  // flashes on first load.
  useEffect(() => {
    Promise.all([
      supabase.from('branches').select('*').eq('is_active', true).then(({ data }) => setBranches(data || [])),
      supabase.from('doctors').select('*').then(({ data }) => setDoctors(data || [])),
    ]).then(() => setLoading(false))
  }, [])

  return (
    <div className="space-y-12">
      {/* Hero */}
      <section className="grid items-center gap-8 rounded-3xl bg-teal-700 p-6 text-white sm:p-10 lg:grid-cols-2 dark:bg-teal-950">
        <div>
          <span className="badge-green !bg-teal-600 !text-teal-50 !ring-teal-500">✓ {t('hero.badge')}</span>
          <h1 className="mt-4 text-3xl font-extrabold leading-tight sm:text-4xl lg:text-5xl">
            {s.hero_title}
          </h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-teal-100">
            {s.hero_subtitle}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/book" className="rounded-lg bg-white px-6 py-3 text-sm font-bold text-teal-800 shadow transition hover:bg-teal-50">
              {t('hero.book')} →
            </Link>
            <Link to="/shop" className="rounded-lg border border-teal-300 px-6 py-3 text-sm font-semibold text-white transition hover:bg-teal-600">
              {t('hero.shop')}
            </Link>
          </div>
          <div className="mt-8 flex flex-wrap gap-6 text-sm">
            <div><p className="text-2xl font-bold">{branches.length || '—'}</p><p className="text-teal-200">{t('hero.branches')}</p></div>
            <div><p className="text-2xl font-bold">{doctors.length || '—'}</p><p className="text-teal-200">{t('hero.doctors')}</p></div>
            <div><p className="text-2xl font-bold">{services.length}</p><p className="text-teal-200">{t('home.services')}</p></div>
          </div>
        </div>
        <div className="card bg-white/95 !p-6 text-slate-800">
          <p className="text-sm font-bold text-slate-900">{t('hero.steps')}</p>
          <ol className="mt-4 space-y-4 text-sm">
            <li className="flex gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">1</span><span>{t('hero.step1')}</span></li>
            <li className="flex gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">2</span><span>{t('hero.step2')}</span></li>
            <li className="flex gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">3</span><span>{t('hero.step3')}</span></li>
          </ol>
          <Link to="/book" className="btn-primary mt-6 w-full">{t('hero.bookNow')}</Link>
          <p className="mt-3 text-center text-xs text-slate-500">{t('hero.loginNote')}</p>
        </div>
      </section>

      {/* Services */}
      <section>
        <h2 className="text-2xl font-bold text-slate-900">{t('home.services')}</h2>
        <p className="mt-1 text-sm text-slate-500">{t('home.servicesSub')}</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {services.map(s => (
            <div key={s.title} className="card flex flex-col">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700">{s.icon}</span>
              <h3 className="mt-3 font-bold text-slate-900">{s.title}</h3>
              <p className="mt-1.5 flex-1 text-sm leading-relaxed text-slate-500">{s.desc}</p>
              <Link to={s.link} className="btn-primary mt-4 w-full">{s.btn}</Link>
            </div>
          ))}
        </div>
      </section>

      {/* Branches — live */}
      <section>
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-2xl font-bold text-slate-900">{t('home.branches')}</h2>
          <Link to="/book" className="text-sm font-semibold text-teal-700 hover:underline">{t('home.bookArrow')}</Link>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {loading && (
            <p className="card text-sm text-slate-500">{t('common.loading')}</p>
          )}
          {!loading && branches.length === 0 && (
            <p className="card text-sm text-slate-500">{t('home.noBranches')}</p>
          )}
          {branches.map(b => (
            <div key={b.id} className="card">
              <h3 className="font-bold text-slate-900">{b.name}</h3>
              <p className="mt-1 text-sm text-slate-500">{b.address || '—'}</p>
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
                {b.working_hours && (
                  <span className="inline-flex items-center gap-1.5 text-slate-500">{IconClock}{b.working_hours}</span>
                )}
                <span className="inline-flex items-center gap-1.5 text-slate-500">{IconPhone}{b.phone || '—'}</span>
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Doctors — live */}
      <section>
        <h2 className="text-2xl font-bold text-slate-900">{t('home.doctors')}</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {loading && (
            <p className="card text-sm text-slate-500">{t('common.loading')}</p>
          )}
          {!loading && doctors.length === 0 && (
            <p className="card text-sm text-slate-500">{t('home.noDoctors')}</p>
          )}
          {doctors.map(d => {
            const name = d.name || 'Doctor'
            const initials = name.replace(/^Dr\.?\s*/i, '').split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || 'D'
            return (
              <div key={d.id} className="card">
                {d.photo_url ? (
                  <img src={d.photo_url} alt={name} className="h-12 w-12 rounded-full object-cover ring-2 ring-teal-100" />
                ) : (
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-700 text-lg font-bold text-white">{initials}</span>
                )}
                <h3 className="mt-3 font-bold text-slate-900">{name}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-500">{d.specialties || 'General Physician'}{d.bio ? ` — ${d.bio}` : ''}</p>
                <div className="mt-4 flex gap-2">
                  <Link to={`/doctors/${d.id}`} className="btn-outline flex-1 !px-3 !py-2">{t('services.viewProfile')}</Link>
                  <Link to={`/book?doctor=${d.id}`} className="btn-primary flex-1 !px-3 !py-2">{t('home.book')}</Link>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* CTA */}
      <section className="rounded-3xl bg-slate-900 p-6 text-center text-white sm:p-10">
        <h2 className="text-2xl font-bold sm:text-3xl">{t('home.ctaTitle')}</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-300">{t('home.ctaSub')}</p>
        <Link to="/book" className="btn-primary mt-6 !bg-teal-600 hover:!bg-teal-500 !px-8 !py-3 !text-base">{t('home.book')} →</Link>
      </section>
    </div>
  )
}
