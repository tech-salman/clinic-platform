import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/AuthContext'
import { useLang } from '../lib/i18n'

function todayPKT() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

// Role labels stay English everywhere (same as the navbar role badge).
const ROLE_LABELS = { patient: 'Patient', doctor: 'Doctor', receptionist: 'Receptionist', store_manager: 'Store Manager', admin: 'Admin' }

export default function Account() {
  const { user } = useAuth()
  const { lang, t } = useLang()
  const [appts, setAppts] = useState([])
  const [orders, setOrders] = useState([])
  const [records, setRecords] = useState([])
  const [invoices, setInvoices] = useState([])
  const [notifications, setNotifications] = useState([])
  // Step 9: my referral requests (patient view only).
  const [referrals, setReferrals] = useState([])
  const [msg, setMsg] = useState('')
  // Profile edit
  const [profile, setProfile] = useState(null)
  const [editing, setEditing] = useState(false)
  const [editName, setEditName] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [editAddress, setEditAddress] = useState('')
  const [pErr, setPErr] = useState('')
  // Reschedule
  const [reschedId, setReschedId] = useState(null)
  const [reschedDate, setReschedDate] = useState(todayPKT())
  const [reschedSlots, setReschedSlots] = useState([])
  const [reschedMsg, setReschedMsg] = useState('')
  // ---- Step 36: role-aware account ----
  // role + branch of the logged-in user (profiles.role, profiles.branch_id — Step 24).
  const [role, setRole] = useState('patient')
  const [branchId, setBranchId] = useState(null)
  const [branchName, setBranchName] = useState('')
  // Staff data (loaded only for the matching role — no new tables).
  const [doctorRow, setDoctorRow] = useState(null)
  const [staffAppts, setStaffAppts] = useState([])
  const [staffRecords, setStaffRecords] = useState([])
  const [staffOrders, setStaffOrders] = useState([])
  const [lowStock, setLowStock] = useState([])
  const [patientNames, setPatientNames] = useState({})
  const [doctorNames, setDoctorNames] = useState({})
  const [slotTimes, setSlotTimes] = useState({})
  const [adminCounts, setAdminCounts] = useState(null)

  // Resolve patient / doctor names + slot times for staff lists.
  async function loadNames(apptList, orderList) {
    try {
      const pIds = [...new Set([...(apptList || []).map(a => a.patient_id), ...(orderList || []).map(o => o.patient_id)].filter(Boolean))]
      const dIds = [...new Set((apptList || []).map(a => a.doctor_id).filter(Boolean))]
      const pMap = {}
      const dMap = {}
      if (pIds.length) {
        const { data } = await supabase.from('profiles').select('id, full_name, phone').in('id', pIds)
        ;(data || []).forEach(p => { pMap[p.id] = p })
      }
      if (dIds.length) {
        const { data } = await supabase.from('doctors').select('id, name').in('id', dIds)
        ;(data || []).forEach(d => { dMap[d.id] = d })
      }
      setPatientNames(pMap)
      setDoctorNames(dMap)
      const sIds = [...new Set((apptList || []).map(a => a.slot_id).filter(Boolean))]
      if (sIds.length) {
        const { data } = await supabase.from('slots').select('id, start_time, end_time').in('id', sIds)
        const sMap = {}
        ;(data || []).forEach(s => { sMap[s.id] = s })
        setSlotTimes(sMap)
      }
    } catch { /* ignore */ }
  }

  async function load() {
    if (!user) return
    let profRole = 'patient'
    let profBranchId = null
    try {
      const { data } = await supabase.from('profiles').select('full_name, phone, email, address, role, branch_id').eq('id', user.id).single()
      if (data) {
        setProfile(data)
        setEditName(data.full_name || '')
        setEditPhone(data.phone || '')
        setEditAddress(data.address || '')
        profRole = data.role || 'patient'
        profBranchId = data.branch_id || null
        setRole(profRole)
        setBranchId(profBranchId)
      }
    } catch { /* ignore */ }
    // Branch name for the role header (all roles). NULL branch = all branches.
    try {
      const { data: brs } = await supabase.from('branches').select('id, name')
      const mine = (brs || []).find(b => b.id === profBranchId)
      setBranchName(mine ? mine.name : '')
    } catch { /* ignore */ }

    // ---- Patient: the original loads, unchanged ----
    if (profRole === 'patient') {
      try {
        const { data, error } = await supabase.from('appointments').select('*').eq('patient_id', user.id).order('appointment_date')
        if (error) setMsg(error.message)
        else setAppts(data || [])
      } catch { /* ignore */ }
      try {
        const { data } = await supabase.from('orders').select('*').eq('patient_id', user.id).order('created_at', { ascending: false })
        setOrders(data || [])
        // Invoices for my orders (client-side filter by order ids).
        if (data && data.length) {
          const { data: inv } = await supabase.from('invoices').select('*').in('order_id', data.map(o => o.id)).order('created_at', { ascending: false })
          setInvoices(inv || [])
        } else setInvoices([])
      } catch { /* ignore */ }
      try {
        const { data } = await supabase.from('patient_records').select('*').eq('patient_id', user.id).order('created_at', { ascending: false })
        setRecords(data || [])
      } catch { /* ignore */ }
      try {
        const { data } = await supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false })
        setNotifications(data || [])
      } catch { /* ignore */ }
      try {
        const { data } = await supabase.from('referral_requests').select('*').eq('patient_id', user.id).order('created_at', { ascending: false })
        setReferrals(data || [])
      } catch { /* ignore */ }
      return
    }

    // ---- Doctor: only their own appointments + records ----
    if (profRole === 'doctor') {
      try {
        const { data: doc } = await supabase.from('doctors').select('id, name, specialties').eq('profile_id', user.id).maybeSingle()
        setDoctorRow(doc || null)
        if (doc) {
          const { data: da } = await supabase.from('appointments').select('*').eq('doctor_id', doc.id).order('appointment_date')
          setStaffAppts(da || [])
          const { data: dr } = await supabase.from('patient_records').select('*').eq('doctor_id', doc.id).order('created_at', { ascending: false })
          setStaffRecords(dr || [])
          await loadNames(da || [], [])
        } else {
          setStaffAppts([])
          setStaffRecords([])
        }
      } catch { /* ignore */ }
      return
    }

    // ---- Receptionist: only their branch's appointments ----
    if (profRole === 'receptionist') {
      try {
        const { data: ra, error } = await supabase.from('appointments').select('*').order('appointment_date')
        if (error) setMsg(error.message)
        let list = ra || []
        if (profBranchId) list = list.filter(a => !a.branch_id || a.branch_id === profBranchId)
        setStaffAppts(list)
        await loadNames(list, [])
      } catch { /* ignore */ }
      return
    }

    // ---- Store Manager: only their branch's orders + low stock ----
    if (profRole === 'store_manager') {
      try {
        const { data: so } = await supabase.from('orders').select('*').order('created_at', { ascending: false })
        let list = so || []
        // Orders with branch_id NULL are unassigned — visible to every store manager (Step 24 rule).
        if (profBranchId) list = list.filter(o => !o.branch_id || o.branch_id === profBranchId)
        setStaffOrders(list)
        await loadNames([], list)
      } catch { /* ignore */ }
      try {
        const { data: prods } = await supabase.from('products').select('*').lte('stock', 5).order('stock')
        let list = prods || []
        if (profBranchId) list = list.filter(p => !p.branch_id || p.branch_id === profBranchId)
        setLowStock(list)
      } catch { /* ignore */ }
      return
    }

    // ---- Admin: compact overview counts ----
    if (profRole === 'admin') {
      try {
        const { count: uCount } = await supabase.from('profiles').select('*', { count: 'exact', head: true })
        const { count: aCount } = await supabase.from('appointments').select('*', { count: 'exact', head: true })
        const { count: oCount } = await supabase.from('orders').select('*', { count: 'exact', head: true })
        const { data: paid } = await supabase.from('orders').select('total').eq('status', 'paid')
        const revenue = (paid || []).reduce((s, o) => s + (Number(o.total) || 0), 0)
        setAdminCounts({ users: uCount || 0, appointments: aCount || 0, orders: oCount || 0, revenue })
      } catch { /* ignore */ }
      return
    }
  }
  useEffect(() => { load() }, [user])

  async function markRead(n) {
    if (n.is_read) return
    await supabase.from('notifications').update({ is_read: true }).eq('id', n.id)
    setNotifications(notifications.map(x => (x.id === n.id ? { ...x, is_read: true } : x)))
  }

  async function cancelAppt(a) {
    // Step 38e (U-3): confirm first, like reschedule and every admin delete.
    const ok = window.confirm(lang === 'en'
      ? `Cancel this appointment on ${a.appointment_date}?`
      : `Ye appointment ${a.appointment_date} wali cancel kar dein?`)
    if (!ok) return
    await supabase.from('appointments').update({ status: 'cancelled' }).eq('id', a.id)
    if (a.slot_id) await supabase.from('slots').update({ is_booked: false }).eq('id', a.slot_id)
    setMsg(t('acc.cancelledMsg'))
    load()
  }

  async function saveProfile(e) {
    e.preventDefault()
    setPErr('')
    if (!editName.trim()) { setPErr(lang === 'en' ? 'Please enter your full name.' : 'Apna poora naam likho.'); return }
    const { error } = await supabase.from('profiles').update({ full_name: editName.trim(), phone: editPhone.trim(), address: editAddress.trim() || null }).eq('id', user.id)
    if (error) { setPErr(error.message); return }
    setProfile({ ...profile, full_name: editName.trim(), phone: editPhone.trim(), address: editAddress.trim() || null })
    setEditing(false)
    setMsg(lang === 'en' ? 'Profile updated.' : 'Profile update ho gaya.')
    load()
  }

  function openReschedule(a) {
    setReschedId(a.id)
    setReschedDate(todayPKT())
    setReschedSlots([])
    setReschedMsg('')
    setMsg('')
  }

  async function loadReschedSlots(a) {
    setReschedMsg('')
    if (!a.doctor_id || !reschedDate) { setReschedMsg(lang === 'en' ? 'Please choose a date first.' : 'Pehle date chuno.'); return }
    const { data, error } = await supabase.from('slots').select('*')
      .eq('doctor_id', a.doctor_id).eq('slot_date', reschedDate).eq('is_booked', false)
      .order('start_time')
    if (error) { setReschedMsg(error.message); return }
    setReschedSlots(data || [])
    if (!data?.length) setReschedMsg(lang === 'en' ? 'No free slot on this day.' : 'Is din koi free slot nahi.')
  }

  async function doReschedule(a, slot) {
    const ok = window.confirm(lang === 'en'
      ? `Reschedule this appointment to ${reschedDate} ${slot.start_time?.slice(0, 5)}?`
      : `Ye appointment ${reschedDate} ${slot.start_time?.slice(0, 5)} par reschedule kar dein?`)
    if (!ok) return
    if (a.slot_id) await supabase.from('slots').update({ is_booked: false }).eq('id', a.slot_id)
    const { error: slotErr } = await supabase.from('slots').update({ is_booked: true }).eq('id', slot.id)
    if (slotErr) { setReschedMsg(slotErr.message); return }
    const { error } = await supabase.from('appointments')
      .update({ appointment_date: reschedDate, slot_id: slot.id })
      .eq('id', a.id)
    if (error) {
      await supabase.from('slots').update({ is_booked: false }).eq('id', slot.id)
      setReschedMsg(error.message)
      return
    }
    setReschedId(null)
    setReschedSlots([])
    setMsg(lang === 'en' ? 'Appointment rescheduled.' : 'Appointment reschedule ho gaya.')
    load()
  }

  // Step 38e (U-5): medicines list for record cards — same shape as the admin
  // DetailModal record view: array of {name, dose, duration}. Old records with
  // no medicines array return null and keep showing their content text as now.
  function renderMeds(r) {
    const meds = Array.isArray(r.medicines) ? r.medicines.filter(m => m && (m.name || '').trim()) : []
    if (!meds.length) return null
    return (
      <div className="mt-2 space-y-1 border-t border-slate-100 pt-2">
        {meds.map((m, i) => (
          <p key={i} className="text-sm text-slate-600">
            {i + 1}. {m.name}
            {[m.dose, m.duration].filter(Boolean).join(' · ') ? ` — ${[m.dose, m.duration].filter(Boolean).join(' · ')}` : ''}
          </p>
        ))}
      </div>
    )
  }

  if (!user) return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold text-slate-900">{t('acc.title')}</h1>
      <p className="msg-err mt-5">{t('acc.loginFirst')} — <a href="/login" className="font-semibold underline">{t('nav.login')}</a></p>
    </div>
  )

  const booked = appts.filter(a => a.status === 'booked').length
  const todayCount = staffAppts.filter(a => a.appointment_date === todayPKT()).length
  const branchLabel = branchId ? (branchName || '') : (lang === 'en' ? 'All branches' : 'Saari branches')

  // ---- My Profile edit — the SAME block for every role (shown below the role sections for staff,
  // in its original place for patients). Content unchanged from Step 27. ----
  const profileSection = (
    <>
      <h2 className="mt-8 font-bold text-slate-900">{lang === 'en' ? 'My Profile' : 'Meri Profile'}</h2>
      <div className="card mt-3">
        {!editing ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-slate-900">{profile?.full_name || (lang === 'en' ? 'No name yet' : 'Naam abhi nahi hai')}</p>
              <p className="mt-1 text-sm text-slate-500">{profile?.phone || (lang === 'en' ? 'No phone yet' : 'Phone abhi nahi hai')}</p>
              <p className="mt-1 text-xs text-slate-400">{profile?.email || user.email}</p>
              {profile?.address && <p className="mt-1 text-sm text-slate-500">{profile.address}</p>}
            </div>
            <button onClick={() => { setEditing(true); setPErr('') }} className="btn-outline !px-3 !py-1.5 !text-xs">{lang === 'en' ? 'Edit Profile' : 'Profile Edit Karo'}</button>
          </div>
        ) : (
          <form onSubmit={saveProfile} className="space-y-4">
            <div>
              <label className="label">{lang === 'en' ? 'Full name' : 'Poora naam'}</label>
              <input className="input" value={editName} onChange={e => setEditName(e.target.value)} required />
            </div>
            <div>
              <label className="label">{lang === 'en' ? 'Phone' : 'Phone'}</label>
              <input className="input" placeholder="03XX-XXXXXXX" value={editPhone} onChange={e => setEditPhone(e.target.value)} />
            </div>
            <div>
              <label className="label">{lang === 'en' ? 'Email' : 'Email'}</label>
              <input className="input" value={profile?.email || user.email} disabled />
              <p className="mt-1 text-xs text-slate-400">{lang === 'en' ? 'Email cannot be changed here.' : 'Email yahan se nahi badal sakte.'}</p>
            </div>
            <div>
              <label className="label">{lang === 'en' ? 'Address' : 'Address'}</label>
              <textarea className="input" rows="2" placeholder={lang === 'en' ? 'House, street, area, city' : 'Makaan, gali, ilaqa, sheher'} value={editAddress} onChange={e => setEditAddress(e.target.value)} />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn-primary !px-4 !py-2">{t('common.save')}</button>
              <button type="button" onClick={() => { setEditing(false); setEditName(profile?.full_name || ''); setEditPhone(profile?.phone || ''); setEditAddress(profile?.address || ''); setPErr('') }} className="btn-outline !px-4 !py-2">{t('common.cancel')}</button>
            </div>
            {pErr && <p className="msg-err">{pErr}</p>}
          </form>
        )}
      </div>
    </>
  )

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{t('acc.title')}</h1>
      <p className="mt-1 text-sm text-slate-500">{user.email}</p>

      {/* Step 36 — role header card (ALL roles): role badge, branch, Admin Panel button for staff */}
      <div className="card mt-6 !py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            {/* Step 38e (N-8b): name only — the email fallback duplicated the email
                line under the H1 (email already shows there and in My Profile). */}
            <p className="font-semibold text-slate-900">{profile?.full_name || (lang === 'en' ? 'No name yet' : 'Naam abhi nahi hai')}</p>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
              <span className="badge-green">{ROLE_LABELS[role] || 'Patient'}</span>
              {branchLabel && <span>{lang === 'en' ? 'Branch' : 'Branch'}: {branchLabel}</span>}
            </p>
          </div>
          {role !== 'patient' && (
            <a href="/admin" className="btn-primary !px-4 !py-2">{lang === 'en' ? 'Open Admin Panel' : 'Admin Panel Kholo'}</a>
          )}
        </div>
      </div>

      {/* ================= Patient — the original view, unchanged ================= */}
      {role === 'patient' && (
        <>
          <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-4">
            <div className="card !p-4"><p className="text-xl font-bold text-teal-700 sm:text-2xl">{booked}</p><p className="text-xs text-slate-500 sm:text-sm">{t('acc.upcoming')}</p></div>
            <div className="card !p-4"><p className="text-xl font-bold text-slate-900 sm:text-2xl">{appts.length}</p><p className="text-xs text-slate-500 sm:text-sm">{t('acc.totalAppts')}</p></div>
            <div className="card !p-4"><p className="text-xl font-bold text-slate-900 sm:text-2xl">{orders.length}</p><p className="text-xs text-slate-500 sm:text-sm">{t('acc.orders')}</p></div>
          </div>

          {profileSection}

          <h2 className="mt-8 font-bold text-slate-900">{t('acc.myAppts')}</h2>
          {appts.length === 0 && <p className="card mt-3 text-sm text-slate-500">{t('acc.noAppts')} <a href="/book" className="font-semibold text-teal-700 underline">{t('acc.bookNow')}</a></p>}
          <div className="mt-3 space-y-3">
            {appts.map(a => (
              <div key={a.id} className="card !py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">📅 {a.appointment_date} <span className="text-slate-400">·</span> {a.type === 'online' ? t('acc.online') : t('acc.clinicVisit')}</p>
                    <p className="mt-1 text-xs text-slate-400">ID: {a.id.slice(0, 8)}…</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {a.status === 'booked' && <span className="badge-green">Booked</span>}
                    {a.status === 'cancelled' && <span className="badge-slate">Cancelled</span>}
                    {a.status === 'completed' && <span className="badge-green">Completed</span>}
                    {a.status === 'booked' && a.type === 'online' && a.meeting_link && (
                      <a href={a.meeting_link} target="_blank" rel="noreferrer" className="btn-primary !px-3 !py-1.5 !text-xs">Join</a>
                    )}
                    {a.status === 'booked' && (
                      <button onClick={() => (reschedId === a.id ? setReschedId(null) : openReschedule(a))} className="btn-outline !px-3 !py-1.5 !text-xs">
                        {lang === 'en' ? 'Reschedule' : 'Reschedule'}
                      </button>
                    )}
                    {a.status === 'booked' && <button onClick={() => cancelAppt(a)} className="btn-danger">{t('common.cancel')}</button>}
                  </div>
                </div>
                {/* Step 38e (N-8a): booked online, no link yet — say where it will appear. */}
                {a.status === 'booked' && a.type === 'online' && !a.meeting_link && (
                  <p className="mt-2 text-xs text-slate-400">{lang === 'en' ? 'Meeting link will appear here after the clinic adds it.' : 'Meeting link clinic ke add karne ke baad yahan nazar aayega.'}</p>
                )}
                {reschedId === a.id && (
                  <div className="mt-4 border-t border-slate-100 pt-4">
                    <label className="label">{lang === 'en' ? 'New date' : 'Nayi date'}</label>
                    <div className="flex flex-wrap gap-2">
                      <input type="date" className="input !w-auto flex-1" value={reschedDate} onChange={e => setReschedDate(e.target.value)} />
                      <button onClick={() => loadReschedSlots(a)} className="btn-primary !px-4 !py-2">{lang === 'en' ? 'Load free slots' : 'Free Slots Dekho'}</button>
                    </div>
                    {reschedSlots.length > 0 && (
                      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {reschedSlots.map(s => (
                          <button key={s.id} onClick={() => doReschedule(a, s)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-800 transition hover:border-teal-600 hover:text-teal-700">
                            {s.start_time?.slice(0, 5)} – {s.end_time?.slice(0, 5)}
                          </button>
                        ))}
                      </div>
                    )}
                    {reschedMsg && <p className="msg-err mt-3">{reschedMsg}</p>}
                  </div>
                )}
              </div>
            ))}
          </div>

          <h2 className="mt-8 font-bold text-slate-900">{lang === 'en' ? 'My Requests' : 'Meri Requests'}</h2>
          {referrals.length === 0 && <p className="card mt-3 text-sm text-slate-500">{lang === 'en' ? 'No requests yet.' : 'Abhi koi request nahi hai.'}</p>}
          <div className="mt-3 space-y-3">
            {referrals.map(r => (
              <div key={r.id} className="card flex flex-wrap items-center justify-between gap-3 !py-4">
                <div>
                  <p className="font-semibold text-slate-900">{r.doctor_name}</p>
                  <p className="mt-1 text-sm text-slate-500">{r.preferred_date}{r.preferred_time ? ` · ${r.preferred_time}` : ''}</p>
                  <p className="mt-1 text-xs text-slate-400">{r.fee_pkr ? `Rs. ${r.fee_pkr}` : '—'}</p>
                </div>
                <span className={r.status === 'confirmed' || r.status === 'completed' ? 'badge-green' : r.status === 'pending' ? 'badge-amber' : 'badge-slate'}>
                  {r.status === 'pending' ? 'Pending' : r.status === 'confirmed' ? 'Confirmed' : r.status === 'completed' ? 'Completed' : r.status === 'cancelled' ? 'Cancelled' : r.status}
                </span>
              </div>
            ))}
          </div>

          <h2 className="mt-8 font-bold text-slate-900">{t('acc.myOrders')}</h2>
          {orders.length === 0 && <p className="card mt-3 text-sm text-slate-500">{t('acc.noOrders')} <a href="/shop" className="font-semibold text-teal-700 underline">{t('acc.shopNow')}</a></p>}
          <div className="mt-3 space-y-3">
            {orders.map(o => (
              <div key={o.id} className="card flex flex-wrap items-center justify-between gap-3 !py-4">
                <div>
                  <p className="font-semibold text-slate-900">Rs. {o.total}</p>
                  <p className="mt-1 text-xs text-slate-400">ID: {o.id.slice(0, 8)}…</p>
                </div>
                <div>
                  {o.status === 'paid' ? <span className="badge-green">Paid</span>
                    : o.status === 'pending_payment' ? <span className="badge-amber">Pending payment</span>
                    : <span className="badge-slate">{o.status}</span>}
                </div>
              </div>
            ))}
          </div>

          <h2 className="mt-8 font-bold text-slate-900">{lang === 'en' ? 'Prescriptions & Reports' : 'Prescriptions aur Reports'}</h2>
          {records.length === 0 && <p className="card mt-3 text-sm text-slate-500">{lang === 'en' ? 'No prescriptions or reports yet.' : 'Abhi koi prescription ya report nahi hai.'}</p>}
          <div className="mt-3 space-y-3">
            {records.map(r => (
              <div key={r.id} className="card !py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-slate-900">{r.title}</p>
                  <span className={r.type === 'prescription' ? 'badge-green' : 'badge-amber'}>{r.type}</span>
                </div>
                {r.content && <p className="mt-2 text-sm leading-relaxed text-slate-600">{r.content}</p>}
                {renderMeds(r)}
                <p className="mt-2 text-xs text-slate-400">{(r.created_at || '').slice(0, 10)}</p>
                {r.file_url && <a href={r.file_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-semibold text-teal-700 hover:underline">{lang === 'en' ? 'Download file' : 'File download karein'}</a>}
              </div>
            ))}
          </div>

          <h2 className="mt-8 font-bold text-slate-900">{lang === 'en' ? 'My Invoices' : 'Mere Invoices'}</h2>
          {invoices.length === 0 && <p className="card mt-3 text-sm text-slate-500">{lang === 'en' ? 'No invoices yet.' : 'Abhi koi invoice nahi hai.'}</p>}
          <div className="mt-3 space-y-3">
            {invoices.map(inv => (
              <div key={inv.id} className="card flex flex-wrap items-center justify-between gap-3 !py-4">
                <div>
                  <p className="font-semibold text-slate-900">{inv.invoice_number}</p>
                  <p className="mt-1 text-xs text-slate-400">Rs. {inv.total} · {(inv.created_at || '').slice(0, 10)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={inv.status === 'paid' ? 'badge-green' : 'badge-amber'}>{inv.status}</span>
                  <a href={`/order/${inv.order_id}`} className="btn-outline !px-3 !py-1.5 !text-xs">{lang === 'en' ? 'Track Order' : 'Order Track Karein'}</a>
                </div>
              </div>
            ))}
          </div>

          <h2 className="mt-8 font-bold text-slate-900">{lang === 'en' ? 'My Notifications' : 'Meri Notifications'}</h2>
          {notifications.length === 0 && <p className="card mt-3 text-sm text-slate-500">{lang === 'en' ? 'No notifications yet.' : 'Abhi koi notification nahi hai.'}</p>}
          <div className="mt-3 space-y-3">
            {notifications.map(n => (
              <div key={n.id} onClick={() => markRead(n)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); markRead(n) } }} tabIndex={0} role="button" className="card cursor-pointer !py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className={`text-sm ${n.is_read ? 'text-slate-600' : 'font-bold text-slate-900'}`}>{n.title}</p>
                  {!n.is_read && <span className="badge-green">New</span>}
                </div>
                {n.message && <p className="mt-1 text-sm text-slate-500">{n.message}</p>}
                <p className="mt-1 text-xs text-slate-400">{(n.created_at || '').slice(0, 10)}</p>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ================= Doctor — only their own appointments + records ================= */}
      {role === 'doctor' && (
        <>
          {!doctorRow ? (
            <p className="msg-err mt-6">{lang === 'en'
              ? 'Your account is not linked to a doctor profile yet, so no appointments are shown. Ask the admin to link it in Admin → Role Access → Link doctor account.'
              : 'Aapka account abhi kisi doctor profile se link nahi hai, is liye koi appointment nahi dikh rahi. Admin se kaho ke Admin → Role Access → Link doctor account se link kare.'}</p>
          ) : (
            <>
              <h2 className="mt-8 font-bold text-slate-900">{lang === 'en' ? 'My Appointments' : 'Meri Appointments'}</h2>
              {staffAppts.length === 0 && <p className="card mt-3 text-sm text-slate-500">{lang === 'en' ? 'No appointments yet.' : 'Abhi koi appointment nahi hai.'}</p>}
              <div className="mt-3 space-y-3">
                {staffAppts.map(a => (
                  <div key={a.id} className="card !py-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">{patientNames[a.patient_id]?.full_name || (lang === 'en' ? 'Patient' : 'Patient')}</p>
                        <p className="mt-1 text-sm text-slate-500">📅 {a.appointment_date}{slotTimes[a.slot_id] ? ` · ${slotTimes[a.slot_id].start_time?.slice(0, 5)}` : ''} <span className="text-slate-400">·</span> {a.type === 'online' ? t('acc.online') : t('acc.clinicVisit')}</p>
                        <p className="mt-1 text-xs text-slate-400">ID: {a.id.slice(0, 8)}…{patientNames[a.patient_id]?.phone ? ` · ${patientNames[a.patient_id].phone}` : ''}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {a.status === 'booked' && <span className="badge-green">Booked</span>}
                        {a.status === 'cancelled' && <span className="badge-slate">Cancelled</span>}
                        {a.status === 'completed' && <span className="badge-green">Completed</span>}
                        {a.status === 'booked' && a.type === 'online' && a.meeting_link && (
                          <a href={a.meeting_link} target="_blank" rel="noreferrer" className="btn-primary !px-3 !py-1.5 !text-xs">Join</a>
                        )}
                      </div>
                    </div>
                    {/* Step 38e (N-8a): booked online, no link yet — say where it will appear. */}
                    {a.status === 'booked' && a.type === 'online' && !a.meeting_link && (
                      <p className="mt-2 text-xs text-slate-400">{lang === 'en' ? 'Meeting link will appear here after the clinic adds it.' : 'Meeting link clinic ke add karne ke baad yahan nazar aayega.'}</p>
                    )}
                  </div>
                ))}
              </div>

              <h2 className="mt-8 font-bold text-slate-900">{lang === 'en' ? 'My Records' : 'Mere Records'}</h2>
              {staffRecords.length === 0 && <p className="card mt-3 text-sm text-slate-500">{lang === 'en' ? 'No prescriptions or reports yet.' : 'Abhi koi prescription ya report nahi hai.'}</p>}
              <div className="mt-3 space-y-3">
                {staffRecords.map(r => (
                  <div key={r.id} className="card !py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-slate-900">{r.title}</p>
                      <span className={r.type === 'prescription' ? 'badge-green' : 'badge-amber'}>{r.type}</span>
                    </div>
                    {r.content && <p className="mt-2 text-sm leading-relaxed text-slate-600">{r.content}</p>}
                    {renderMeds(r)}
                    <p className="mt-2 text-xs text-slate-400">{patientNames[r.patient_id]?.full_name || ''}{(r.created_at || '') ? ` · ${(r.created_at || '').slice(0, 10)}` : ''}</p>
                    {r.file_url && <a href={r.file_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-semibold text-teal-700 hover:underline">{lang === 'en' ? 'Download file' : 'File download karein'}</a>}
                  </div>
                ))}
              </div>
            </>
          )}
          {profileSection}
        </>
      )}

      {/* ================= Receptionist — only their branch's appointments ================= */}
      {role === 'receptionist' && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-4">
            <div className="card !p-4"><p className="text-2xl font-bold text-teal-700">{todayCount}</p><p className="text-sm text-slate-500">{lang === 'en' ? "Today's appointments" : 'Aaj ki appointments'}</p></div>
            <div className="card !p-4"><p className="text-2xl font-bold text-slate-900">{staffAppts.length}</p><p className="text-sm text-slate-500">{lang === 'en' ? 'Total appointments' : 'Total appointments'}</p></div>
          </div>

          <h2 className="mt-8 font-bold text-slate-900">{lang === 'en' ? 'Branch Appointments' : 'Branch ki Appointments'}</h2>
          {staffAppts.length === 0 && <p className="card mt-3 text-sm text-slate-500">{lang === 'en' ? 'No appointments yet.' : 'Abhi koi appointment nahi hai.'}</p>}
          <div className="mt-3 space-y-3">
            {staffAppts.map(a => (
              <div key={a.id} className="card !py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">{patientNames[a.patient_id]?.full_name || (lang === 'en' ? 'Patient' : 'Patient')}</p>
                    <p className="mt-1 text-sm text-slate-500">📅 {a.appointment_date}{slotTimes[a.slot_id] ? ` · ${slotTimes[a.slot_id].start_time?.slice(0, 5)}` : ''} <span className="text-slate-400">·</span> {doctorNames[a.doctor_id]?.name || ''} <span className="text-slate-400">·</span> {a.type === 'online' ? t('acc.online') : t('acc.clinicVisit')}</p>
                    <p className="mt-1 text-xs text-slate-400">ID: {a.id.slice(0, 8)}…{patientNames[a.patient_id]?.phone ? ` · ${patientNames[a.patient_id].phone}` : ''}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {a.status === 'booked' && <span className="badge-green">Booked</span>}
                    {a.status === 'cancelled' && <span className="badge-slate">Cancelled</span>}
                    {a.status === 'completed' && <span className="badge-green">Completed</span>}
                    {a.status === 'rescheduled' && <span className="badge-amber">Rescheduled</span>}
                  </div>
                </div>
              </div>
            ))}
          </div>
          {profileSection}
        </>
      )}

      {/* ================= Store Manager — only their branch's orders + low stock ================= */}
      {role === 'store_manager' && (
        <>
          <h2 className="mt-8 font-bold text-slate-900">{lang === 'en' ? 'Branch Orders' : 'Branch ke Orders'}</h2>
          {staffOrders.length === 0 && <p className="card mt-3 text-sm text-slate-500">{lang === 'en' ? 'No orders yet.' : 'Abhi koi order nahi hai.'}</p>}
          <div className="mt-3 space-y-3">
            {staffOrders.map(o => (
              <div key={o.id} className="card flex flex-wrap items-center justify-between gap-3 !py-4">
                <div>
                  <p className="font-semibold text-slate-900">{patientNames[o.patient_id]?.full_name || (lang === 'en' ? 'Patient' : 'Patient')} · Rs. {o.total}</p>
                  <p className="mt-1 text-xs text-slate-400">ID: {o.id.slice(0, 8)}… · {(o.created_at || '').slice(0, 10)}</p>
                </div>
                <div>
                  {o.status === 'paid' ? <span className="badge-green">Paid</span>
                    : o.status === 'pending_payment' ? <span className="badge-amber">Pending payment</span>
                    : <span className="badge-slate">{o.status}</span>}
                </div>
              </div>
            ))}
          </div>

          <h2 className="mt-8 font-bold text-slate-900">{lang === 'en' ? 'Low Stock' : 'Low Stock'}</h2>
          {lowStock.length === 0 && <p className="card mt-3 text-sm text-slate-500">{lang === 'en' ? 'No low-stock products.' : 'Koi low-stock product nahi hai.'}</p>}
          <div className="mt-3 space-y-3">
            {lowStock.map(p => (
              <div key={p.id} className="card flex flex-wrap items-center justify-between gap-3 !py-4">
                <div>
                  <p className="font-semibold text-slate-900">{p.name}</p>
                  <p className="mt-1 text-xs text-slate-400">Rs. {p.price}</p>
                </div>
                <span className="badge-amber">Stock: {p.stock}</span>
              </div>
            ))}
          </div>
          {profileSection}
        </>
      )}

      {/* ================= Admin — compact overview ================= */}
      {role === 'admin' && (
        <>
          <h2 className="mt-8 font-bold text-slate-900">{lang === 'en' ? 'Overview' : 'Overview'}</h2>
          <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="card !p-4"><p className="text-2xl font-bold text-slate-900">{adminCounts?.users ?? '…'}</p><p className="text-sm text-slate-500">{lang === 'en' ? 'Total users' : 'Total users'}</p></div>
            <div className="card !p-4"><p className="text-2xl font-bold text-slate-900">{adminCounts?.appointments ?? '…'}</p><p className="text-sm text-slate-500">{lang === 'en' ? 'Total appointments' : 'Total appointments'}</p></div>
            <div className="card !p-4"><p className="text-2xl font-bold text-slate-900">{adminCounts?.orders ?? '…'}</p><p className="text-sm text-slate-500">{lang === 'en' ? 'Total orders' : 'Total orders'}</p></div>
            <div className="card !p-4"><p className="text-2xl font-bold text-teal-700">Rs. {adminCounts?.revenue ?? '…'}</p><p className="text-sm text-slate-500">{lang === 'en' ? 'Paid revenue' : 'Paid revenue'}</p></div>
          </div>
          <p className="card mt-3 text-sm text-slate-500">{lang === 'en'
            ? 'Full management lives in the Admin Panel — dashboard, users, appointments, orders, reports and Role Access.'
            : 'Poora control Admin Panel me hai — dashboard, users, appointments, orders, reports aur Role Access.'}</p>
          {profileSection}
        </>
      )}

      {msg && <p className="msg-ok mt-5">{msg}</p>}
    </div>
  )
}
