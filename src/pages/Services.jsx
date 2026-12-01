import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLang } from '../lib/i18n'

export default function Services() {
  const { t } = useLang()
  const [doctors, setDoctors] = useState([])

  const services = [
    { title: t('svc.checkup'), desc: t('svc.checkupDesc'), icon: '🩺', to: '/book' },
    { title: t('svc.online'), desc: t('svc.onlineDesc'), icon: '💻', to: '/book' },
    { title: t('svc.pharmacy'), desc: t('svc.pharmacyDesc'), icon: '💊', to: '/shop' },
    { title: t('svc.booking'), desc: t('svc.bookingDesc'), icon: '📅', to: '/book' },
  ]

  useEffect(() => {
    supabase.from('doctors').select('*').then(({ data }) => setDoctors(data || []))
  }, [])

  return (
    <div className="space-y-12">
      <section>
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{t('services.title')}</h1>
        <p className="mt-1 text-sm text-slate-500">{t('services.sub')}</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {services.map(s => (
            <div key={s.title} className="card">
              <span className="text-3xl">{s.icon}</span>
              <h3 className="mt-3 font-bold text-slate-900">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{s.desc}</p>
              <Link to={s.to} className="mt-4 inline-block text-sm font-semibold text-teal-700 hover:underline">{t('services.open')} →</Link>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold text-slate-900">{t('home.doctors')}</h2>
        <p className="mt-1 text-sm text-slate-500">{t('services.doctorsSub')}</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {doctors.length === 0 && (
            <p className="card text-sm text-slate-500">{t('home.noDoctors')}</p>
          )}
          {doctors.map(d => (
            <div key={d.id} className="card">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-2xl">👨‍⚕️</span>
              <h3 className="mt-3 font-bold text-slate-900">{d.name || 'Doctor'}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-500">{d.specialties || 'General Physician'}{d.bio ? ` — ${d.bio}` : ''}</p>
              <div className="mt-4 flex gap-2">
                <Link to={`/doctors/${d.id}`} className="btn-outline flex-1 !px-3 !py-2">{t('services.viewProfile')}</Link>
                <Link to={`/book?doctor=${d.id}`} className="btn-primary flex-1 !px-3 !py-2">{t('home.book')}</Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-3xl bg-slate-900 p-6 text-center text-white sm:p-10">
        <h2 className="text-2xl font-bold sm:text-3xl">{t('home.ctaTitle')}</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-300">{t('home.ctaSub')}</p>
        <Link to="/book" className="btn-primary mt-6 !bg-teal-600 hover:!bg-teal-500 !px-8 !py-3 !text-base">{t('home.book')} →</Link>
      </section>
    </div>
  )
}
