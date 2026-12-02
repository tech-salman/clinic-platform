import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/AuthContext'
import { useLang } from '../lib/i18n'

function todayPKT() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

export default function Book() {
  const { user } = useAuth()
  const { t, lang } = useLang()
  const [searchParams] = useSearchParams()
  const [branches, setBranches] = useState([])
  const [doctors, setDoctors] = useState([])
  const [slots, setSlots] = useState([])
  const [branchId, setBranchId] = useState('')
  const [doctorId, setDoctorId] = useState(searchParams.get('doctor') || '')
  const [date, setDate] = useState(todayPKT())
  const [apptType, setApptType] = useState(searchParams.get('type') === 'online' ? 'online' : 'physical')
  const [msg, setMsg] = useState('')
  const [isErr, setIsErr] = useState(false)
  // Step 38d (U-4): busy guard — disables the Book buttons while a booking
  // is in flight so a double-click cannot create two appointments.
  const [busy, setBusy] = useState(false)
  // Step 38d (N-4): slots loading indicator for the auto-load effect.
  const [loadingSlots, setLoadingSlots] = useState(false)
  // Step 38d (U-4): human success info (date/time/doctor) — the raw
  // appointment UUID is never shown to the user.
  const [success, setSuccess] = useState(null)

  useEffect(() => {
    ;(async () => {
      const { data: br } = await supabase.from('branches').select('*')
      setBranches(br || [])
      const { data: dr } = await supabase.from('doctors').select('*')
      setDoctors(dr || [])
      const preDoctor = searchParams.get('doctor')
      if (preDoctor) {
        const { data: sl } = await supabase.from('slots').select('branch_id').eq('doctor_id', preDoctor).limit(1)
        if (sl?.[0]?.branch_id) setBranchId(sl[0].branch_id)
        else if (br?.[0]?.id) setBranchId(br[0].id)
      }
    })()
  }, [])

  async function loadSlots(quiet) {
    setMsg(''); setIsErr(false); setSuccess(null)
    if (!doctorId || !date) { if (!quiet) { setMsg(t('book.pickFirst')); setIsErr(true) } return }
    setLoadingSlots(true)
    setSlots([])
    const { data, error } = await supabase.from('slots').select('*')
      .eq('doctor_id', doctorId).eq('slot_date', date).eq('is_booked', false)
      .order('start_time')
    setLoadingSlots(false)
    if (error) { setMsg(error.message); setIsErr(true); return }
    setSlots(data || [])
    if (!data?.length) setMsg(t('book.noSlot'))
  }

  // Step 38d (N-4): slots auto-load whenever the doctor or the date changes.
  // The button below stays as a manual refresh. A stale success card is
  // cleared when the selection changes, and stale slots are cleared when
  // the selection becomes incomplete.
  useEffect(() => {
    setSuccess(null)
    if (!doctorId || !date) { setSlots([]); return }
    loadSlots(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctorId, date])

  async function bookSlot(slot) {
    if (busy) return
    if (!user) { setMsg(t('book.loginFirst')); setIsErr(true); return }
    setBusy(true); setMsg(''); setIsErr(false)
    const { error } = await supabase.from('appointments').insert({
      patient_id: user.id, doctor_id: doctorId, branch_id: branchId || null,
      slot_id: slot.id, type: apptType, appointment_date: date, status: 'booked'
    }).select().single()
    if (error) { setBusy(false); setMsg(error.message); setIsErr(true); return }
    await supabase.from('slots').update({ is_booked: true }).eq('id', slot.id)
    await loadSlots()
    setBusy(false)
    const doctorName = doctors.find(d => d.id === doctorId)?.name || 'Doctor'
    setSuccess({ date, time: `${slot.start_time?.slice(0, 5)} – ${slot.end_time?.slice(0, 5)}`, doctor: doctorName })
    setIsErr(false)
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{t('book.title')}</h1>
      <p className="mt-1 text-sm text-slate-500">{t('book.sub')}</p>

      {/* Step 38d (U-4): success shown prominently at the top of the form —
          date/time/doctor in human words, plus a link to My Account. */}
      {success && (
        <div className="mt-5 rounded-2xl border border-teal-600 bg-teal-50 p-5">
          <p className="font-bold text-teal-800">{lang === 'en' ? 'Booked!' : 'Book ho gaya!'} {success.date} · {success.time} · {success.doctor}</p>
          <a href="/account" className="mt-2 inline-block font-semibold text-teal-700 underline">{t('acc.myAppts')} →</a>
        </div>
      )}

      {!user && (
        <p className="msg-err mt-5">{t('book.loginFirst')} — <a href="/login" className="font-semibold underline">{t('nav.login')}</a></p>
      )}

      <div className="card mt-6 space-y-4">
        <div>
          <label className="label">1. {t('book.branch')}</label>
          <select className="input" value={branchId} onChange={e => setBranchId(e.target.value)}>
            <option value="">{t('book.chooseBranch')}</option>
            {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">2. {t('book.doctor')}</label>
          <select className="input" value={doctorId} onChange={e => setDoctorId(e.target.value)}>
            <option value="">{t('book.chooseDoctor')}</option>
            {doctors.map(d => <option key={d.id} value={d.id}>{d.name || 'Doctor'} — {d.specialties || 'General'}</option>)}
          </select>
        </div>
        <div>
          <label className="label">3. {t('book.date')}</label>
          <input type="date" className="input" value={date} min={todayPKT()} onChange={e => setDate(e.target.value)} />
          <p className="mt-1 text-xs text-slate-400">{t('book.chooseDate')}</p>
        </div>
        <div>
          <label className="label">4. {t('book.type') || 'Type'}</label>
          <select className="input" value={apptType} onChange={e => setApptType(e.target.value)}>
            <option value="physical">{t('acc.clinicVisit')}</option>
            <option value="online">{t('acc.online')}</option>
          </select>
          {apptType === 'online' && (
            <p className="mt-1 text-xs text-slate-400">{lang === 'en' ? 'The meeting link will appear in My Account after booking.' : 'Meeting link appointment ke baad My Account me milega.'}</p>
          )}
        </div>
        <button onClick={() => loadSlots()} disabled={loadingSlots} className="btn-primary w-full !py-3 disabled:opacity-50">{t('book.freeSlots')}</button>
      </div>

      {loadingSlots && <p className="mt-5 text-sm text-slate-500">{t('common.loading')}</p>}

      {slots.length > 0 && (
        <div className="card mt-5">
          <h2 className="font-bold text-slate-900">{t('book.freeSlotsFor')} — {date}</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {slots.map(s => (
              <div key={s.id} className="rounded-xl border border-slate-200 p-4 text-center">
                <p className="whitespace-nowrap text-base font-bold text-slate-900 sm:text-lg">{s.start_time?.slice(0, 5)} – {s.end_time?.slice(0, 5)}</p>
                <span className="badge-green mt-2">{t('book.available')}</span>
                <button onClick={() => bookSlot(s)} disabled={busy || loadingSlots} className="btn-primary mt-3 w-full !py-2 disabled:opacity-50">{t('book.book')}</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {msg && <p className={`mt-5 ${isErr ? 'msg-err' : 'msg-ok'}`}>{msg}</p>}
    </div>
  )
}
