import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLang } from '../lib/i18n'

// Inline SVG icons (feather-style, 24px, currentColor) — same clean style as
// the navbar/admin icons and Step 38a Home.jsx. No emoji anywhere (U-8).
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

export default function Services() {
  const { t, lang } = useLang()
  const [doctors, setDoctors] = useState([])
  const [loading, setLoading] = useState(true)

  const services = [
    { title: t('svc.checkup'), desc: t('svc.checkupDesc'), icon: IconCheckup, to: '/book' },
    { title: t('svc.online'), desc: t('svc.onlineDesc'), icon: IconOnline, to: '/book' },
    { title: t('svc.pharmacy'), desc: t('svc.pharmacyDesc'), icon: IconPharmacy, to: '/shop' },
    { title: t('svc.booking'), desc: t('svc.bookingDesc'), icon: IconBooking, to: '/book' },
  ]

  // Step 38b, N-16: the doctors section and the CTA band must not be a
  // word-for-word copy of Home's. Small hardcoded bilingual pair (no new
  // i18n keys) — the doctors heading and the CTA title are Services-only.
  const doctorsHeading = lang === 'en' ? 'Meet our doctors' : 'Doctor se milen'
  const ctaTitle = lang === 'en' ? 'Pick a service, book your appointment' : 'Service chuno, appointment book karo'

  // Loading state (Step 38b, U-1) — same pattern as Blog.jsx / Home 38a:
  // the empty state below only renders once loading is done, so
  // "no doctors" never flashes on first load.
  useEffect(() => {
    supabase.from('doctors').select('*').then(({ data }) => { setDoctors(data || []); setLoading(false) })
  }, [])

  return (
    <div className="space-y-12">
      <section>
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{t('services.title')}</h1>
        <p className="mt-1 text-sm text-slate-500">{t('services.sub')}</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {services.map(s => (
            <div key={s.title} className="card">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700">{s.icon}</span>
              <h3 className="mt-3 font-bold text-slate-900">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{s.desc}</p>
              <Link to={s.to} className="mt-4 inline-block text-sm font-semibold text-teal-700 hover:underline">{t('services.open')} →</Link>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold text-slate-900">{doctorsHeading}</h2>
        <p className="mt-1 text-sm text-slate-500">{t('services.doctorsSub')}</p>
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

      <section className="rounded-3xl bg-slate-900 p-6 text-center text-white sm:p-10">
        <h2 className="text-2xl font-bold sm:text-3xl">{ctaTitle}</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-300">{t('services.sub')}</p>
        <Link to="/book" className="btn-primary mt-6 !bg-teal-600 hover:!bg-teal-500 !px-8 !py-3 !text-base">{t('hero.bookNow')} →</Link>
      </section>
    </div>
  )
}
