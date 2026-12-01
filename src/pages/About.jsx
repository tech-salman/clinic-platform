import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLang } from '../lib/i18n'

export default function About() {
  const { t } = useLang()
  const [branches, setBranches] = useState([])
  const [doctorCount, setDoctorCount] = useState(0)

  useEffect(() => {
    supabase.from('branches').select('*').eq('is_active', true).then(({ data }) => setBranches(data || []))
    supabase.from('doctors').select('id', { count: 'exact', head: true }).then(({ count }) => setDoctorCount(count || 0))
  }, [])

  return (
    <div className="space-y-12">
      <section className="rounded-3xl bg-teal-700 p-6 text-white sm:p-10">
        <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">{t('about.title')}</h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-teal-100">{t('about.sub')}</p>
      </section>

      <section className="card">
        <h2 className="text-xl font-bold text-slate-900">{t('about.missionTitle')}</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{t('footer.about')}</p>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">{t('about.mission')}</p>
        <div className="mt-5 flex flex-wrap gap-6 text-sm">
          <div><p className="text-2xl font-bold text-slate-900">{branches.length || '—'}</p><p className="text-slate-500">{t('hero.branches')}</p></div>
          <div><p className="text-2xl font-bold text-slate-900">{doctorCount || '—'}</p><p className="text-slate-500">{t('hero.doctors')}</p></div>
          <div><p className="text-2xl font-bold text-slate-900">7 days</p><p className="text-slate-500">{t('hero.open')}</p></div>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold text-slate-900">{t('about.visitTitle')}</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {branches.length === 0 && (
            <p className="card text-sm text-slate-500">{t('home.noBranches')}</p>
          )}
          {branches.map(b => (
            <div key={b.id} className="card">
              <h3 className="font-bold text-slate-900">{b.name}</h3>
              <p className="mt-1 text-sm text-slate-500">{b.address || '—'}</p>
              <p className="mt-2 text-sm text-slate-600">🕐 {b.working_hours || '9 AM – 9 PM'} &nbsp;·&nbsp; 📞 {b.phone || '—'}</p>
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
