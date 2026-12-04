import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/AuthContext'
import { useLang } from '../lib/i18n'
import { useSiteSettings } from '../lib/siteSettings'
import { useDirectoryDoctors } from '../lib/directoryData'
import { DIRECTORY_DOCTORS } from '../data/directoryDoctors'

// Step 8 (SEO directory, referral request) — 4 Dec 2026: /appointment/:slug.
// A referral REQUEST form, NOT slot booking — directory doctors practise at
// their own hospitals with their own timings, so the patient picks a
// preferred date/time and the request goes to the admin (referral_requests,
// status stays 'pending' until the admin confirms). Login required, like /book.

// Same title-stripping initials helper as DirectoryDoctor.jsx — duplicated
// here on purpose so this page does not depend on any other file.
function initialsOf(name) {
  let s = name.trim()
  let prev = ''
  while (prev !== s) {
    prev = s
    s = s.replace(/^(prof\.?|assoc\.?|asst\.?|lt\.?\s*col\.?|brig\.?|dr\.?|\(r\))\s*/i, '')
  }
  const words = s.split(/[\s,]+/).filter((w) => /^[A-Za-z]/.test(w))
  return (words.slice(0, 2).map((w) => w[0]).join('') || 'D').toUpperCase()
}

// Same PKT date helper as Book.jsx (Intl 'en-CA', Asia/Karachi).
function todayPKT() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

export default function AppointmentRequest() {
  const { slug } = useParams()
  const { user } = useAuth()
  const { t, lang } = useLang()
  const s = useSiteSettings()
  const doctors = useDirectoryDoctors()
  const doc = doctors.find((d) => d.slug === slug) || null

  // The merged list loads async: the hook returns the static list first and
  // swaps in the merged list when the Supabase fetch resolves. A doctor that
  // only exists in Supabase is not in the first render, so "not found" must
  // wait until the merge has settled. The hook starts with the static array
  // itself (same reference), so doctors !== DIRECTORY_DOCTORS means the merge
  // resolved; the 5-second timeout covers a failed fetch (the list then stays
  // static forever and an unknown slug is genuinely not found).
  const [mergeSettled, setMergeSettled] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setMergeSettled(true), 5000)
    return () => clearTimeout(t)
  }, [])
  const mergedReady = mergeSettled || doctors !== DIRECTORY_DOCTORS

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [date, setDate] = useState(todayPKT())
  const [time, setTime] = useState('')
  const [notes, setNotes] = useState('')
  const [msg, setMsg] = useState('')
  const [isErr, setIsErr] = useState(false)
  const [busy, setBusy] = useState(false)
  const [success, setSuccess] = useState(false)

  // Prefill name + phone from the user's profile (same pattern as Checkout).
  useEffect(() => {
    if (!user) return
    supabase.from('profiles').select('full_name, phone').eq('id', user.id).single().then(({ data }) => {
      if (data?.full_name) setName((n) => n || data.full_name)
      if (data?.phone) setPhone((p) => p || data.phone)
    })
  }, [user])

  async function submitRequest() {
    if (busy) return
    if (!user) { setMsg(lang === 'en' ? 'Please log in first.' : 'Pehle login karein.'); setIsErr(true); return }
    if (!name.trim() || !phone.trim()) { setMsg(lang === 'en' ? 'Please enter your name and phone.' : 'Apna naam aur phone likhein.'); setIsErr(true); return }
    if (!date) { setMsg(lang === 'en' ? 'Please pick a preferred date.' : 'Apni pasandeeda tareekh chunein.'); setIsErr(true); return }
    setBusy(true); setMsg(''); setIsErr(false)
    const { error } = await supabase.from('referral_requests').insert({
      doctor_slug: doc.slug,
      doctor_name: doc.name,
      fee_pkr: doc.fee_pkr ?? null,
      patient_id: user.id,
      patient_name: name.trim(),
      patient_phone: phone.trim(),
      preferred_date: date,
      preferred_time: time.trim() || null,
      notes: notes.trim() || null,
    })
    setBusy(false)
    if (error) { setMsg(error.message); setIsErr(true); return }
    setSuccess(true)
    setIsErr(false)
  }

  if (!doc && !mergedReady) {
    return (
      <div className="mx-auto max-w-2xl">
        <p className="text-sm text-slate-500">{t('common.loading')}</p>
      </div>
    )
  }

  if (!doc) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="card text-center">
          <h1 className="text-xl font-bold text-slate-900">{lang === 'en' ? 'Doctor not found' : 'Doctor nahi mila'}</h1>
          <p className="mt-2 text-sm text-slate-500">{lang === 'en' ? 'This profile does not exist or the link is wrong.' : 'Ye profile maujood nahi hai ya link ghalat hai.'}</p>
          <Link to="/directory" className="btn-outline mt-5">← {lang === 'en' ? 'Back to directory' : 'Directory par wapas'}</Link>
        </div>
      </div>
    )
  }

  const rows = [
    { label: lang === 'en' ? 'Hospital' : 'Hospital', value: doc.hospital },
    { label: lang === 'en' ? 'City' : 'Sheher', value: doc.city },
    {
      label: lang === 'en' ? 'Experience' : 'Tajurba',
      value: doc.experience_years ? (lang === 'en' ? `${doc.experience_years} years` : `${doc.experience_years} saal`) : '—',
    },
    {
      label: lang === 'en' ? 'Fee' : 'Fee',
      value: doc.fee_pkr ? `Rs. ${doc.fee_pkr.toLocaleString('en-US')}` : '—',
    },
    { label: lang === 'en' ? 'Timing' : 'Timing', value: doc.timing || '—' },
  ]

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{lang === 'en' ? 'Request an appointment' : 'Appointment ki darkhwast'}</h1>
        <p className="mt-1 text-sm text-slate-500">{lang === 'en' ? 'Tell us your preferred date and time — Sehat Clinic will confirm with the doctor and call you back.' : 'Apni pasandeeda tareekh aur waqt batayein — Sehat Clinic doctor se confirm karke aap ko call karega.'}</p>
      </div>

      {/* Success card at the top — human words, no request UUID shown. */}
      {success && (
        <div className="rounded-2xl border border-teal-600 bg-teal-50 p-5">
          <p className="font-bold text-teal-800">
            {lang === 'en'
              ? `Request sent — Sehat Clinic will confirm your appointment with ${doc.name} and call you back.`
              : `Darkhwast bhej di gayi — Sehat Clinic ${doc.name} se aap ki appointment confirm karke aap ko call karega.`}
          </p>
          <Link to="/account" className="mt-2 inline-block font-semibold text-teal-700 underline">{lang === 'en' ? 'View in My Account →' : 'My Account me dekho →'}</Link>
        </div>
      )}

      {/* Doctor card — read-only, pre-filled from the merged doctor. */}
      <section className="card">
        <div className="flex flex-wrap items-start gap-4">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-teal-700 text-xl font-bold text-white">{initialsOf(doc.name)}</span>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold text-slate-900">{doc.name}</h2>
            <p className="mt-0.5 text-sm font-semibold text-teal-700">{doc.specialty}</p>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">{doc.qualifications}</p>
          </div>
        </div>
        <div className="mt-4 border-t border-slate-100 pt-2 dark:border-slate-800">
          {rows.map((r) => (
            <div key={r.label} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-2.5 last:border-b-0 dark:border-slate-800">
              <span className="text-sm text-slate-500">{r.label}</span>
              <span className="text-right text-sm font-semibold text-slate-900">{r.value}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Referral note — Step 10b: from site settings, same wording as DirectoryDoctor.jsx. */}
      <section className="rounded-2xl bg-teal-50 p-4 text-sm leading-relaxed text-teal-800 dark:bg-teal-950/60 dark:text-teal-200">
        {s.referral_note}
      </section>

      {!user && !success && (
        <div className="card text-center">
          <p className="text-sm text-slate-600">{lang === 'en' ? 'Please log in to send an appointment request.' : 'Appointment ki darkhwast bhejne ke liye pehle login karein.'}</p>
          <Link to="/login" className="btn-primary mt-4 inline-block !px-6 !py-2.5">{lang === 'en' ? 'Login' : 'Login'}</Link>
        </div>
      )}

      {user && !success && (
        <div className="card space-y-4">
          <div>
            <label className="label">{lang === 'en' ? 'Your name' : 'Aap ka naam'}</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={lang === 'en' ? 'Full name' : 'Poora naam'} />
          </div>
          <div>
            <label className="label">{lang === 'en' ? 'Phone' : 'Phone'}</label>
            <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="03XX-XXXXXXX" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">{lang === 'en' ? 'Preferred date' : 'Pasandeeda tareekh'}</label>
              <input type="date" className="input" value={date} min={todayPKT()} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <label className="label">{lang === 'en' ? 'Preferred time' : 'Pasandeeda waqt'}</label>
              <input className="input" value={time} onChange={(e) => setTime(e.target.value)} placeholder="10:00 AM" />
            </div>
          </div>
          <div>
            <label className="label">{lang === 'en' ? 'Notes (optional)' : 'Notes (optional)'}</label>
            <textarea className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={lang === 'en' ? 'Anything the doctor should know...' : 'Doctor ko kuch batana ho to likhein...'} />
          </div>
          <button onClick={submitRequest} disabled={busy} className="btn-primary w-full !py-3 disabled:opacity-50">
            {busy ? (lang === 'en' ? 'Sending...' : 'Bhej raha hai...') : (lang === 'en' ? 'Send request' : 'Darkhwast bhejo')}
          </button>
        </div>
      )}

      {msg && <p className={isErr ? 'msg-err' : 'msg-ok'}>{msg}</p>}

      <Link to={`/directory/${doc.slug}`} className="block text-sm font-semibold text-teal-700 hover:underline">← {lang === 'en' ? 'Back to doctor profile' : 'Doctor profile par wapas'}</Link>
    </div>
  )
}
