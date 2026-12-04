import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { DIRECTORY_DOCTORS } from '../data/directoryDoctors'

// Step 7 (SEO directory, Supabase merge) — 4 Dec 2026.
// The static list (directoryDoctors.js) is the SEO source of truth and
// renders instantly. Supabase rows (directory_doctors table, admin-
// controlled) merge over it when the fetch resolves: admin edits win,
// deactivated doctors disappear, and new Supabase-only doctors appear.
// If the fetch fails for ANY reason (table missing, network, RLS), the
// static list stays — the directory never breaks because of Supabase.

let warned = false

// Merge Supabase rows over the static list, by slug.
// - Static doctor with a Supabase row: the Supabase row wins (all fields).
// - Static doctor whose Supabase row has is_active false: dropped.
// - Supabase row with no static match: appended (only when is_active).
export function mergeDirectoryDoctors(staticList, rows) {
  const bySlug = new Map((rows || []).map((r) => [r.slug, r]))
  const merged = []
  for (const d of staticList) {
    const row = bySlug.get(d.slug)
    if (!row) {
      merged.push(d)
      continue
    }
    if (row.is_active === false) continue
    merged.push({ ...d, ...row })
  }
  for (const row of rows || []) {
    if (row.is_active === false) continue
    if (!staticList.some((d) => d.slug === row.slug)) merged.push(row)
  }
  return merged
}

// Returns the static list immediately, then the merged list once the
// Supabase fetch resolves. Never throws, never returns an empty list
// because of a fetch failure.
export function useDirectoryDoctors() {
  const [doctors, setDoctors] = useState(DIRECTORY_DOCTORS)

  useEffect(() => {
    let alive = true
    supabase
      .from('directory_doctors')
      .select('slug,name,specialty,qualifications,hospital,city,experience_years,fee_pkr,timing,source_url,is_active')
      .order('city')
      .order('name')
      .then(({ data, error }) => {
        if (!alive) return
        if (error || !Array.isArray(data)) {
          if (!warned) {
            warned = true
            console.warn('Directory: Supabase fetch failed, showing static list.', error)
          }
          return
        }
        setDoctors(mergeDirectoryDoctors(DIRECTORY_DOCTORS, data))
      })
      .catch((err) => {
        if (!alive) return
        if (!warned) {
          warned = true
          console.warn('Directory: Supabase fetch failed, showing static list.', err)
        }
      })
    return () => { alive = false }
  }, [])

  return doctors
}
