import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLang } from '../lib/i18n'
import { useDirectoryDoctors } from '../lib/directoryData'
import { DIRECTORY_CITIES, DIRECTORY_SPECIALTIES } from '../data/directoryDoctors'

// Step 2 (SEO directory) — 4 Dec 2026: Pakistan-wide directory of famous
// doctors. These are LISTED / referral doctors, NOT Sehat Clinic staff.
// Data: src/data/directoryDoctors.js (verified from Marham / oladoc).
// Fee null ka matlab hai publish nahi thi — '—' dikhaya jata hai, invent nahi ki jati.
// Step 7 — the list now comes from useDirectoryDoctors(): the static list
// renders instantly, then Supabase rows (admin-controlled) merge over it.

// Doctor names carry titles (Prof. / Dr. / Lt. Col. / Brig. / (R) ...).
// Strip them before taking initials, so "Prof. Dr. Tariq Malik" gives "TM".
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

export default function Directory() {
  const { lang } = useLang()
  const doctors = useDirectoryDoctors()
  const [query, setQuery] = useState('')
  const [city, setCity] = useState('All')
  const [specialty, setSpecialty] = useState('All')

  const q = query.trim().toLowerCase()
  const shown = doctors.filter((d) => {
    if (city !== 'All' && d.city !== city) return false
    if (specialty !== 'All' && d.specialty !== specialty) return false
    if (q && ![d.name, d.hospital, d.city].join(' ').toLowerCase().includes(q)) return false
    return true
  })

  const title = lang === 'en' ? 'Famous doctors across Pakistan' : 'Pakistan ke mashhoor doctors'
  const sub = lang === 'en'
    ? 'Find doctors by city and specialty — book through Sehat Clinic on referral.'
    : 'Sheher aur specialty ke hisaab se doctor dhoondho — Sehat Clinic se referral par book karo.'
  const note = lang === 'en'
    ? 'This is a directory listing — these doctors are not Sehat Clinic staff. Sehat Clinic arranges appointments on referral.'
    : 'Ye directory listing hai — ye doctors Sehat Clinic ke staff mein nahi hain. Sehat Clinic referral par appointment arrange karta hai.'
  const countText = lang === 'en' ? `${shown.length} doctors listed` : `${shown.length} doctors list hain`
  const searchLabel = lang === 'en' ? 'Search' : 'Dhoondho'
  const searchPh = lang === 'en' ? 'Search name, hospital or city…' : 'Naam, hospital ya sheher likho…'
  const cityLabel = lang === 'en' ? 'City' : 'Sheher'
  const specialtyLabel = lang === 'en' ? 'Specialty' : 'Specialty'
  const allCities = lang === 'en' ? 'All cities' : 'Sab sheher'
  const allSpecialties = lang === 'en' ? 'All specialties' : 'Sab specialties'
  const feeLabel = lang === 'en' ? 'Fee' : 'Fee'
  const viewProfile = lang === 'en' ? 'View Profile' : 'Profile dekho'
  const emptyText = lang === 'en'
    ? 'No doctor found — try a different search or filter.'
    : 'Koi doctor nahi mila — search ya filter badlo.'

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{title}</h1>
        <p className="mt-1 text-sm text-slate-500">{sub}</p>
        <p className="mt-3 rounded-xl bg-teal-50 p-3 text-sm leading-relaxed text-teal-800 dark:bg-teal-950/60 dark:text-teal-200">{note}</p>
        <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">{countText}</p>
      </section>

      <section className="card">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="dir-search">{searchLabel}</label>
            <input id="dir-search" className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={searchPh} />
          </div>
          <div>
            <label className="label" htmlFor="dir-city">{cityLabel}</label>
            <select id="dir-city" className="input" value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="All">{allCities}</option>
              {DIRECTORY_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="dir-specialty">{specialtyLabel}</label>
            <select id="dir-specialty" className="input" value={specialty} onChange={(e) => setSpecialty(e.target.value)}>
              <option value="All">{allSpecialties}</option>
              {DIRECTORY_SPECIALTIES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((d) => (
          <div key={d.slug} className="card">
            <div className="flex items-start gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-teal-700 text-lg font-bold text-white">{initialsOf(d.name)}</span>
              <div className="min-w-0">
                <h3 className="font-bold text-slate-900">{d.name}</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{d.qualifications}</p>
              </div>
            </div>
            <div className="mt-3">
              <span className="badge-green">{d.specialty}</span>
            </div>
            <p className="mt-3 text-sm text-slate-600">{d.hospital}</p>
            <p className="mt-1 text-sm text-slate-500">{d.city} · {feeLabel}: {d.fee_pkr ? `Rs. ${d.fee_pkr.toLocaleString('en-US')}` : '—'}</p>
            <Link to={`/directory/${d.slug}`} className="btn-outline mt-4 block w-full text-center !px-3 !py-2">{viewProfile}</Link>
          </div>
        ))}
      </div>

      {shown.length === 0 && (
        <p className="card text-sm text-slate-500">{emptyText}</p>
      )}
    </div>
  )
}
