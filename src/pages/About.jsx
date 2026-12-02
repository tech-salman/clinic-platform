import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLang } from '../lib/i18n'

// Inline SVG icons (14px, currentColor) — same clean style as Step 38a
// Home.jsx. No emoji anywhere on this page (U-8).
const IconClock = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
)
const IconPhone = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
)

export default function About() {
  const { t } = useLang()
  const [branches, setBranches] = useState([])
  const [doctorCount, setDoctorCount] = useState(0)
  const [loading, setLoading] = useState(true)

  // Loading state (Step 38b, U-1) — same pattern as Blog.jsx / Home 38a:
  // the empty state below only renders once loading is done, so
  // "no branches" never flashes on first load.
  useEffect(() => {
    Promise.all([
      supabase.from('branches').select('*').eq('is_active', true).then(({ data }) => setBranches(data || [])),
      supabase.from('doctors').select('id', { count: 'exact', head: true }).then(({ count }) => setDoctorCount(count || 0)),
    ]).then(() => setLoading(false))
  }, [])

  return (
    <div className="space-y-12">
      <section className="rounded-3xl bg-teal-700 p-6 text-white sm:p-10 dark:bg-teal-950">
        <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">{t('about.title')}</h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-teal-100">{t('about.sub')}</p>
      </section>

      <section className="card">
        <h2 className="text-xl font-bold text-slate-900">{t('about.missionTitle')}</h2>
        {/* Step 38b, N-12: the duplicated footer blurb that used to sit
            directly above the mission text is removed — the mission
            paragraph is the real content here. */}
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{t('about.mission')}</p>
        <div className="mt-5 flex flex-wrap gap-6 text-sm">
          <div><p className="text-2xl font-bold text-slate-900">{branches.length || '—'}</p><p className="text-slate-500">{t('hero.branches')}</p></div>
          <div><p className="text-2xl font-bold text-slate-900">{doctorCount || '—'}</p><p className="text-slate-500">{t('hero.doctors')}</p></div>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold text-slate-900">{t('about.visitTitle')}</h2>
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
                {/* Step 38b, U-10: no invented hours — the hours segment is
                    omitted entirely when working_hours is empty (same as
                    Home 38a), never made-up default hours. */}
                {b.working_hours && (
                  <span className="inline-flex items-center gap-1.5 text-slate-500">{IconClock}{b.working_hours}</span>
                )}
                <span className="inline-flex items-center gap-1.5 text-slate-500">{IconPhone}{b.phone || '—'}</span>
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-3xl bg-slate-900 p-6 text-center text-white sm:p-10">
        <h2 className="text-2xl font-bold sm:text-3xl">{t('home.ctaTitle')}</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-300">{t('home.ctaSub')}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to="/book" className="btn-primary !bg-teal-600 hover:!bg-teal-500 !px-8 !py-3 !text-base">{t('home.book')} →</Link>
          <Link to="/services" className="rounded-lg border border-slate-500 px-8 py-3 text-sm font-semibold text-white transition hover:bg-slate-800">{t('nav.services')}</Link>
          <a href="https://wa.me/923001234567" target="_blank" rel="noreferrer" className="rounded-lg border border-emerald-400 px-8 py-3 text-sm font-semibold text-white transition hover:bg-emerald-600">{t('footer.whatsapp')}</a>
        </div>
      </section>
    </div>
  )
}
