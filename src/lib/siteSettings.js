// Step 10b (Site Settings) — 4 Dec 2026.
// Every editable piece of site content lives in the Supabase
// site_settings table (key / value / value_ru) and is edited in
// Admin -> Settings. This module is the read side: it fetches the
// table once and resolves each key for the current language.
// If the fetch fails for ANY reason (table missing, SQL not run yet,
// network, RLS), the DEFAULTS below apply — the exact current strings
// from the code — so the site renders identically and never breaks.
// It never throws and never returns an empty string for a key that
// has a default (email is the only key whose default is '' — no
// footer email exists anywhere in the code).
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useLang } from './i18n'

// Keys the site knows about. The admin can add ANY other key from
// Admin -> Settings ("Add custom setting") — extra rows from the
// table are included in the returned settings object as well.
export const SITE_SETTING_KEYS = [
  'clinic_name',
  'phone',
  'whatsapp',
  'email',
  'address',
  'hero_title',
  'hero_subtitle',
  'footer_about',
  'referral_note',
]

// Exact current strings from the code (i18n.jsx, App.jsx, Home.jsx,
// DirectoryDoctor.jsx / AppointmentRequest.jsx). Language-neutral
// keys (phone, whatsapp, email, address, clinic_name) are the same
// in both languages. value = English, value_ru = Roman Urdu.
export const DEFAULTS = {
  en: {
    clinic_name: 'Sehat Clinic',
    phone: '03001234567',
    whatsapp: '923001234567',
    email: '',
    address: 'Main Branch, Multan',
    hero_title: 'Your health, made simple.',
    hero_subtitle: 'Book a doctor appointment in 2 minutes, get an online consultation, or order medicine from the pharmacy — all in one place.',
    footer_about: 'General checkup, online consultation and pharmacy — all in one place. Book an appointment online, or pay cash at the clinic.',
    referral_note: "This doctor is not on Sehat Clinic's staff — this is a directory listing; Sehat Clinic arranges appointments on referral.",
  },
  ru: {
    clinic_name: 'Sehat Clinic',
    phone: '03001234567',
    whatsapp: '923001234567',
    email: '',
    address: 'Main Branch, Multan',
    hero_title: 'Sehat ka khayal, ab asaan hai.',
    hero_subtitle: 'Doctor ki appointment 2 minute mein book karo, online mashwara lo, ya pharmacy se dawaai mangwao — sab ek jagah.',
    footer_about: 'General checkup, online consultation aur pharmacy — sab ek jagah. Appointment online book karo, ya clinic par cash payment karo.',
    referral_note: 'Ye doctor Sehat Clinic ke staff mein nahi hain — ye aik directory listing hai; Sehat Clinic referral par appointment arrange karta hai.',
  },
}

let warned = false

// Resolve one key for one language: Roman Urdu value when the
// language is 'ru' and value_ru is non-empty, else the English
// value, else the DEFAULTS string for that language.
export function resolveSetting(key, row, lang) {
  if (lang === 'ru' && row && typeof row.value_ru === 'string' && row.value_ru.trim() !== '') return row.value_ru
  if (row && typeof row.value === 'string' && row.value.trim() !== '') return row.value
  return (DEFAULTS[lang] && DEFAULTS[lang][key]) ?? DEFAULTS.en[key] ?? ''
}

// Settings object resolved for the current language, e.g.
// settings.hero_title, settings.phone, settings.referral_note.
// Fetches site_settings once per mount; on ANY error the DEFAULTS
// are used and a single console warning is printed.
export function useSiteSettings() {
  const { lang } = useLang()
  const [rows, setRows] = useState(null)

  useEffect(() => {
    let cancelled = false
    supabase.from('site_settings').select('key,value,value_ru').then(({ data, error }) => {
      if (cancelled) return
      if (error) {
        if (!warned) { warned = true; console.warn('site_settings load failed, using defaults:', error.message) }
        setRows([])
        return
      }
      setRows(data || [])
    }).catch((err) => {
      if (cancelled) return
      if (!warned) { warned = true; console.warn('site_settings load failed, using defaults:', err && err.message ? err.message : err) }
      setRows([])
    })
    return () => { cancelled = true }
  }, [])

  const byKey = {}
  for (const r of rows || []) byKey[r.key] = r
  const settings = {}
  for (const key of SITE_SETTING_KEYS) settings[key] = resolveSetting(key, byKey[key], lang)
  // Custom keys the admin added later are readable the same way.
  for (const r of rows || []) {
    if (!Object.prototype.hasOwnProperty.call(settings, r.key)) settings[r.key] = resolveSetting(r.key, r, lang)
  }
  return settings
}
