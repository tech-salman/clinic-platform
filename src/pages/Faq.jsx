import { useState } from 'react'
import { useLang } from '../lib/i18n'

// Step 5 (AEO / GEO) — 4 Dec 2026: FAQ page. Sawaal-jawab site ke asal
// behaviour par likhe gaye hain (koi invented claim nahi). Dikhne wale
// jawaab bilingual hain (lang ternary); JSON-LD schema me English versions
// hain taake Google/AI ek language me saaf jawab utha sakein.
const FAQS = [
  {
    qRu: 'Sehat Clinic kya hai?',
    qEn: 'What is Sehat Clinic?',
    aRu: 'Sehat Clinic Pakistan bhar ke mashhoor doctors ki directory aur online healthcare platform hai. Yahan se aap Lahore, Karachi, Islamabad, Rawalpindi, Multan, Faisalabad aur Peshawar ke doctors dhoondh kar appointment book kar sakte hain, online mashwara le sakte hain, ya pharmacy se dawaai mangwa sakte hain.',
    aEn: 'Sehat Clinic is a Pakistan-wide doctor directory and online healthcare platform. You can find top doctors in Lahore, Karachi, Islamabad, Rawalpindi, Multan, Faisalabad and Peshawar, book appointments, consult online, or order medicines from the pharmacy.',
  },
  {
    qRu: 'Appointment kaise book karein?',
    qEn: 'How do I book an appointment?',
    aRu: 'Directory ya Services se doctor chuno, /book par date aur khaali slot chuno, aur Book dabao. Appointment My Account me aa jayegi. Pehle login zaroori hai.',
    aEn: 'Pick a doctor from the directory or services, choose a date and a free slot on /book, and press Book. The appointment appears in My Account. You need to log in first.',
  },
  {
    qRu: 'Kya directory wale doctors Sehat Clinic ke staff hain?',
    qEn: 'Are the directory doctors Sehat Clinic staff?',
    aRu: 'Nahi. Directory wale doctors listed referral/partner doctors hain — wo apne hospitals aur clinics me practice karte hain. Sehat Clinic referral par un se appointment arrange karta hai.',
    aEn: 'No. Directory doctors are listed referral/partner doctors who practice at their own hospitals and clinics. Sehat Clinic arranges appointments with them on a referral basis.',
  },
  {
    qRu: 'Online consultation kaise hoti hai?',
    qEn: 'How does online consultation work?',
    aRu: 'Online appointment book karo — meeting link booking ke baad My Account me aa jata hai. Us waqt link par click kar ke doctor se video ya call par mashwara lo.',
    aEn: 'Book an online appointment — the meeting link appears in My Account after booking. Click it at the appointment time to consult the doctor by video or call.',
  },
  {
    qRu: 'Pharmacy se dawaai kaise mangwayein?',
    qEn: 'How do I order medicines?',
    aRu: 'Shop se dawaai cart me dalo, checkout par address likho aur order karo. Payment JazzCash, Easypaisa ya cash par hoti hai.',
    aEn: 'Add medicines to the cart from the Shop, enter your address at checkout and place the order. Pay with JazzCash, Easypaisa or cash.',
  },
  {
    qRu: 'Doctor ki fee kitni hai?',
    qEn: 'How much is the doctor’s fee?',
    aRu: 'Fee har doctor ki alag hoti hai aur us ke profile page par likhi hoti hai. Fee waqt aur hospital ke hisaab se badal sakti hai.',
    aEn: 'Each doctor’s fee is different and is shown on their profile page. Fees may vary by time and hospital.',
  },
  {
    qRu: 'Kin shehron ke doctors available hain?',
    qEn: 'Which cities’ doctors are available?',
    aRu: 'Karachi, Lahore, Islamabad, Rawalpindi, Multan, Faisalabad aur Peshawar — directory me sheher aur specialty ke hisaab se filter kar sakte hain.',
    aEn: 'Karachi, Lahore, Islamabad, Rawalpindi, Multan, Faisalabad and Peshawar — you can filter the directory by city and specialty.',
  },
  {
    qRu: 'Appointment cancel ya reschedule kaise karein?',
    qEn: 'How do I cancel or reschedule an appointment?',
    aRu: 'My Account me apni appointment kholo — wahan Reschedule aur Cancel ke options milte hain.',
    aEn: 'Open your appointment in My Account — you will find Reschedule and Cancel options there.',
  },
]

export default function Faq() {
  const { lang } = useLang()
  const [open, setOpen] = useState(null)

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQS.map((f) => ({
      '@type': 'Question',
      name: f.qEn,
      acceptedAnswer: { '@type': 'Answer', text: f.aEn },
    })),
  }

  return (
    <div className="space-y-4">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      <h1>{lang === 'en' ? 'Frequently asked questions' : 'Aksar pooche gaye sawaal'}</h1>
      <p className="text-sm text-slate-500">
        {lang === 'en'
          ? 'Short answers about Sehat Clinic, appointments, online consultation and the pharmacy.'
          : 'Sehat Clinic, appointment, online consultation aur pharmacy ke baare me mukhtasar jawab.'}
      </p>
      <div className="space-y-3">
        {FAQS.map((f, i) => (
          <div key={i} className="card !p-0">
            <button
              type="button"
              onClick={() => setOpen(open === i ? null : i)}
              aria-expanded={open === i}
              className="flex w-full items-center justify-between gap-3 p-4 text-left"
            >
              <span className="font-semibold text-slate-800">{lang === 'en' ? f.qEn : f.qRu}</span>
              <span className="shrink-0 text-lg font-bold text-teal-700">{open === i ? '−' : '+'}</span>
            </button>
            {open === i && (
              <p className="border-t border-slate-100 px-4 py-3 text-sm leading-relaxed text-slate-600">
                {lang === 'en' ? f.aEn : f.aRu}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
