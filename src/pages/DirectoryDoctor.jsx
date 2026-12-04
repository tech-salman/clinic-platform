import { Link, useParams } from 'react-router-dom'
import { useLang } from '../lib/i18n'
import { useSiteSettings } from '../lib/siteSettings'
import { useDirectoryDoctors } from '../lib/directoryData'

// Step 2 (SEO directory) — 4 Dec 2026: single directory doctor profile.
// Referral listing — NOT Sehat Clinic staff. Physician JSON-LD included
// for SEO / GEO / LLMO, so search engines and AI answers can cite this doctor.
// Step 7 — the doctor now comes from useDirectoryDoctors(): the static list
// renders instantly, then Supabase rows (admin-controlled) merge over it,
// so the JSON-LD below always uses the merged doctor.

// Same title-stripping initials helper as Directory.jsx — duplicated here on
// purpose so this page does not depend on any other file.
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

export default function DirectoryDoctor() {
  const { slug } = useParams()
  const { lang } = useLang()
  const s = useSiteSettings()
  const doctors = useDirectoryDoctors()
  const doc = doctors.find((d) => d.slug === slug) || null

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

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Physician',
    name: doc.name,
    medicalSpecialty: doc.specialty,
    address: { '@type': 'PostalAddress', addressLocality: doc.city, addressCountry: 'PK' },
    affiliation: { '@type': 'MedicalOrganization', name: doc.hospital },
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
    <div className="mx-auto max-w-3xl space-y-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      <Link to="/directory" className="text-sm font-semibold text-teal-700 hover:underline">← {lang === 'en' ? 'Back to directory' : 'Directory par wapas'}</Link>

      <section className="card">
        <div className="flex flex-wrap items-start gap-5">
          <span className="flex h-24 w-24 items-center justify-center rounded-full bg-teal-700 text-3xl font-bold text-white">{initialsOf(doc.name)}</span>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{doc.name}</h1>
            <p className="mt-1 text-sm font-semibold text-teal-700">{doc.specialty}</p>
            <p className="mt-2 text-sm leading-relaxed text-slate-500">{doc.qualifications}</p>
          </div>
        </div>
        <div className="mt-6 border-t border-slate-100 pt-2 dark:border-slate-800">
          {rows.map((r) => (
            <div key={r.label} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-3 last:border-b-0 dark:border-slate-800">
              <span className="text-sm text-slate-500">{r.label}</span>
              <span className="text-right text-sm font-semibold text-slate-900">{r.value}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-teal-50 p-4 text-sm leading-relaxed text-teal-800 dark:bg-teal-950/60 dark:text-teal-200">
        {s.referral_note}
      </section>

      <section className="card">
        <Link to={`/appointment/${slug}`} className="btn-primary w-full !py-3">{lang === 'en' ? 'Book via Sehat Clinic' : 'Sehat Clinic se book karo'}</Link>
        <a href={doc.source_url} target="_blank" rel="noreferrer" className="mt-4 block text-center text-sm font-semibold text-teal-700 hover:underline">
          {lang === 'en' ? 'View original listing →' : 'Asal listing dekho →'}
        </a>
      </section>
    </div>
  )
}
