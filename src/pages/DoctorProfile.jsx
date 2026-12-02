import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLang } from '../lib/i18n'

// Same PKT date helper as Book.jsx (Step 15) — duplicated here on purpose so
// this page does not depend on any other unpushed step.
function todayPKT() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

export default function DoctorProfile() {
  const { id } = useParams()
  const { t } = useLang()
  const [doctor, setDoctor] = useState(null)
  const [profileName, setProfileName] = useState('')
  const [branch, setBranch] = useState(null)
  const [slots, setSlots] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      setLoading(true)
      const { data } = await supabase.from('doctors').select('*').eq('id', id).single()
      if (!data) { setDoctor(null); setLoading(false); return }
      setDoctor(data)

      // Dual-shape name/photo handling (see README_STEP17.md § "Doctors data model"):
      // live app rows carry `name` directly; Day 1 guide rows carry only
      // `profile_id` -> profiles.full_name. Prefer `name`, fall back to the
      // linked profile. A failed profile lookup is tolerated (RLS may block
      // it for logged-out visitors) — the page still shows the doctor.
      if (data.profile_id && !data.name) {
        const { data: prof } = await supabase.from('profiles').select('full_name').eq('id', data.profile_id).single()
        if (prof?.full_name) setProfileName(prof.full_name)
      }

      // Doctors have no branch column in either schema. Find the branch the
      // same way Book.jsx does: via this doctor's slots.
      const { data: sl } = await supabase.from('slots').select('branch_id').eq('doctor_id', id).limit(1)
      if (sl?.[0]?.branch_id) {
        const { data: br } = await supabase.from('branches').select('*').eq('id', sl[0].branch_id).single()
        if (br) setBranch(br)
      }

      // Next free slots from today onwards (PKT). Booking itself still
      // happens on /book, where the patient picks a date.
      const { data: free } = await supabase.from('slots').select('*')
        .eq('doctor_id', id).eq('is_booked', false).gte('slot_date', todayPKT())
        .order('slot_date').order('start_time').limit(6)
      setSlots(free || [])
      setLoading(false)
    })()
  }, [id])

  if (loading) return <p className="card text-sm text-slate-500">{t('common.loading')}</p>

  if (!doctor) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="card text-center">
          <h1 className="text-xl font-bold text-slate-900">{t('doctor.notFound')}</h1>
          <p className="mt-2 text-sm text-slate-500">{t('doctor.notFoundSub')}</p>
          <Link to="/services" className="btn-outline mt-5">← {t('nav.services')}</Link>
        </div>
      </div>
    )
  }

  const name = doctor.name || profileName || 'Doctor'
  const initials = name.replace(/^Dr\.?\s*/i, '').split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || 'D'

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link to="/services" className="text-sm font-semibold text-teal-700 hover:underline">← {t('nav.services')}</Link>

      <section className="card">
        <div className="flex flex-wrap items-start gap-5">
          {doctor.photo_url ? (
            <img src={doctor.photo_url} alt={name} className="h-24 w-24 rounded-full object-cover ring-2 ring-teal-100" />
          ) : (
            <span className="flex h-24 w-24 items-center justify-center rounded-full bg-teal-700 text-3xl font-bold text-white">{initials}</span>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{name}</h1>
            <p className="mt-1 text-sm font-semibold text-teal-700">{doctor.specialties || 'General Physician'}</p>
            {branch && (
              <p className="mt-2 text-sm text-slate-500">{branch.name}{branch.address ? ` — ${branch.address}` : ''}{branch.phone ? ` · 📞 ${branch.phone}` : ''}</p>
            )}
          </div>
        </div>
        <div className="mt-6 border-t border-slate-100 pt-5">
          <h2 className="text-sm font-semibold text-slate-900">{t('doctor.about')}</h2>
          {doctor.bio ? (
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{doctor.bio}</p>
          ) : (
            <p className="mt-2 text-sm text-slate-500">{t('doctor.noBio')}</p>
          )}
        </div>
      </section>

      <section className="card">
        <h2 className="font-bold text-slate-900">{t('doctor.nextSlots')}</h2>
        {slots.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">{t('doctor.noSlots')}</p>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {slots.map(s => (
              <div key={s.id} className="rounded-xl border border-slate-200 p-4 text-center">
                <p className="text-sm font-semibold text-slate-500">{s.slot_date}</p>
                <p className="mt-1 whitespace-nowrap text-base font-bold text-slate-900 sm:text-lg">{s.start_time?.slice(0, 5)} – {s.end_time?.slice(0, 5)}</p>
                <span className="badge-green mt-2">{t('book.available')}</span>
              </div>
            ))}
          </div>
        )}
        <Link to={`/book?doctor=${doctor.id}`} className="btn-primary mt-6 w-full !py-3">{t('doctor.bookWith')}</Link>
        <p className="mt-3 text-center text-xs text-slate-500">{t('doctor.bookNote')}</p>
      </section>
    </div>
  )
}
