// Admin control panel — full CRUD over the existing Supabase tables only.
// Tables used: profiles, branches, doctors, slots, appointments, products,
// orders, order_items, payments, directory_doctors, referral_requests
// (+ audit_logs and stock_adjustments if they exist, best-effort only).
// NOTE: deleting a user here deletes ONLY the profile row. The Auth user
// itself is NOT deleted from the browser — delete it in Supabase
// Authentication > Users. Same for adding users: create the Auth user in
// Supabase first (or via Signup), then set the role here.
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/AuthContext'
import { useLang } from '../lib/i18n'
import { openReceipt, openInvoice, openRecord } from '../lib/receiptTemplates'
import { DIRECTORY_CITIES, DIRECTORY_SPECIALTIES } from '../data/directoryDoctors'
import { DEFAULTS, SITE_SETTING_KEYS } from '../lib/siteSettings'

const ROLES = ['patient', 'doctor', 'receptionist', 'store_manager', 'admin']
const ORDER_STATUSES = ['pending_payment', 'paid', 'packed', 'shipped', 'delivered', 'cancelled']
const TABS = ['dashboard', 'appointments', 'users', 'doctors', 'directory', 'branches', 'slots', 'schedules', 'products', 'inventory', 'orders', 'payments', 'blog', 'records', 'invoices', 'notifications', 'settings', 'reports', 'audit', 'access']

// ---- Scoped role access (Step 24) ----
// Effective tabs come from the role_permissions table (predefined
// defaults, admin-editable) overlaid by the user's own
// user_tab_overrides rows. If those tables are missing/unreadable
// (SQL_STEP24.sql not run yet), ROLE_TABS below is the fallback,
// so nothing breaks. Admin always sees all tabs, including
// 'access' (Role Access) and 'directory' — those two tabs are
// admin-only and are never grantable to another role.
// Data is also scoped client-side to match the RLS policies:
// doctor = only their own doctor row (doctors.profile_id = user.id),
// receptionist / store_manager = only their branch (NULL = all).
const EDITABLE_ROLES = ['doctor', 'receptionist', 'store_manager']
const ROLE_LABELS = { doctor: 'Doctor', receptionist: 'Receptionist', store_manager: 'Store Manager' }

// ---- Role-based access (Step 23) ----
// Admin keeps full access (all 20 tabs, full manage). Each staff role
// sees only its own tabs at /admin; patients still get access denied.
// RLS in SQL_ROLE_ACCESS.sql enforces the same limits in the database,
// so hiding a tab is never the only protection.
const STAFF_ROLES = ['admin', 'doctor', 'receptionist', 'store_manager']
const ROLE_TABS = {
  admin: TABS,
  doctor: ['dashboard', 'appointments', 'records', 'schedules', 'slots'],
  receptionist: ['dashboard', 'appointments', 'users', 'doctors', 'branches', 'slots', 'schedules'],
  store_manager: ['dashboard', 'products', 'inventory', 'orders', 'payments'],
}
// Step 38i: role dashboard titles now come from i18n keys
// (admin.title / admin.titleDoctor / admin.titleReceptionist / admin.titleStoreManager).
const DEFAULT_TAB = {
  admin: 'dashboard',
  doctor: 'appointments',
  receptionist: 'appointments',
  store_manager: 'orders',
}
// ---- Step 38h: human labels for raw database values (U-11) ----
// ONE source of truth for every status / method / role shown in the UI.
// Only the DISPLAYED label changes — the values sent to Supabase stay raw.
// Unknown values fall back to a title-cased version, never blank.
const STATUS_LABELS = {
  pending_payment: 'Pending Payment', pending: 'Pending', paid: 'Paid',
  packed: 'Packed', shipped: 'Shipped', delivered: 'Delivered',
  cancelled: 'Cancelled', booked: 'Booked', completed: 'Completed',
  rescheduled: 'Rescheduled', verified: 'Verified', unpaid: 'Unpaid',
  prescription: 'Prescription', report: 'Report',
  patient: 'Patient', doctor: 'Doctor', receptionist: 'Receptionist',
  store_manager: 'Store Manager', admin: 'Admin',
}
function formatStatus(value) {
  if (value == null || value === '') return '—'
  const s = String(value)
  if (STATUS_LABELS[s]) return STATUS_LABELS[s]
  return s.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}
const METHOD_LABELS = {
  jazzcash: 'JazzCash', easypaisa: 'Easypaisa',
  bank_transfer: 'Bank Transfer', cash: 'Cash',
}
function formatMethod(value) {
  if (value == null || value === '') return '—'
  const s = String(value)
  if (METHOD_LABELS[s]) return METHOD_LABELS[s]
  return s.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}
// Step 38h (N-9): "2026-12" -> "December 2026".
function formatMonth(ym) {
  if (!ym) return '—'
  const d = new Date(ym + '-01T00:00:00')
  if (Number.isNaN(d.getTime())) return ym
  return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

// ---- Step 38h: KPI icons (N-1) ----
// Feather-style inline SVGs (same set as Home 38a), 18px to fit the 32px
// chip. The old letters ("A", "Rs", "!", "P") looked like placeholders.
const kpiIconProps = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }
const IconCalendar = (
  <svg {...kpiIconProps}><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
)
const IconCard = (
  <svg {...kpiIconProps}><rect x="1" y="4" width="22" height="16" rx="2" ry="2"></rect><line x1="1" y1="10" x2="23" y2="10"></line></svg>
)
const IconAlert = (
  <svg {...kpiIconProps}><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
)
const IconUsers = (
  <svg {...kpiIconProps}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
)
const IconPackage = (
  <svg {...kpiIconProps}><path d="M16.5 9.4L7.55 4.24"></path><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>
)


export default function Admin() {
  const { user, role, loading } = useAuth()
  const { t, lang } = useLang()
  const [tab, setTab] = useState('dashboard')
  // Step 37g: tabs hamburger — show/hide all admin tabs, saved per browser.
  const [tabsOpen, setTabsOpen] = useState(() => {
    try { return localStorage.getItem('clinic-admin-tabs-open') !== 'false' } catch { return true }
  })
  function toggleTabs() {
    setTabsOpen(prev => {
      const next = !prev
      try { localStorage.setItem('clinic-admin-tabs-open', next ? 'true' : 'false') } catch { /* ignore */ }
      return next
    })
  }
  const [msg, setMsg] = useState('')
  const [isErr, setIsErr] = useState(false)
  const [appts, setAppts] = useState([])
  const [orders, setOrders] = useState([])
  const [payments, setPayments] = useState([])
  const [users, setUsers] = useState([])
  const [doctors, setDoctors] = useState([])
  const [branches, setBranches] = useState([])
  const [slots, setSlots] = useState([])
  const [schedules, setSchedules] = useState([])
  const [products, setProducts] = useState([])
  const [orderItems, setOrderItems] = useState([])
  const [blogPosts, setBlogPosts] = useState([])
  const [records, setRecords] = useState([])
  const [invoices, setInvoices] = useState([])
  const [notifications, setNotifications] = useState([])
  // Step 9: SEO directory — admin-controlled listing + referral requests.
  const [dirDoctors, setDirDoctors] = useState([])
  const [referrals, setReferrals] = useState([])
  // Step 24: effective tab permissions (role_permissions + own overrides).
  const [permRows, setPermRows] = useState([])
  const [overrides, setOverrides] = useState([])
  const [permsLoaded, setPermsLoaded] = useState(false)
  // Step 26: detail modal — { kind: 'user' | 'order' | 'payment', id } or null.
  // The modal only ever opens from a visible list row, so it can never
  // show a record the role is not allowed to see.
  const [detail, setDetail] = useState(null)

  // Best-effort audit log: never breaks the main action if audit_logs is missing.
  async function logAudit(action, tableName, recordId) {
    try {
      await supabase.from('audit_logs').insert({
        actor_id: user?.id || null, action, table_name: tableName, record_id: String(recordId || ''),
      })
    } catch { /* audit_logs table may not exist yet — ignore */ }
  }

  function showMsg(text, err = false) { setMsg(text); setIsErr(err) }

  async function loadAll() {
    const [a, o, p, u, d, b, s, sch, pr, oi, bl, rec, inv, notif, dd, rr] = await Promise.all([
      supabase.from('appointments').select('*').order('created_at', { ascending: false }),
      supabase.from('orders').select('*').order('created_at', { ascending: false }),
      supabase.from('payments').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('*').order('full_name'),
      supabase.from('doctors').select('*').order('name'),
      supabase.from('branches').select('*').order('name'),
      supabase.from('slots').select('*').order('slot_date', { ascending: false }).order('start_time'),
      supabase.from('schedules').select('*').order('doctor_id').order('weekday').order('start_time'),
      supabase.from('products').select('*').order('name'),
      supabase.from('order_items').select('*'),
      supabase.from('blog_posts').select('*').order('created_at', { ascending: false }),
      supabase.from('patient_records').select('*').order('created_at', { ascending: false }),
      supabase.from('invoices').select('*').order('created_at', { ascending: false }),
      supabase.from('notifications').select('*').order('created_at', { ascending: false }),
      supabase.from('directory_doctors').select('*').order('city').order('name'),
      supabase.from('referral_requests').select('*').order('created_at', { ascending: false }),
    ])
    if (a.data) setAppts(a.data)
    if (o.data) setOrders(o.data)
    if (p.data) setPayments(p.data)
    if (u.data) setUsers(u.data)
    if (d.data) setDoctors(d.data)
    if (b.data) setBranches(b.data)
    if (s.data) setSlots(s.data)
    if (sch.data) setSchedules(sch.data)
    if (pr.data) setProducts(pr.data)
    if (oi.data) setOrderItems(oi.data)
    if (bl.data) setBlogPosts(bl.data)
    if (rec.data) setRecords(rec.data)
    if (inv.data) setInvoices(inv.data)
    if (notif.data) setNotifications(notif.data)
    if (dd.data) setDirDoctors(dd.data)
    if (rr.data) setReferrals(rr.data)
  }

  // Step 24: load the effective tab permissions for this user.
  // If the tables do not exist yet (SQL not run), the selects fail
  // and permsLoaded is still set — the ROLE_TABS fallback applies.
  async function loadPermissions() {
    try {
      const [perms, ovs] = await Promise.all([
        supabase.from('role_permissions').select('*'),
        user?.id ? supabase.from('user_tab_overrides').select('*').eq('user_id', user.id) : Promise.resolve({ data: [] }),
      ])
      if (perms.data) setPermRows(perms.data)
      if (ovs.data) setOverrides(ovs.data)
    } catch { /* tables missing — fallback to ROLE_TABS */ }
    setPermsLoaded(true)
  }

  // Any staff role loads the dashboard data; RLS returns only the rows
  // that role may see (other lists come back empty).
  useEffect(() => {
    if (STAFF_ROLES.includes(role)) {
      setTab(DEFAULT_TAB[role] || 'dashboard')
      loadAll()
      loadPermissions()
    }
  }, [role])

  // Permissions need the user id for the override rows; if the user
  // object arrives after the role, reload them once it is there.
  useEffect(() => {
    if (STAFF_ROLES.includes(role) && user?.id) loadPermissions()
  }, [user?.id])

  // Step 24: effective visible tabs — role default from
  // role_permissions, overlaid by this user's own overrides.
  // Admin always sees all tabs. Fallback = Step 23 ROLE_TABS.
  // NOTE: this function AND the clamp effect below MUST stay above
  // the early returns (loading / access denied). Hooks may never
  // sit after an early return: on logout the role changes from
  // 'admin' to null while this component is mounted, and a hook
  // that only runs on some renders makes React throw
  // "Rendered fewer hooks than expected" and blank the whole page.
  // That was the logout white-screen bug — fixed by keeping every
  // hook before every return.
  function computeVisibleTabs() {
    if (role === 'admin') return TABS
    if (!permsLoaded) return ROLE_TABS[role] || []
    return TABS.filter(tb => {
      if (tb === 'access' || tb === 'directory') return false // Role Access + Directory stay admin-only
      const row = permRows.find(p => p.role === role && p.tab === tb)
      const base = row ? row.allowed : (ROLE_TABS[role] || []).includes(tb)
      const ov = overrides.find(o => o.tab === tb)
      return ov ? ov.allowed : base
    })
  }

  // If the current tab was just taken away (admin changed access),
  // move to this role's default tab instead of showing nothing.
  useEffect(() => {
    if (permsLoaded && role !== 'admin' && STAFF_ROLES.includes(role) && !computeVisibleTabs().includes(tab)) {
      setTab(DEFAULT_TAB[role] || 'dashboard')
    }
  }, [permsLoaded])

  // ---- Orders: verify payment, EXACT original logic (stock decrement on Paid) ----
  async function markPaid(orderId) {
    const { data: items } = await supabase.from('order_items').select('*').eq('order_id', orderId)
    for (const it of items || []) {
      const { data: prod } = await supabase.from('products').select('stock').eq('id', it.product_id).single()
      if (prod) {
        const newStock = Math.max(0, (prod.stock || 0) - (it.quantity || 1))
        await supabase.from('products').update({ stock: newStock }).eq('id', it.product_id)
      }
    }
    await supabase.from('orders').update({ status: 'paid' }).eq('id', orderId)
    await supabase.from('payments').update({ status: 'verified' }).eq('order_id', orderId)
    await logAudit('verify_payment', 'orders', orderId)
    showMsg('Order paid mark ho gaya, stock kam ho gaya')
    loadAll()
  }

  async function updateOrderStatus(orderId, status) {
    const { error } = await supabase.from('orders').update({ status }).eq('id', orderId)
    if (error) { showMsg(error.message, true); return }
    await logAudit('update_order_status:' + status, 'orders', orderId)
    showMsg('Order status updated')
    loadAll()
  }

  async function updateApptStatus(a, status) {
    const { error } = await supabase.from('appointments').update({ status }).eq('id', a.id)
    if (error) { showMsg(error.message, true); return }
    if (status === 'cancelled' && a.slot_id) {
      await supabase.from('slots').update({ is_booked: false }).eq('id', a.slot_id)
    }
    await logAudit('update_appointment:' + status, 'appointments', a.id)
    showMsg('Appointment ' + status)
    loadAll()
  }

  async function verifyPayment(paymentId) {
    const { error } = await supabase.from('payments').update({ status: 'verified' }).eq('id', paymentId)
    if (error) { showMsg(error.message, true); return }
    await logAudit('verify_payment', 'payments', paymentId)
    showMsg('Payment verified')
    loadAll()
  }

  async function changeRole(u, newRole) {
    const { error } = await supabase.from('profiles').update({ role: newRole }).eq('id', u.id)
    if (error) { showMsg(error.message, true); return }
    await logAudit('change_role:' + newRole, 'profiles', u.id)
    showMsg((u.full_name || 'User') + ' — role ' + formatStatus(newRole))
    loadAll()
  }

  async function deleteRow(table, id, label) {
    if (!window.confirm(t('common.confirmDelete'))) return
    const { error } = await supabase.from(table).delete().eq('id', id)
    if (error) { showMsg(error.message, true); return }
    await logAudit('delete', table, id)
    showMsg((label || 'Record') + ' deleted')
    loadAll()
  }

  // Step 38h (N-10): loading skeleton — the header, tab pills and KPI
  // cards keep their shape while auth loads, instead of one bare text card.
  if (loading) return (
    <div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-slate-200" />
        <div className="flex flex-wrap gap-1.5">
          {[0, 1, 2, 3, 4].map(i => (
            <div key={i} className="h-7 w-20 animate-pulse rounded-lg bg-slate-200" />
          ))}
        </div>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-4 min-[480px]:grid-cols-3 xl:grid-cols-6">
        {[0, 1, 2, 3, 4, 5].map(i => (
          <div key={i} className="card !p-4">
            <div className="h-3 w-20 animate-pulse rounded bg-slate-200" />
            <div className="mt-3 h-7 w-16 animate-pulse rounded bg-slate-200" />
            <div className="mt-2 h-3 w-24 animate-pulse rounded bg-slate-200" />
          </div>
        ))}
      </div>
      <div className="card mt-4 !p-5">
        <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
        <div className="mt-3 h-24 animate-pulse rounded bg-slate-200" />
      </div>
    </div>
  )
  // Patients (and logged-out users) still get access denied, as before.
  if (!STAFF_ROLES.includes(role)) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="card text-center">
          <h1 className="text-xl font-bold text-slate-900">{t('admin.denied')}</h1>
          <p className="mt-2 text-sm text-slate-500">{t('admin.deniedSub')}</p>
        </div>
      </div>
    )
  }

  const isAdmin = role === 'admin'
  const visibleTabs = computeVisibleTabs()

  // Step 24: data scoping — mirrors the SQL_STEP24.sql RLS rules so
  // the UI never shows what the database hides. NULL branch = all.
  const myProfile = users.find(u => u.id === user?.id)
  const myBranchId = myProfile?.branch_id || null
  const myDoctorId = doctors.find(d => d.profile_id === user?.id)?.id || null
  const inMyBranch = (row) => !myBranchId || !row.branch_id || row.branch_id === myBranchId
  const scopedAppts = isAdmin ? appts
    : role === 'doctor' ? appts.filter(a => a.doctor_id === myDoctorId)
    : role === 'receptionist' ? appts.filter(a => inMyBranch(a)) : appts
  const scopedSlots = isAdmin ? slots
    : role === 'doctor' ? slots.filter(s => s.doctor_id === myDoctorId)
    : role === 'receptionist' ? slots.filter(s => inMyBranch(s)) : slots
  const scopedSchedules = isAdmin ? schedules
    : role === 'doctor' ? schedules.filter(s => s.doctor_id === myDoctorId) : schedules
  const scopedRecords = isAdmin ? records
    : role === 'doctor' ? records.filter(r => r.doctor_id === myDoctorId) : records
  const scopedProducts = isAdmin ? products
    : role === 'store_manager' ? products.filter(p => inMyBranch(p)) : products
  const scopedOrders = isAdmin ? orders
    : role === 'store_manager' ? orders.filter(o => inMyBranch(o)) : orders

  const today = new Date().toISOString().slice(0, 10)
  const month = today.slice(0, 7)
  const todayBookings = scopedAppts.filter(a => a.appointment_date === today && a.status === 'booked').length
  const revToday = scopedOrders.filter(o => o.status === 'paid' && (o.created_at || '').startsWith(today)).reduce((s, o) => s + Number(o.total || 0), 0)
  const revMonth = scopedOrders.filter(o => o.status === 'paid' && (o.created_at || '').startsWith(month)).reduce((s, o) => s + Number(o.total || 0), 0)
  const lowStock = scopedProducts.filter(p => Number(p.stock || 0) <= 5)
  const pendingOrders = scopedOrders.filter(o => o.status === 'pending_payment').length
  const nameOf = (id, list) => (list.find(x => x.id === id)?.full_name || list.find(x => x.id === id)?.name || (id || '').slice(0, 8))
  // ---- Premium dashboard (Step 25): all figures from the SCOPED arrays
  // only, so each role sees only their own numbers. ----
  const todayAppts = scopedAppts.filter(a => a.appointment_date === today)
  const todayCompleted = todayAppts.filter(a => a.status === 'completed').length
  const totalPatients = users.filter(u => u.role === 'patient').length
  const todayLabel = new Date(today + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (6 - i))
    return d.toISOString().slice(0, 10)
  })
  const dayShort = (iso) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(iso + 'T00:00:00').getDay()]
  const revByDay = last7Days.map(day => scopedOrders.filter(o => o.status === 'paid' && (o.created_at || '').slice(0, 10) === day).reduce((s, o) => s + Number(o.total || 0), 0))
  const apptByDay = last7Days.map(day => scopedAppts.filter(a => a.appointment_date === day).length)
  const maxRev = Math.max(...revByDay, 1)
  const maxAppt = Math.max(...apptByDay, 1)
  const appt7 = scopedAppts.filter(a => last7Days.includes(a.appointment_date))
  const appt7Booked = appt7.filter(a => a.status === 'booked').length
  const appt7Completed = appt7.filter(a => a.status === 'completed').length
  const appt7Cancelled = appt7.filter(a => a.status === 'cancelled').length
  const STATUS_COLORS = { pending_payment: '#d97706', paid: '#0f766e', packed: '#2563eb', shipped: '#7c3aed', delivered: '#059669', cancelled: '#94a3b8' }
  const ordersByStatus = ORDER_STATUSES.map(s => ({ status: s, count: scopedOrders.filter(o => o.status === s).length })).filter(x => x.count > 0)
  const totalScopedOrders = scopedOrders.length
  const DONUT_R = 54
  const DONUT_C = 2 * Math.PI * DONUT_R
  let donutOffset = 0
  const donutSegments = ordersByStatus.map(x => {
    const len = (x.count / Math.max(totalScopedOrders, 1)) * DONUT_C
    const seg = { ...x, dash: `${len} ${DONUT_C - len}`, offset: -donutOffset }
    donutOffset += len
    return seg
  })
  const statusBadge = (s) => (s === 'booked' || s === 'completed' || s === 'paid' || s === 'delivered' || s === 'verified') ? 'badge-green' : (s === 'pending_payment' || s === 'pending') ? 'badge-amber' : 'badge-slate'
  const slotTime = (a) => (slots.find(s => s.id === a.slot_id)?.start_time || '').slice(0, 5) || '—'
  const pendingPayOrders = scopedOrders.filter(o => o.status === 'pending_payment').slice(0, 5)
  // Dashboard: each staff role sees only the cards for its own area.
  const showCard = {
    bookings: isAdmin || role === 'doctor' || role === 'receptionist',
    revenue: isAdmin || role === 'store_manager',
    pending: isAdmin || role === 'receptionist' || role === 'store_manager',
    orders: isAdmin || role === 'store_manager',
    lowStock: isAdmin || role === 'store_manager',
    recentAppts: isAdmin || role === 'doctor',
  }

  return (
    <div>
      {/* Step 33: heading + tabs in ONE header row on desktop, no wrap — the
          tabs sit on the right of the heading and WRAP into 2 lines inside
          that right-hand area. No horizontal scrolling: the scroll container
          from Step 32 is gone. Step 37d: below sm the header stacks — the
          heading is on top and the tabs flow full-width underneath.
          Step 37e: the side-by-side breakpoint moved from sm to lg — at
          tablet widths (640–1024px) the tabs squeezed into a tall narrow
          column beside the heading and left a big empty space under it, so
          below lg the header still stacks like mobile. Step 37g: a hamburger
          button sits in the same line as the heading (left of the title) and
          hides/shows all tabs on PC and mobile — when hidden the content
          below moves up to fill the space; the choice is saved in
          localStorage ('clinic-admin-tabs-open'). Step 37g revision: on mobile
          the hamburger sits on the RIGHT of the title (same line, far right
          end), on desktop (lg+) it stays on the LEFT as before — done with
          order classes + justify-between below lg. Step 37g revision 2: the
          hamburger is MOBILE-ONLY now (lg:hidden on the button) because it
          looked bad on PC — on desktop the tabs are always visible (the tabs
          container uses 'hidden ... lg:flex' when closed, so a closed state
          on mobile never hides the tabs on PC). */}
      <div className="flex flex-col items-stretch gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
        <div className="flex min-w-0 shrink-0 items-center justify-between gap-2 lg:justify-start">
          <button type="button" onClick={toggleTabs} aria-expanded={tabsOpen} aria-label={tabsOpen ? 'Tabs chhupao' : 'Tabs dikhao'} title={tabsOpen ? 'Tabs chhupao' : 'Tabs dikhao'} className="order-2 shrink-0 rounded-lg border border-slate-200 bg-white p-2.5 text-slate-700 hover:bg-slate-50 lg:order-1 lg:hidden">
            {tabsOpen ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="5" y1="5" x2="19" y2="19" /><line x1="19" y1="5" x2="5" y2="19" /></svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="4" y1="7" x2="20" y2="7" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="17" x2="20" y2="17" /></svg>
            )}
          </button>
          <div className="order-1 min-w-0 lg:order-2">
            <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{role === 'doctor' ? t('admin.titleDoctor') : role === 'receptionist' ? t('admin.titleReceptionist') : role === 'store_manager' ? t('admin.titleStoreManager') : t('admin.title')}</h1>
            <p className="mt-1 text-sm text-slate-500">{t('admin.sub')}</p>
          </div>
        </div>

        <div className={tabsOpen ? 'flex min-w-0 flex-1 flex-wrap gap-1.5 lg:justify-end' : 'hidden min-w-0 flex-1 flex-wrap gap-1.5 lg:flex lg:justify-end'}>
          {visibleTabs.map(tb => (
            <button key={tb} onClick={() => setTab(tb)}
              className={tab === tb ? 'btn-primary whitespace-nowrap !px-2.5 !py-1 !text-xs' : 'btn-outline whitespace-nowrap !px-2.5 !py-1 !text-xs'}>
              {tb === 'dashboard' ? 'Dashboard' : tb === 'audit' ? 'Audit Log' : tb === 'access' ? 'Role Access' : tb.charAt(0).toUpperCase() + tb.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {role === 'doctor' && !myDoctorId && (
        <p className="msg-err mt-4">Your account is not linked to a doctor profile yet, so no appointments are shown. Ask the admin to link it in Admin → Role Access → Link doctor account.</p>
      )}

      {msg && <p className={`mt-4 ${isErr ? 'msg-err' : 'msg-ok'}`}>{msg}</p>}

      {tab === 'dashboard' && (
        <div className="mt-6 space-y-4">
          {/* Sub-header: date + quick actions */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-slate-500">{todayLabel}</p>
            <div className="flex flex-wrap gap-2">
              {visibleTabs.includes('appointments') && <button onClick={() => setTab('appointments')} className="btn-primary !px-3 !py-1.5 !text-xs">{t('admin.quickNewAppt')}</button>}
              {visibleTabs.includes('products') && <button onClick={() => setTab('products')} className="btn-outline !px-3 !py-1.5 !text-xs">{t('admin.quickAddProduct')}</button>}
              {visibleTabs.includes('reports') && <button onClick={() => setTab('reports')} className="btn-outline !px-3 !py-1.5 !text-xs">{t('admin.quickViewReports')}</button>}
            </div>
          </div>

          {/* KPI row */}
          <div className="grid grid-cols-2 gap-4 min-[480px]:grid-cols-3 xl:grid-cols-6">
            {showCard.bookings && (
              <div className="card !p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('admin.kpiTodayAppts')}</p>
                  <span className="hidden h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700 sm:flex">{IconCalendar}</span>
                </div>
                <p className="mt-2 text-xl font-bold text-slate-900 sm:text-2xl">{todayBookings}</p>
                <p className="mt-1 text-xs text-slate-500">{todayAppts.length} {t('admin.total')} · {todayCompleted} {t('admin.completed')}</p>
              </div>
            )}
            {showCard.revenue && (
              <div className="card !p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('admin.kpiRevToday')}</p>
                  <span className="hidden h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700 sm:flex">{IconCard}</span>
                </div>
                <p className="mt-2 text-xl font-bold text-slate-900 sm:text-2xl">Rs. {revToday.toLocaleString()}</p>
                <p className="mt-1 text-xs text-slate-500">{t('admin.paidOrdersToday')}</p>
              </div>
            )}
            {showCard.revenue && (
              <div className="card !p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('admin.kpiRevMonth')}</p>
                  <span className="hidden h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700 sm:flex">{IconCard}</span>
                </div>
                <p className="mt-2 text-xl font-bold text-slate-900 sm:text-2xl">Rs. {revMonth.toLocaleString()}</p>
                <p className="mt-1 text-xs text-slate-500">{lang === 'ru' ? `${formatMonth(month)} ke ${t('admin.paidOrders')}` : `${t('admin.paidOrders')} in ${formatMonth(month)}`}</p>
              </div>
            )}
            {showCard.pending && (
              <div className="card !p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('admin.pending')}</p>
                  <span className="hidden h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 sm:flex">{IconAlert}</span>
                </div>
                <p className="mt-2 text-xl font-bold text-amber-600 sm:text-2xl">{pendingOrders}</p>
                <p className="mt-1 text-xs text-slate-500">{t('admin.awaitingVerification')}</p>
              </div>
            )}
            {showCard.bookings && (
              <div className="card !p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('admin.kpiPatients')}</p>
                  <span className="hidden h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700 sm:flex">{IconUsers}</span>
                </div>
                <p className="mt-2 text-xl font-bold text-slate-900 sm:text-2xl">{totalPatients}</p>
                <p className="mt-1 text-xs text-slate-500">{t('admin.registeredPatients')}</p>
              </div>
            )}
            {showCard.lowStock && (
              <div className="card !p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('admin.kpiLowStock')}</p>
                  <span className="hidden h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 sm:flex">{IconPackage}</span>
                </div>
                <p className={`mt-2 text-xl font-bold sm:text-2xl ${lowStock.length > 0 ? 'text-amber-600' : 'text-slate-900'}`}>{lowStock.length}</p>
                <p className="mt-1 text-xs text-slate-500">{t('admin.lowStockSub')}</p>
              </div>
            )}
          </div>

          {/* Charts row */}
          <div className="grid gap-4 lg:grid-cols-3">
            {showCard.revenue && (
              <div className="card !p-5">
                <h2 className="font-bold text-slate-900">{t('admin.chartRevenue')}</h2>
                <p className="mt-0.5 text-xs text-slate-500">{t('admin.chartRevSub')}</p>
                {revByDay.every(v => v === 0) ? (
                  <p className="mt-6 text-sm text-slate-500">{t('admin.noPaidOrders7')}</p>
                ) : (
                  <div className="mt-4">
                    <div className="flex h-32 items-end gap-2 border-b-2 border-slate-200 pb-1">
                      {last7Days.map((day, i) => (
                        <div key={day} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${day}: Rs. ${revByDay[i].toLocaleString()}`}>
                          <span className="text-[11px] font-semibold text-slate-500">{revByDay[i] > 0 ? revByDay[i].toLocaleString() : ''}</span>
                          <div className="w-full max-w-10 rounded-t-md bg-teal-600" style={{ height: `${Math.max((revByDay[i] / maxRev) * 100, revByDay[i] > 0 ? 4 : 0)}%` }} />
                        </div>
                      ))}
                    </div>
                    <div className="mt-1 flex gap-2">
                      {last7Days.map((day) => (
                        <span key={day} className="flex-1 text-center text-[11px] text-slate-400">{dayShort(day)}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {(showCard.bookings || showCard.recentAppts) && (
              <div className="card !p-5">
                <h2 className="font-bold text-slate-900">{t('admin.chartAppts')}</h2>
                <p className="mt-0.5 text-xs text-slate-500">{appt7Booked} {t('admin.booked')} · {appt7Completed} {t('admin.completed')} · {appt7Cancelled} {t('admin.cancelled')}</p>
                {apptByDay.every(v => v === 0) ? (
                  <p className="mt-6 text-sm text-slate-500">{t('admin.noAppts7')}</p>
                ) : (
                  <div className="mt-4">
                    <div className="flex h-32 items-end gap-2 border-b-2 border-slate-200 pb-1">
                      {last7Days.map((day, i) => (
                        <div key={day} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${day}: ${apptByDay[i]} appointment(s)`}>
                          <span className="text-[11px] font-semibold text-slate-500">{apptByDay[i] > 0 ? apptByDay[i] : ''}</span>
                          <div className="w-full max-w-10 rounded-t-md bg-teal-600" style={{ height: `${Math.max((apptByDay[i] / maxAppt) * 100, apptByDay[i] > 0 ? 4 : 0)}%` }} />
                        </div>
                      ))}
                    </div>
                    <div className="mt-1 flex gap-2">
                      {last7Days.map((day) => (
                        <span key={day} className="flex-1 text-center text-[11px] text-slate-400">{dayShort(day)}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {showCard.orders && (
              <div className="card !p-5">
                <h2 className="font-bold text-slate-900">{t('admin.ordersByStatus')}</h2>
                <p className="mt-0.5 text-xs text-slate-500">{totalScopedOrders} {t('admin.ordersTotal')}</p>
                {ordersByStatus.length === 0 ? (
                  <p className="mt-6 text-sm text-slate-500">{t('admin.noOrdersYet')}</p>
                ) : (
                  <div className="mt-4 flex flex-wrap items-center gap-5">
                    <svg width="140" height="140" viewBox="0 0 140 140" className="shrink-0 -rotate-90">
                      <circle cx="70" cy="70" r={DONUT_R} fill="none" stroke="#f1f5f9" strokeWidth="18" />
                      {donutSegments.map(seg => (
                        <circle key={seg.status} cx="70" cy="70" r={DONUT_R} fill="none" stroke={STATUS_COLORS[seg.status] || '#94a3b8'} strokeWidth="18" strokeDasharray={seg.dash} strokeDashoffset={seg.offset} />
                      ))}
                      <text x="70" y="66" textAnchor="middle" transform="rotate(90 70 70)" className="fill-slate-900" fontSize="20" fontWeight="700">{totalScopedOrders}</text>
                      <text x="70" y="84" textAnchor="middle" transform="rotate(90 70 70)" className="fill-slate-400" fontSize="11">{t('admin.orders')}</text>
                    </svg>
                    <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
                      {ordersByStatus.map(x => (
                        <li key={x.status} className="flex items-center gap-2 text-slate-700">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: STATUS_COLORS[x.status] || '#94a3b8' }} />
                          <span>{formatStatus(x.status)}</span>
                          <span className="ml-auto font-semibold text-slate-900">{x.count}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Lower row: today's appointments + needs attention */}
          <div className="grid gap-4 lg:grid-cols-2">
            {(showCard.bookings || showCard.recentAppts) && (
              <div className="card !p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-bold text-slate-900">{t('admin.todayAppts')}</h2>
                  {visibleTabs.includes('appointments') && <button onClick={() => setTab('appointments')} className="btn-outline !px-3 !py-1.5 !text-xs">{t('admin.viewAll')}</button>}
                </div>
                {todayAppts.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">{t('admin.noApptsToday')}</p>
                ) : (
                  <div className="mt-3 divide-y divide-slate-100">
                    {todayAppts.slice(0, 6).map(a => (
                      <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm first:pt-0 last:pb-0">
                        <span className="text-slate-700">
                          <span className="font-semibold text-slate-900">{slotTime(a)}</span>
                          {' · '}{nameOf(a.patient_id, users)}
                          {' · '}{nameOf(a.doctor_id, doctors)}
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="badge-slate">{a.type === 'online' ? 'Online' : 'Clinic Visit'}</span>
                          <span className={statusBadge(a.status)}>{formatStatus(a.status)}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            {(showCard.lowStock || showCard.pending) && (
              <div className="card !p-5">
                <h2 className="font-bold text-slate-900">{t('admin.needsAttention')}</h2>
                {lowStock.length === 0 && pendingPayOrders.length === 0 && (
                  <p className="mt-4 text-sm text-slate-500">{t('admin.nothingAttention')}</p>
                )}
                {showCard.lowStock && lowStock.length > 0 && (
                  <div className="mt-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('admin.lowStockTitle')}</p>
                    <div className="divide-y divide-slate-100">
                      {lowStock.slice(0, 5).map(p => (
                        <div key={p.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                          <span className="text-slate-700">{p.name}</span>
                          <span className="flex items-center gap-2">
                            <span className="badge-amber">Stock: {p.stock}</span>
                            {visibleTabs.includes('inventory') && <button onClick={() => setTab('inventory')} className="btn-outline !px-3 !py-1 !text-xs">Inventory</button>}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {showCard.pending && pendingPayOrders.length > 0 && (
                  <div className="mt-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('admin.paymentsToVerify')}</p>
                    <div className="divide-y divide-slate-100">
                      {pendingPayOrders.map(o => (
                        <div key={o.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                          <span className="text-slate-700">Rs. {o.total} · {nameOf(o.patient_id, users)}</span>
                          <span className="flex items-center gap-2">
                            <span className="badge-amber">{formatStatus(o.status)}</span>
                            {visibleTabs.includes('orders') && <button onClick={() => setTab('orders')} className="btn-outline !px-3 !py-1 !text-xs">Orders</button>}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Recent orders strip */}
          {showCard.orders && (
            <div className="card !p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-bold text-slate-900">{t('admin.recentOrders')}</h2>
                {visibleTabs.includes('orders') && <button onClick={() => setTab('orders')} className="btn-outline !px-3 !py-1.5 !text-xs">{t('admin.viewAll')}</button>}
              </div>
              {scopedOrders.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">{t('admin.noOrdersYet')}</p>
              ) : (
                <div className="mt-3 divide-y divide-slate-100">
                  {scopedOrders.slice(0, 5).map(o => (
                    <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm first:pt-0 last:pb-0">
                      <span className="text-slate-700">Rs. {o.total} · {nameOf(o.patient_id, users)} · {(o.created_at || '').slice(0, 10)}</span>
                      <span className={statusBadge(o.status)}>{formatStatus(o.status)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'appointments' && <AppointmentsTab appts={scopedAppts} users={users} doctors={doctors} branches={branches} onStatus={updateApptStatus} onDone={loadAll} logAudit={logAudit} showMsg={showMsg} canManage={isAdmin || role === 'receptionist'} lockBranchId={role === 'receptionist' ? (myBranchId || '') : ''} />}
      {tab === 'users' && <UsersTab users={users} onRole={changeRole} onDelete={(id) => deleteRow('profiles', id, 'User')} canManage={isAdmin} onOpen={(id) => setDetail({ kind: 'user', id })} />}
      {tab === 'doctors' && <DoctorsTab doctors={doctors} onDone={loadAll} logAudit={logAudit} showMsg={showMsg} canManage={isAdmin} />}
      {tab === 'directory' && isAdmin && <DirectoryTab dirDoctors={dirDoctors} referrals={referrals} onDone={loadAll} logAudit={logAudit} showMsg={showMsg} />}
      {tab === 'branches' && <BranchesTab branches={branches} onDone={loadAll} logAudit={logAudit} showMsg={showMsg} canManage={isAdmin} />}
      {tab === 'slots' && <SlotsTab slots={scopedSlots} doctors={doctors} branches={branches} onDone={loadAll} logAudit={logAudit} showMsg={showMsg} canManage={isAdmin} />}
      {tab === 'schedules' && <SchedulesTab schedules={scopedSchedules} doctors={doctors} onDone={loadAll} logAudit={logAudit} showMsg={showMsg} canManage={isAdmin} />}
      {tab === 'products' && <ProductsTab products={scopedProducts} onDone={loadAll} logAudit={logAudit} showMsg={showMsg} defaultBranchId={role === 'store_manager' ? (myBranchId || '') : ''} />}
      {tab === 'inventory' && <InventoryTab products={scopedProducts} user={user} onDone={loadAll} logAudit={logAudit} showMsg={showMsg} />}
      {tab === 'orders' && <OrdersTab orders={scopedOrders} orderItems={orderItems} users={users} payments={payments} branches={branches} onStatus={updateOrderStatus} onPaid={markPaid} onOpen={(id) => setDetail({ kind: 'order', id })} />}
      {tab === 'payments' && <PaymentsTab payments={payments} orders={scopedOrders} users={users} onVerify={verifyPayment} onOpen={(id) => setDetail({ kind: 'payment', id })} />}
      {tab === 'blog' && <BlogTab posts={blogPosts} onDone={loadAll} logAudit={logAudit} showMsg={showMsg} />}
      {tab === 'records' && <RecordsTab records={scopedRecords} users={users} doctors={doctors} onDone={loadAll} logAudit={logAudit} showMsg={showMsg} canDelete={isAdmin} lockDoctorId={role === 'doctor' ? (myDoctorId || '') : ''} onOpen={(id) => setDetail({ kind: 'record', id })} />}
      {tab === 'invoices' && <InvoicesTab invoices={invoices} onDone={loadAll} logAudit={logAudit} showMsg={showMsg} />}
      {tab === 'notifications' && <NotificationsTab notifications={notifications} users={users} onDone={loadAll} logAudit={logAudit} showMsg={showMsg} />}
      {tab === 'settings' && <SettingsTab logAudit={logAudit} showMsg={showMsg} />}
      {tab === 'reports' && <ReportsTab appts={scopedAppts} orders={scopedOrders} users={users} doctors={doctors} />}
      {tab === 'audit' && <AuditLogTab />}
      {tab === 'access' && isAdmin && <AccessTab users={users} doctors={doctors} branches={branches} onDone={loadAll} logAudit={logAudit} showMsg={showMsg} onPermsChanged={loadPermissions} />}

      {detail && (
        <DetailModal
          detail={detail}
          onClose={() => setDetail(null)}
          users={users}
          orders={scopedOrders}
          orderItems={orderItems}
          products={scopedProducts}
          payments={payments}
          appts={scopedAppts}
          doctors={doctors}
          branches={branches}
          records={scopedRecords}
        />
      )}
    </div>
  )
}

/* ---------- Detail modal (Step 26) ---------- */
// One shared modal for the Users, Orders and Payments tabs. It resolves
// its record from the arrays already loaded by the main component —
// no new Supabase queries. It only opens from a visible list row, so
// it never shows a record the role is not allowed to see.
function DetailRow({ label, children }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-slate-100 py-2.5 text-sm last:border-0">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-medium text-slate-800">{children}</span>
    </div>
  )
}

function DetailModal({ detail, onClose, users, orders, orderItems, products, payments, appts, doctors, branches, records }) {
  const [printMsg, setPrintMsg] = useState('')
  const { t } = useLang() // Step 38i: modal titles + Close/Print labels
  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const badge = (s) => (s === 'booked' || s === 'completed' || s === 'paid' || s === 'delivered' || s === 'verified') ? 'badge-green' : (s === 'pending_payment' || s === 'pending') ? 'badge-amber' : 'badge-slate'
  const fmtDT = (ts) => (ts ? ts.slice(0, 10) + ' ' + ts.slice(11, 16) : '—')
  const nameOf = (id, list) => (list.find(x => x.id === id)?.full_name || list.find(x => x.id === id)?.name || (id || '').slice(0, 8))
  const branchName = (id) => (!id ? 'All branches' : (branches.find(b => b.id === id)?.name || '—'))
  const mono = 'rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs break-all'

  let title = ''
  let body = null

  if (detail.kind === 'user') {
    const u = users.find(x => x.id === detail.id)
    title = t('admin.modalUser')
    if (!u) {
      body = <p className="text-sm text-slate-500">User not found.</p>
    } else {
      const uAppts = appts.filter(a => a.patient_id === u.id)
      const uOrders = orders.filter(o => o.patient_id === u.id)
      const uSpent = uOrders.reduce((s, o) => s + Number(o.total || 0), 0)
      const uRecords = records.filter(r => r.patient_id === u.id)
      body = (
        <div>
          <DetailRow label="Full name">{u.full_name || '—'}</DetailRow>
          <DetailRow label="Email">{u.email || '—'}</DetailRow>
          <DetailRow label="Phone">{u.phone || '—'}</DetailRow>
          <DetailRow label="Address">{u.address || '—'}</DetailRow>
          <DetailRow label="Role"><span className="badge-slate">{formatStatus(u.role || 'patient')}</span></DetailRow>
          <DetailRow label="Branch">{branchName(u.branch_id)}</DetailRow>
          <DetailRow label="Profile ID"><span className={mono}>{u.id}</span></DetailRow>
          <DetailRow label="Account created">{fmtDT(u.created_at)}</DetailRow>
          <h3 className="mt-4 font-bold text-slate-900">Activity</h3>
          <DetailRow label="Appointments">{uAppts.length} total · {uAppts.filter(a => a.status === 'booked').length} booked · {uAppts.filter(a => a.status === 'completed').length} completed · {uAppts.filter(a => a.status === 'cancelled').length} cancelled</DetailRow>
          <DetailRow label="Orders">{uOrders.length} order(s) · Total spent Rs. {uSpent}</DetailRow>
          <DetailRow label="Patient records">{uRecords.length}</DetailRow>
        </div>
      )
    }
  } else if (detail.kind === 'order') {
    const o = orders.find(x => x.id === detail.id)
    title = t('admin.modalOrder')
    if (!o) {
      body = <p className="text-sm text-slate-500">Order not found.</p>
    } else {
      const patient = users.find(x => x.id === o.patient_id)
      const items = orderItems.filter(i => i.order_id === o.id)
      const lines = items.map(i => {
        const p = products.find(x => x.id === i.product_id)
        return { ...i, name: p ? p.name : null, lineTotal: Number(i.quantity || 0) * Number(i.price || 0) }
      })
      const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0)
      const oPayments = payments.filter(p => p.order_id === o.id)
      body = (
        <div>
          <DetailRow label="Order ID"><span className={mono}>{o.id}</span></DetailRow>
          <DetailRow label="Patient">{patient ? `${patient.full_name || '—'} · ${patient.phone || '—'}` : (o.patient_id || '').slice(0, 8)}</DetailRow>
          <DetailRow label="Email">{patient?.email || '—'}</DetailRow>
          <DetailRow label="Delivery address">{o.address || patient?.address || '—'}</DetailRow>
          <DetailRow label="Total">Rs. {o.total}</DetailRow>
          <DetailRow label="Status"><span className={badge(o.status)}>{formatStatus(o.status)}</span></DetailRow>
          <DetailRow label="Branch">{branchName(o.branch_id)}</DetailRow>
          <DetailRow label="Created">{fmtDT(o.created_at)}</DetailRow>
          <h3 className="mt-4 font-bold text-slate-900">Items ({items.length})</h3>
          {lines.length === 0 ? (
            <p className="py-2 text-sm text-slate-500">No items on this order.</p>
          ) : (
            <div>
              {lines.map(l => (
                <div key={l.id} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-2 text-sm last:border-0">
                  <span className="text-slate-700">{l.name || <span className={mono}>{(l.product_id || '').slice(0, 8)}… (product deleted)</span>} · {l.quantity} × Rs. {l.price}</span>
                  <span className="font-medium text-slate-800">Rs. {l.lineTotal}</span>
                </div>
              ))}
              <DetailRow label="Items subtotal">Rs. {subtotal}</DetailRow>
              {subtotal !== Number(o.total || 0) && (
                <p className="py-1 text-xs text-amber-600">Note: items subtotal (Rs. {subtotal}) differs from the order total (Rs. {o.total}).</p>
              )}
            </div>
          )}
          <h3 className="mt-4 font-bold text-slate-900">Payments ({oPayments.length})</h3>
          {oPayments.length === 0 ? (
            <p className="py-2 text-sm text-slate-500">No payment recorded for this order yet.</p>
          ) : (
            oPayments.map(p => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm last:border-0">
                <span className="text-slate-700">{formatMethod(p.method)} · {p.transaction_id || '—'} · Rs. {p.amount}</span>
                <span className={badge(p.status)}>{formatStatus(p.status)}</span>
              </div>
            ))
          )}
          <button
            onClick={() => {
              const ok = openReceipt(o, {
                patient,
                items: lines,
                payment: oPayments[0] || null,
                branch: branches.find(b => b.id === o.branch_id) || null,
              })
              setPrintMsg(ok ? '' : 'Popup blocked — please allow popups for this site and try again.')
            }}
            className="btn-primary mt-5 w-full"
          >
            {t('admin.printReceipt')}
          </button>
          {printMsg && <p className="msg-err mt-3">{printMsg}</p>}
        </div>
      )
    }
  } else if (detail.kind === 'payment') {
    const p = payments.find(x => x.id === detail.id)
    title = t('admin.modalPayment')
    if (!p) {
      body = <p className="text-sm text-slate-500">Payment not found.</p>
    } else {
      const o = orders.find(x => x.id === p.order_id)
      const a = p.appointment_id ? appts.find(x => x.id === p.appointment_id) : null
      body = (
        <div>
          <DetailRow label="Payment ID"><span className={mono}>{p.id}</span></DetailRow>
          <DetailRow label="Method">{formatMethod(p.method)}</DetailRow>
          <DetailRow label="Transaction ID">{p.transaction_id ? <span className={mono}>{p.transaction_id}</span> : '—'}</DetailRow>
          <DetailRow label="Amount">Rs. {p.amount}</DetailRow>
          <DetailRow label="Status"><span className={badge(p.status)}>{formatStatus(p.status)}</span></DetailRow>
          <DetailRow label="Created">{fmtDT(p.created_at)}</DetailRow>
          <h3 className="mt-4 font-bold text-slate-900">Linked order</h3>
          {o ? (
            <div>
              <DetailRow label="Order ID"><span className={mono}>{o.id}</span></DetailRow>
              <DetailRow label="Patient">{nameOf(o.patient_id, users)}</DetailRow>
              <DetailRow label="Order total">Rs. {o.total}</DetailRow>
              <DetailRow label="Order status"><span className={badge(o.status)}>{formatStatus(o.status)}</span></DetailRow>
            </div>
          ) : (
            <p className="py-2 text-sm text-slate-500">No order linked to this payment.</p>
          )}
          <h3 className="mt-4 font-bold text-slate-900">Linked appointment</h3>
          {a ? (
            <div>
              <DetailRow label="Date">{a.appointment_date} · {a.type === 'online' ? 'Online' : 'Clinic Visit'}</DetailRow>
              <DetailRow label="Patient">{nameOf(a.patient_id, users)}</DetailRow>
              <DetailRow label="Doctor">{nameOf(a.doctor_id, doctors)}</DetailRow>
              <DetailRow label="Status"><span className={badge(a.status)}>{formatStatus(a.status)}</span></DetailRow>
            </div>
          ) : (
            <p className="py-2 text-sm text-slate-500">No appointment linked to this payment.</p>
          )}
          <button
            onClick={() => {
              const patient = o ? users.find(x => x.id === o.patient_id) || null : null
              const ok = openInvoice(p, {
                order: o || null,
                patient,
                branch: o ? branches.find(b => b.id === o.branch_id) || null : null,
              })
              setPrintMsg(ok ? '' : 'Popup blocked — please allow popups for this site and try again.')
            }}
            className="btn-primary mt-5 w-full"
          >
            {t('admin.printInvoice')}
          </button>
          {printMsg && <p className="msg-err mt-3">{printMsg}</p>}
        </div>
      )
    }
  } else if (detail.kind === 'record') {
    const r = records.find(x => x.id === detail.id)
    title = t('admin.modalRecord')
    if (!r) {
      body = <p className="text-sm text-slate-500">Record not found.</p>
    } else {
      const patient = users.find(x => x.id === r.patient_id)
      const doctor = doctors.find(x => x.id === r.doctor_id)
      const meds = Array.isArray(r.medicines) ? r.medicines.filter(m => m && (m.name || '').trim()) : []
      body = (
        <div>
          <DetailRow label="Title">{r.title}</DetailRow>
          <DetailRow label="Type"><span className={r.type === 'prescription' ? 'badge-green' : 'badge-slate'}>{formatStatus(r.type)}</span></DetailRow>
          <DetailRow label="Patient">{patient ? `${patient.full_name || '—'} · ${patient.phone || '—'}` : (r.patient_id || '').slice(0, 8)}</DetailRow>
          <DetailRow label="Email">{patient?.email || '—'}</DetailRow>
          <DetailRow label="Doctor">{doctor ? `${doctor.name}${doctor.specialties ? ' — ' + doctor.specialties : ''}` : '—'}</DetailRow>
          <DetailRow label="Created">{fmtDT(r.created_at)}</DetailRow>
          <DetailRow label="Record ID"><span className={mono}>{r.id}</span></DetailRow>
          <h3 className="mt-4 font-bold text-slate-900">Medicines ({meds.length})</h3>
          {meds.length === 0 ? (
            <p className="py-2 text-sm text-slate-500">No medicines listed on this record.</p>
          ) : (
            <div>
              {meds.map((m, i) => (
                <div key={i} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-2 text-sm last:border-0">
                  <span className="text-slate-700">{i + 1}. {m.name}</span>
                  <span className="font-medium text-slate-800">{[m.dose, m.duration].filter(Boolean).join(' · ') || '—'}</span>
                </div>
              ))}
            </div>
          )}
          {r.content && (
            <div>
              <h3 className="mt-4 font-bold text-slate-900">Notes</h3>
              <p className="whitespace-pre-line py-2 text-sm text-slate-700">{r.content}</p>
            </div>
          )}
          {r.file_url && (
            <div>
              <h3 className="mt-4 font-bold text-slate-900">Attached file</h3>
              <p className="py-2 text-sm"><a href={r.file_url} target="_blank" rel="noreferrer" className="font-semibold text-teal-700 hover:underline">Open attached file</a></p>
            </div>
          )}
          <button
            onClick={() => {
              const ok = openRecord(r, {
                patient: patient || null,
                doctor: doctor || null,
                branch: branches[0] || null,
              })
              setPrintMsg(ok ? '' : 'Popup blocked — please allow popups for this site and try again.')
            }}
            className="btn-primary mt-5 w-full"
          >
            {t('admin.printRecord')}
          </button>
          {printMsg && <p className="msg-err mt-3">{printMsg}</p>}
        </div>
      )
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={onClose}>
      <div className="card max-h-[85vh] w-full max-w-lg overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-xl font-bold text-slate-900">{title}</h2>
          <button onClick={onClose} aria-label={t('admin.close')} className="btn-outline !px-3 !py-1.5">✕</button>
        </div>
        <div className="mt-4">{body}</div>
        <button onClick={onClose} className="btn-primary mt-5 w-full">{t('admin.close')}</button>
      </div>
    </div>
  )
}

/* ---------- Appointments ---------- */
// canManage=false (doctor): no create form — only Complete / Cancel
// and the meeting-link field. Receptionist and admin get the full form.
// lockBranchId (receptionist): the branch select is hidden and new
// appointments are always created in the receptionist's own branch.
function AppointmentsTab({ appts, users, doctors, branches, onStatus, onDone, logAudit, showMsg, canManage = true, lockBranchId = '' }) {
  const [statusF, setStatusF] = useState('')
  const [dateF, setDateF] = useState('')
  const [patientId, setPatientId] = useState('')
  const [doctorId, setDoctorId] = useState('')
  const [branchId, setBranchId] = useState(lockBranchId)
  const [date, setDate] = useState('')
  const [slotId, setSlotId] = useState('')
  const [apptType, setApptType] = useState('physical')
  const [meetingLink, setMeetingLink] = useState('')
  const [linkMap, setLinkMap] = useState({})
  const [freeSlots, setFreeSlots] = useState([])

  useEffect(() => { if (lockBranchId) setBranchId(lockBranchId) }, [lockBranchId])

  async function loadFreeSlots() {
    if (!doctorId || !date) return
    const { data } = await supabase.from('slots').select('*').eq('doctor_id', doctorId).eq('slot_date', date).eq('is_booked', false).order('start_time')
    setFreeSlots(data || [])
  }
  useEffect(() => { loadFreeSlots() }, [doctorId, date])

  async function createAppt(e) {
    e.preventDefault()
    if (!patientId || !doctorId || !slotId) { showMsg('Patient, doctor and slot are required', true); return }
    const { data, error } = await supabase.from('appointments').insert({
      patient_id: patientId, doctor_id: doctorId, branch_id: (lockBranchId || branchId) || null,
      slot_id: slotId, type: apptType, appointment_date: date, status: 'booked',
      meeting_link: meetingLink.trim() || null,
    }).select().single()
    if (error) { showMsg(error.message, true); return }
    await supabase.from('slots').update({ is_booked: true }).eq('id', slotId)
    await logAudit('create_appointment', 'appointments', data.id)
    showMsg('Appointment created')
    setSlotId('')
    onDone()
  }

  async function saveLink(a) {
    const link = (linkMap[a.id] ?? a.meeting_link ?? '').trim()
    const { error } = await supabase.from('appointments').update({ meeting_link: link || null }).eq('id', a.id)
    if (error) { showMsg(error.message, true); return }
    await logAudit('set_meeting_link', 'appointments', a.id)
    showMsg('Meeting link saved')
    onDone()
  }

  const filtered = appts.filter(a =>
    (!statusF || a.status === statusF) && (!dateF || a.appointment_date === dateF))
  const nameOf = (id, list) => (list.find(x => x.id === id)?.full_name || list.find(x => x.id === id)?.name || (id || '').slice(0, 8))

  return (
    <div className="mt-6">
      {canManage && (<form onSubmit={createAppt} className="card space-y-3">
        <h2 className="font-bold text-slate-900">Create appointment</h2>
        <div className="grid gap-3 min-[480px]:grid-cols-2">
          <div><label className="label">Patient</label>
            <select className="input" value={patientId} onChange={e => setPatientId(e.target.value)} required>
              <option value="">Select patient</option>
              {users.filter(u => u.role === 'patient').map(u => <option key={u.id} value={u.id}>{u.full_name || u.id.slice(0, 8)} — {u.phone || ''}</option>)}
            </select></div>
          <div><label className="label">Doctor</label>
            <select className="input" value={doctorId} onChange={e => setDoctorId(e.target.value)} required>
              <option value="">Select doctor</option>
              {doctors.map(d => <option key={d.id} value={d.id}>{d.name} — {d.specialties || ''}</option>)}
            </select></div>
          <div><label className="label">Branch</label>
            {lockBranchId ? (
              <p className="input !bg-slate-50">{branches.find(b => b.id === lockBranchId)?.name || 'Your branch'}</p>
            ) : (
              <select className="input" value={branchId} onChange={e => setBranchId(e.target.value)}>
                <option value="">Select branch</option>
                {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            )}</div>
          <div><label className="label">Date</label>
            <input type="date" className="input" value={date} onChange={e => setDate(e.target.value)} required /></div>
          <div><label className="label">Type</label>
            <select className="input" value={apptType} onChange={e => setApptType(e.target.value)}>
              <option value="physical">Physical (clinic visit)</option>
              <option value="online">Online</option>
            </select></div>
          <div><label className="label">Meeting link (for online)</label>
            <input className="input" placeholder="https://meet.google.com/xxx-yyyy-zzz" value={meetingLink} onChange={e => setMeetingLink(e.target.value)} />
            <p className="mt-1 text-xs text-slate-400">Paste the Meet / Zoom link here. Auto link generation is not set up — the link is added manually.</p></div>
          <div><label className="label">Free slot</label>
            <select className="input" value={slotId} onChange={e => setSlotId(e.target.value)} required>
              <option value="">Select slot</option>
              {freeSlots.map(s => <option key={s.id} value={s.id}>{s.start_time?.slice(0, 5)} – {s.end_time?.slice(0, 5)}</option>)}
            </select></div>
        </div>
        <button className="btn-primary">Create appointment</button>
      </form>)}

      <div className="mt-6 flex flex-wrap gap-3">
        <select className="input !w-auto" value={statusF} onChange={e => setStatusF(e.target.value)}>
          <option value="">All statuses</option>
          <option value="booked">Booked</option><option value="cancelled">Cancelled</option><option value="completed">Completed</option>
        </select>
        <input type="date" className="input !w-auto" value={dateF} onChange={e => setDateF(e.target.value)} />
      </div>
      <div className="card mt-3 !p-0 overflow-hidden">
        {filtered.length === 0 && <p className="p-5 text-sm text-slate-500">No appointments.</p>}
        {filtered.map(a => (
          <div key={a.id} className="border-b border-slate-100 px-5 py-3 text-sm last:border-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-700">📅 {a.appointment_date} · {nameOf(a.patient_id, users)} · {nameOf(a.doctor_id, doctors)} · {a.type === 'online' ? 'Online' : 'Clinic Visit'}</span>
              <span className="flex items-center gap-2">
                <span className={a.status === 'booked' ? 'badge-green' : 'badge-slate'}>{formatStatus(a.status)}</span>
                {a.status === 'booked' && <button onClick={() => onStatus(a, 'completed')} className="btn-outline !px-3 !py-1.5 !text-xs">Complete</button>}
                {a.status === 'booked' && <button onClick={() => onStatus(a, 'cancelled')} className="btn-danger !px-3 !py-1.5 !text-xs">Cancel</button>}
              </span>
            </div>
            {a.type === 'online' && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input className="input !w-72 !py-1.5" placeholder="Meeting link (Meet / Zoom URL)"
                  value={linkMap[a.id] ?? a.meeting_link ?? ''} onChange={e => setLinkMap({ ...linkMap, [a.id]: e.target.value })} />
                <button onClick={() => saveLink(a)} className="btn-outline !px-3 !py-1.5 !text-xs">Save link</button>
                {a.meeting_link && <a href={a.meeting_link} target="_blank" rel="noreferrer" className="text-xs font-semibold text-teal-700 hover:underline">Open link</a>}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Users ---------- */
// canManage=false (receptionist): read-only — role is shown as text,
// no role change, no delete.
function UsersTab({ users, onRole, onDelete, canManage = true, onOpen }) {
  const [q, setQ] = useState('')
  const filtered = users.filter(u =>
    (u.full_name || '').toLowerCase().includes(q.toLowerCase()) ||
    (u.email || '').toLowerCase().includes(q.toLowerCase()) ||
    (u.phone || '').includes(q) || (u.id || '').includes(q))
  return (
    <div className="mt-6">
      <p className="card text-sm text-slate-500">
        Roles are set here. To add a new user, create their account via Signup first, then set the role here.
        Deleting here removes only the profile row — delete the Auth user in Supabase Authentication &gt; Users as well.
        Click a row to see the full user details.
      </p>
      <input className="input mt-4" placeholder="Search by name, email, phone or ID" value={q} onChange={e => setQ(e.target.value)} />
      <div className="card mt-3 !p-0 overflow-hidden">
        {filtered.length === 0 && <p className="p-5 text-sm text-slate-500">No users found.</p>}
        {filtered.map(u => (
          <div key={u.id} onClick={() => onOpen && onOpen(u.id)} onKeyDown={e => { if (e.key === 'Enter' && onOpen) onOpen(u.id) }} tabIndex={0} className="flex cursor-pointer flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-sm last:border-0 hover:bg-slate-50">
            <span className="min-w-0">
              <span className="block font-medium text-slate-900">{u.full_name || '—'}</span>
              <span className="block truncate text-xs text-slate-500">{u.email || '—'} · {u.phone || '—'}</span>
            </span>
            <span className="flex items-center gap-2">
              {canManage ? (
                <select className="input !w-auto !py-1.5" value={u.role || 'patient'} onClick={e => e.stopPropagation()} onChange={e => onRole(u, e.target.value)}>
                  {ROLES.map(r => <option key={r} value={r}>{formatStatus(r)}</option>)}
                </select>
              ) : (
                <span className="badge-slate">{formatStatus(u.role || 'patient')}</span>
              )}
              <button className="btn-outline !px-3 !py-1.5 !text-xs">View details</button>
              {canManage && <button onClick={e => { e.stopPropagation(); onDelete(u.id) }} className="btn-danger !px-3 !py-1.5 !text-xs">Delete</button>}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Doctors ---------- */
// canManage=false (receptionist): list only — no add/edit form, no delete.
function DoctorsTab({ doctors, onDone, logAudit, showMsg, canManage = true }) {
  const [form, setForm] = useState({ id: '', name: '', specialties: '', bio: '' })
  async function save(e) {
    e.preventDefault()
    if (form.id) {
      const { error } = await supabase.from('doctors').update({ name: form.name, specialties: form.specialties, bio: form.bio }).eq('id', form.id)
      if (error) { showMsg(error.message, true); return }
      await logAudit('update_doctor', 'doctors', form.id)
    } else {
      const { data, error } = await supabase.from('doctors').insert({ name: form.name, specialties: form.specialties, bio: form.bio }).select().single()
      if (error) { showMsg(error.message, true); return }
      await logAudit('create_doctor', 'doctors', data.id)
    }
    setForm({ id: '', name: '', specialties: '', bio: '' })
    showMsg('Doctor saved')
    onDone()
  }
  async function del(id) {
    if (!window.confirm('Are you sure you want to delete this?')) return
    const { error } = await supabase.from('doctors').delete().eq('id', id)
    if (error) { showMsg(error.message, true); return }
    await logAudit('delete', 'doctors', id)
    showMsg('Doctor deleted')
    onDone()
  }
  return (
    <div className="mt-6">
      {canManage && (<form onSubmit={save} className="card space-y-3">
        <h2 className="font-bold text-slate-900">{form.id ? 'Edit doctor' : 'Add doctor'}</h2>
        <input className="input" placeholder="Name, e.g. Dr. Ahmed Khan" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />
        <input className="input" placeholder="Specialties, e.g. General Medicine" value={form.specialties} onChange={e => setForm({ ...form, specialties: e.target.value })} />
        <input className="input" placeholder="Bio" value={form.bio} onChange={e => setForm({ ...form, bio: e.target.value })} />
        <div className="flex gap-2">
          <button className="btn-primary">{form.id ? 'Save changes' : 'Add doctor'}</button>
          {form.id && <button type="button" className="btn-outline" onClick={() => setForm({ id: '', name: '', specialties: '', bio: '' })}>Cancel</button>}
        </div>
      </form>)}
      <div className="card mt-3 !p-0 overflow-hidden">
        {doctors.map(d => (
          <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-sm last:border-0">
            <span className="text-slate-700">{d.name} · {d.specialties || ''}</span>
            {canManage && (<span className="flex gap-2">
              <button onClick={() => setForm({ id: d.id, name: d.name || '', specialties: d.specialties || '', bio: d.bio || '' })} className="btn-outline !px-3 !py-1.5 !text-xs">Edit</button>
              <button onClick={() => del(d.id)} className="btn-danger !px-3 !py-1.5 !text-xs">Delete</button>
            </span>)}
          </div>
        ))}
      </div>
    </div>
  )
}


/* ---------- Directory (Step 9) ---------- */
// Admin only: directory_doctors CRUD (no delete — a doctor is deactivated,
// never removed, so old referral requests keep their doctor) + the
// referral_requests list with status updates.
function directorySlug(name, city) {
  // Same slug rules as the static data file (Step 2): strip leading titles,
  // lowercase, non-alphanumerics to hyphens, collapse repeats, prefix dr-.
  // NOTE: a few seeded slugs kept Brig./Asst./(R) in the name; new slugs
  // follow the brief strip list (Dr/Prof/Lt Col/Brig/Assoc/Assist/(R)).
  let s = (name || '').trim()
  let prev = ''
  while (prev !== s) {
    prev = s
    s = s.replace(/^(dr\.?|prof\.?|lt\.?\s*col\.?|brig\.?|assoc\.?|assist\.?|asst\.?|\(r\))\s*/i, '')
  }
  const slugify = (x) => (x || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
  const nameSlug = slugify(s) || 'doctor'
  const citySlug = slugify(city)
  return 'dr-' + nameSlug + (citySlug ? '-' + citySlug : '')
}

function DirectoryTab({ dirDoctors, referrals, onDone, logAudit, showMsg }) {
  const emptyForm = { id: '', name: '', specialty: '', qualifications: '', hospital: '', city: '', experience_years: '', fee_pkr: '', timing: '', source_url: '' }
  const [form, setForm] = useState(emptyForm)
  // Live slug preview for a new doctor (editing keeps the existing slug —
  // changing it would break the /directory/:slug link, sitemap and llms.txt).
  const previewSlug = form.id ? '' : (form.name.trim() && form.city ? directorySlug(form.name, form.city) : '')
  const REFERRAL_STATUSES = ['pending', 'confirmed', 'completed', 'cancelled']
  const refBadge = (s) => (s === 'confirmed' || s === 'completed') ? 'badge-green' : s === 'pending' ? 'badge-amber' : 'badge-slate'

  function uniqueSlug(base, excludeId) {
    const taken = new Set((dirDoctors || []).filter(d => d.id !== excludeId).map(d => d.slug))
    if (!taken.has(base)) return base
    let n = 2
    while (taken.has(base + '-' + n)) n++
    return base + '-' + n
  }

  async function save(e) {
    e.preventDefault()
    const payload = {
      name: form.name.trim(),
      specialty: form.specialty,
      qualifications: form.qualifications.trim() || null,
      hospital: form.hospital.trim() || null,
      city: form.city,
      experience_years: form.experience_years === '' ? null : Number(form.experience_years),
      fee_pkr: form.fee_pkr === '' ? null : Number(form.fee_pkr),
      timing: form.timing.trim() || null,
      source_url: form.source_url.trim() || null,
    }
    if (form.id) {
      const { error } = await supabase.from('directory_doctors').update(payload).eq('id', form.id)
      if (error) { showMsg(error.message, true); return }
      await logAudit('update_directory_doctor', 'directory_doctors', form.id)
    } else {
      const slug = uniqueSlug(directorySlug(form.name, form.city), null)
      const { data, error } = await supabase.from('directory_doctors').insert({ ...payload, slug, is_active: true }).select().single()
      if (error) { showMsg(error.message, true); return }
      await logAudit('create_directory_doctor', 'directory_doctors', data.id)
    }
    setForm(emptyForm)
    showMsg('Directory doctor saved')
    onDone()
  }

  async function toggleActive(d) {
    const { error } = await supabase.from('directory_doctors').update({ is_active: !d.is_active }).eq('id', d.id)
    if (error) { showMsg(error.message, true); return }
    await logAudit(d.is_active ? 'deactivate_directory_doctor' : 'activate_directory_doctor', 'directory_doctors', d.id)
    showMsg(d.is_active ? 'Doctor deactivated — hidden from the directory' : 'Doctor activated')
    onDone()
  }

  async function updateReferralStatus(r, status) {
    const { error } = await supabase.from('referral_requests').update({ status }).eq('id', r.id)
    if (error) { showMsg(error.message, true); return }
    await logAudit('update_referral:' + status, 'referral_requests', r.id)
    showMsg('Referral request ' + status)
    onDone()
  }

  const editDoctor = (d) => setForm({
    id: d.id, name: d.name || '', specialty: d.specialty || '', qualifications: d.qualifications || '',
    hospital: d.hospital || '', city: d.city || '', experience_years: d.experience_years ?? '',
    fee_pkr: d.fee_pkr ?? '', timing: d.timing || '', source_url: d.source_url || '',
  })

  return (
    <div className="mt-6 space-y-6">
      {/* Directory doctors — add / edit */}
      <form onSubmit={save} className="card space-y-3">
        <h2 className="font-bold text-slate-900">{form.id ? 'Edit directory doctor' : 'Add directory doctor'}</h2>
        {form.id && <p className="text-sm text-slate-500">Slug: <span className="font-mono text-xs">{(dirDoctors || []).find(d => d.id === form.id)?.slug || ''}</span> (does not change when editing)</p>}
        {previewSlug && <p className="text-sm text-slate-500">Slug: <span className="font-mono text-xs">{previewSlug}</span></p>}
        <div className="grid gap-3 min-[480px]:grid-cols-2">
          <div><label className="label">Name</label>
            <input className="input" placeholder="Name, e.g. Dr. Ayesha Khan" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required /></div>
          <div><label className="label">Specialty</label>
            <select className="input" value={form.specialty} onChange={e => setForm({ ...form, specialty: e.target.value })} required>
              <option value="">Select specialty</option>
              {DIRECTORY_SPECIALTIES.map(s => <option key={s} value={s}>{s}</option>)}
            </select></div>
          <div><label className="label">Qualifications</label>
            <input className="input" placeholder="MBBS, FCPS" value={form.qualifications} onChange={e => setForm({ ...form, qualifications: e.target.value })} /></div>
          <div><label className="label">Hospital</label>
            <input className="input" placeholder="Hospital / clinic name" value={form.hospital} onChange={e => setForm({ ...form, hospital: e.target.value })} /></div>
          <div><label className="label">City</label>
            <select className="input" value={form.city} onChange={e => setForm({ ...form, city: e.target.value })} required>
              <option value="">Select city</option>
              {DIRECTORY_CITIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select></div>
          <div><label className="label">Experience (years)</label>
            <input type="number" min="0" className="input" placeholder="e.g. 12" value={form.experience_years} onChange={e => setForm({ ...form, experience_years: e.target.value })} /></div>
          <div><label className="label">Fee (Rs.)</label>
            <input type="number" min="0" className="input" placeholder="e.g. 2000" value={form.fee_pkr} onChange={e => setForm({ ...form, fee_pkr: e.target.value })} /></div>
          <div><label className="label">Timing</label>
            <input className="input" placeholder="e.g. Mon–Sat 05:00 PM – 09:00 PM" value={form.timing} onChange={e => setForm({ ...form, timing: e.target.value })} /></div>
        </div>
        <div><label className="label">Source URL</label>
          <input className="input" placeholder="Marham / oladoc profile link" value={form.source_url} onChange={e => setForm({ ...form, source_url: e.target.value })} /></div>
        <div className="flex gap-2">
          <button className="btn-primary">{form.id ? 'Save changes' : 'Add doctor'}</button>
          {form.id && <button type="button" className="btn-outline" onClick={() => setForm(emptyForm)}>Cancel</button>}
        </div>
      </form>

      {/* Directory doctors — list */}
      <div className="card !p-0 overflow-hidden">
        <h2 className="px-5 pt-4 font-bold text-slate-900">Directory doctors ({(dirDoctors || []).length})</h2>
        {(dirDoctors || []).length === 0 && <p className="px-5 py-4 text-sm text-slate-500">No directory doctors yet.</p>}
        {(dirDoctors || []).map(d => (
          <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-sm last:border-0">
            <span className="text-slate-700">{d.name} · {d.specialty} · {d.hospital || ''} · {d.city} · {d.fee_pkr ? 'Rs. ' + d.fee_pkr : '—'}</span>
            <span className="flex items-center gap-2">
              <span className={d.is_active ? 'badge-green' : 'badge-slate'}>{d.is_active ? 'Active' : 'Inactive'}</span>
              <button onClick={() => editDoctor(d)} className="btn-outline !px-3 !py-1.5 !text-xs">Edit</button>
              <button onClick={() => toggleActive(d)} className="btn-outline !px-3 !py-1.5 !text-xs">{d.is_active ? 'Deactivate' : 'Activate'}</button>
            </span>
          </div>
        ))}
      </div>

      {/* Referral requests */}
      <div className="card !p-0 overflow-hidden">
        <h2 className="px-5 pt-4 font-bold text-slate-900">Referral requests ({(referrals || []).length})</h2>
        {(referrals || []).length === 0 && <p className="px-5 py-4 text-sm text-slate-500">No referral requests yet.</p>}
        {(referrals || []).map(r => (
          <div key={r.id} className="border-b border-slate-100 px-5 py-3 text-sm last:border-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-700">{r.patient_name || '—'}{r.patient_phone ? ' · ' + r.patient_phone : ''} → {r.doctor_name}</span>
              <span className="flex items-center gap-2">
                <span className={refBadge(r.status)}>{formatStatus(r.status)}</span>
                <select className="input !w-auto !py-1 !px-2 !text-xs" value={r.status} onChange={e => updateReferralStatus(r, e.target.value)}>
                  {REFERRAL_STATUSES.map(s => <option key={s} value={s}>{formatStatus(s)}</option>)}
                </select>
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">{r.preferred_date || '—'}{r.preferred_time ? ' · ' + r.preferred_time : ''}{r.fee_pkr ? ' · Rs. ' + r.fee_pkr : ''} · {(r.created_at || '').slice(0, 10)}</p>
            {r.notes && <p className="mt-1 text-sm text-slate-600">{r.notes}</p>}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Branches ---------- */
// canManage=false (receptionist): list only — no add/edit form, no delete.
function BranchesTab({ branches, onDone, logAudit, showMsg, canManage = true }) {
  const [form, setForm] = useState({ id: '', name: '', address: '', phone: '', working_hours: '' })
  async function save(e) {
    e.preventDefault()
    const payload = { name: form.name, address: form.address, phone: form.phone, working_hours: form.working_hours }
    if (form.id) {
      const { error } = await supabase.from('branches').update(payload).eq('id', form.id)
      if (error) { showMsg(error.message, true); return }
      await logAudit('update_branch', 'branches', form.id)
    } else {
      const { data, error } = await supabase.from('branches').insert({ ...payload, is_active: true }).select().single()
      if (error) { showMsg(error.message, true); return }
      await logAudit('create_branch', 'branches', data.id)
    }
    setForm({ id: '', name: '', address: '', phone: '', working_hours: '' })
    showMsg('Branch saved')
    onDone()
  }
  async function del(id) {
    if (!window.confirm('Are you sure you want to delete this?')) return
    const { error } = await supabase.from('branches').delete().eq('id', id)
    if (error) { showMsg(error.message, true); return }
    await logAudit('delete', 'branches', id)
    showMsg('Branch deleted')
    onDone()
  }
  return (
    <div className="mt-6">
      {canManage && (<form onSubmit={save} className="card space-y-3">
        <h2 className="font-bold text-slate-900">{form.id ? 'Edit branch' : 'Add branch'}</h2>
        <input className="input" placeholder="Name, e.g. Main Branch" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />
        <input className="input" placeholder="Address" value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} />
        <input className="input" placeholder="Phone" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
        <input className="input" placeholder="Working hours, e.g. 9 AM – 9 PM" value={form.working_hours} onChange={e => setForm({ ...form, working_hours: e.target.value })} />
        <div className="flex gap-2">
          <button className="btn-primary">{form.id ? 'Save changes' : 'Add branch'}</button>
          {form.id && <button type="button" className="btn-outline" onClick={() => setForm({ id: '', name: '', address: '', phone: '', working_hours: '' })}>Cancel</button>}
        </div>
      </form>)}
      <div className="card mt-3 !p-0 overflow-hidden">
        {branches.map(b => (
          <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-sm last:border-0">
            <span className="text-slate-700">{b.name} · {b.address || ''} · {b.phone || ''}</span>
            {canManage && (<span className="flex gap-2">
              <button onClick={() => setForm({ id: b.id, name: b.name || '', address: b.address || '', phone: b.phone || '', working_hours: b.working_hours || '' })} className="btn-outline !px-3 !py-1.5 !text-xs">Edit</button>
              <button onClick={() => del(b.id)} className="btn-danger !px-3 !py-1.5 !text-xs">Delete</button>
            </span>)}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Slots ---------- */
// canManage=false (receptionist): list only — no add form, no delete.
function SlotsTab({ slots, doctors, branches, onDone, logAudit, showMsg, canManage = true }) {
  const [doctorId, setDoctorId] = useState('')
  const [branchId, setBranchId] = useState('')
  const [date, setDate] = useState('')
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('09:30')
  async function add(e) {
    e.preventDefault()
    const { data, error } = await supabase.from('slots').insert({
      doctor_id: doctorId, branch_id: branchId || null, slot_date: date,
      start_time: start, end_time: end, is_booked: false,
    }).select().single()
    if (error) { showMsg(error.message, true); return }
    await logAudit('create_slot', 'slots', data.id)
    showMsg('Slot added')
    onDone()
  }
  async function del(s) {
    if (s.is_booked) { showMsg('Booked slot cannot be deleted', true); return }
    if (!window.confirm('Are you sure you want to delete this?')) return
    const { error } = await supabase.from('slots').delete().eq('id', s.id)
    if (error) { showMsg(error.message, true); return }
    await logAudit('delete', 'slots', s.id)
    showMsg('Slot deleted')
    onDone()
  }
  const nameOf = (id, list) => (list.find(x => x.id === id)?.name || (id || '').slice(0, 8))
  return (
    <div className="mt-6">
      {canManage && (<form onSubmit={add} className="card space-y-3">
        <h2 className="font-bold text-slate-900">Add slot</h2>
        <div className="grid gap-3 min-[480px]:grid-cols-2">
          <div><label className="label">Doctor</label>
            <select className="input" value={doctorId} onChange={e => setDoctorId(e.target.value)} required>
              <option value="">Select doctor</option>
              {doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select></div>
          <div><label className="label">Branch</label>
            <select className="input" value={branchId} onChange={e => setBranchId(e.target.value)}>
              <option value="">Select branch</option>
              {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select></div>
          <div><label className="label">Date</label>
            <input type="date" className="input" value={date} onChange={e => setDate(e.target.value)} required /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Start</label><input type="time" className="input" value={start} onChange={e => setStart(e.target.value)} required /></div>
            <div><label className="label">End</label><input type="time" className="input" value={end} onChange={e => setEnd(e.target.value)} required /></div>
          </div>
        </div>
        <button className="btn-primary">Add slot</button>
      </form>)}
      <div className="card mt-3 !p-0 overflow-hidden">
        {slots.length === 0 && <p className="p-5 text-sm text-slate-500">No slots yet.</p>}
        {slots.slice(0, 100).map(s => (
          <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-sm last:border-0">
            <span className="text-slate-700">{s.slot_date} · {s.start_time?.slice(0, 5)} – {s.end_time?.slice(0, 5)} · {nameOf(s.doctor_id, doctors)} · {nameOf(s.branch_id, branches)}</span>
            <span className="flex items-center gap-2">
              <span className={s.is_booked ? 'badge-slate' : 'badge-green'}>{s.is_booked ? 'Booked' : 'Free'}</span>
              {canManage && !s.is_booked && <button onClick={() => del(s)} className="btn-danger !px-3 !py-1.5 !text-xs">Delete</button>}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Products ---------- */
// defaultBranchId (store_manager): a new product is created in the
// manager's own branch, so it stays inside their scope.
function ProductsTab({ products, onDone, logAudit, showMsg, defaultBranchId = '' }) {
  const [form, setForm] = useState({ id: '', name: '', description: '', price: '', stock: '', category: '', is_active: true })
  async function save(e) {
    e.preventDefault()
    const payload = {
      name: form.name, description: form.description || null,
      price: Number(form.price), stock: Number(form.stock || 0),
      category: form.category || null, is_active: form.is_active,
    }
    if (form.id) {
      const { error } = await supabase.from('products').update(payload).eq('id', form.id)
      if (error) { showMsg(error.message, true); return }
      await logAudit('update_product', 'products', form.id)
    } else {
      // New product: created in the store manager's own branch
      // (defaultBranchId), or unscoped (null) when an admin adds it.
      const { data, error } = await supabase.from('products').insert({ ...payload, branch_id: defaultBranchId || null }).select().single()
      if (error) { showMsg(error.message, true); return }
      await logAudit('create_product', 'products', data.id)
    }
    setForm({ id: '', name: '', description: '', price: '', stock: '', category: '', is_active: true })
    showMsg('Product saved')
    onDone()
  }
  async function del(id) {
    if (!window.confirm('Are you sure you want to delete this?')) return
    const { error } = await supabase.from('products').delete().eq('id', id)
    if (error) { showMsg(error.message, true); return }
    await logAudit('delete', 'products', id)
    showMsg('Product deleted')
    onDone()
  }
  return (
    <div className="mt-6">
      <form onSubmit={save} className="card space-y-3">
        <h2 className="font-bold text-slate-900">{form.id ? 'Edit product' : 'Add product'}</h2>
        <div className="grid gap-3 min-[480px]:grid-cols-2">
          <input className="input" placeholder="Name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />
          <input className="input" placeholder="Category" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} />
          <input className="input" placeholder="Description" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
          <input className="input" type="number" min="0" step="0.01" placeholder="Price (Rs.)" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} required />
          <input className="input" type="number" min="0" placeholder="Stock" value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value })} required />
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.is_active} onChange={e => setForm({ ...form, is_active: e.target.checked })} /> Active (shown in Shop)
          </label>
        </div>
        <div className="flex gap-2">
          <button className="btn-primary">{form.id ? 'Save changes' : 'Add product'}</button>
          {form.id && <button type="button" className="btn-outline" onClick={() => setForm({ id: '', name: '', description: '', price: '', stock: '', category: '', is_active: true })}>Cancel</button>}
        </div>
      </form>
      <div className="card mt-3 !p-0 overflow-hidden">
        {products.map(p => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-sm last:border-0">
            <span className="text-slate-700">{p.name} · Rs. {p.price} · Stock: {p.stock} · {p.category || 'General'} · {p.is_active ? 'Active' : 'Hidden'}</span>
            <span className="flex gap-2">
              <button onClick={() => setForm({ id: p.id, name: p.name || '', description: p.description || '', price: String(p.price ?? ''), stock: String(p.stock ?? ''), category: p.category || '', is_active: p.is_active !== false })} className="btn-outline !px-3 !py-1.5 !text-xs">Edit</button>
              <button onClick={() => del(p.id)} className="btn-danger !px-3 !py-1.5 !text-xs">Delete</button>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Orders ---------- */
function OrdersTab({ orders, orderItems, users, payments = [], branches = [], onStatus, onPaid, onOpen }) {
  const [statusF, setStatusF] = useState('')
  const filtered = orders.filter(o => !statusF || o.status === statusF)
  const nameOf = (id) => (users.find(u => u.id === id)?.full_name || (id || '').slice(0, 8))
  const patientOf = (id) => users.find(u => u.id === id)
  const txnOf = (orderId) => (payments.find(p => p.order_id === orderId)?.transaction_id || '—')
  return (
    <div className="mt-6">
      <select className="input !w-auto" value={statusF} onChange={e => setStatusF(e.target.value)}>
        <option value="">All statuses</option>
        {ORDER_STATUSES.map(s => <option key={s} value={s}>{formatStatus(s)}</option>)}
      </select>
      <div className="card mt-3 !p-0 overflow-hidden">
        {filtered.length === 0 && <p className="p-5 text-sm text-slate-500">No orders.</p>}
        {filtered.map(o => {
          const items = orderItems.filter(i => i.order_id === o.id)
          const patient = patientOf(o.patient_id)
          return (
            <div key={o.id} onClick={() => onOpen && onOpen(o.id)} onKeyDown={e => { if (e.key === 'Enter' && onOpen) onOpen(o.id) }} tabIndex={0} className="cursor-pointer border-b border-slate-100 px-5 py-3 text-sm last:border-0 hover:bg-slate-50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0">
                  <span className="block font-medium text-slate-900">{nameOf(o.patient_id)} · Rs. {o.total}</span>
                  <span className="block truncate text-xs text-slate-500">{patient?.email || '—'} · Txn: {txnOf(o.id)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <select className="input !w-auto !py-1.5" value={o.status} onClick={e => e.stopPropagation()} onChange={e => onStatus(o.id, e.target.value)}>
                    {ORDER_STATUSES.map(s => <option key={s} value={s}>{formatStatus(s)}</option>)}
                  </select>
                  <button className="btn-outline !px-3 !py-1.5 !text-xs">View details</button>
                  {o.status === 'pending_payment' && <button onClick={e => { e.stopPropagation(); onPaid(o.id) }} className="btn-primary !px-3 !py-1.5 !text-xs">Verify Payment</button>}
                </span>
              </div>
              {items.length > 0 && (
                <p className="mt-1 text-xs text-slate-500">{items.length} item(s) · {items.map(i => `${i.quantity} × ${i.product_id.slice(0, 8)}`).join(', ')}</p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ---------- Payments ---------- */
function PaymentsTab({ payments, orders = [], users = [], onVerify, onOpen }) {
  const patientNameOf = (p) => {
    const o = orders.find(x => x.id === p.order_id)
    if (!o) return '—'
    return users.find(u => u.id === o.patient_id)?.full_name || (o.patient_id || '').slice(0, 8)
  }
  return (
    <div className="mt-6">
      <div className="card !p-0 overflow-hidden">
        {payments.length === 0 && <p className="p-5 text-sm text-slate-500">No payments yet.</p>}
        {payments.map(p => (
          <div key={p.id} onClick={() => onOpen && onOpen(p.id)} onKeyDown={e => { if (e.key === 'Enter' && onOpen) onOpen(p.id) }} tabIndex={0} className="flex cursor-pointer flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-sm last:border-0 hover:bg-slate-50">
            <span className="min-w-0">
              <span className="block font-medium text-slate-900">{patientNameOf(p)} · Rs. {p.amount}</span>
              <span className="block truncate text-xs text-slate-500">Txn: {p.transaction_id || '—'} · {formatMethod(p.method)} · Order {String(p.order_id || '').slice(0, 8)}…</span>
            </span>
            <span className="flex items-center gap-2">
              <span className={p.status === 'verified' ? 'badge-green' : 'badge-amber'}>{formatStatus(p.status)}</span>
              <button className="btn-outline !px-3 !py-1.5 !text-xs">View details</button>
              {p.status !== 'verified' && <button onClick={e => { e.stopPropagation(); onVerify(p.id) }} className="btn-primary !px-3 !py-1.5 !text-xs">Mark verified</button>}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Blog ---------- */
function BlogTab({ posts, onDone, logAudit, showMsg }) {
  const [form, setForm] = useState({ id: '', slug: '', title: '', excerpt: '', content: '', author: 'Sehat Clinic', is_published: true })
  async function save(e) {
    e.preventDefault()
    const payload = { slug: form.slug.trim(), title: form.title, excerpt: form.excerpt || null, content: form.content || null, author: form.author || 'Sehat Clinic', is_published: form.is_published, updated_at: new Date().toISOString() }
    if (form.id) {
      const { error } = await supabase.from('blog_posts').update(payload).eq('id', form.id)
      if (error) { showMsg(error.message, true); return }
      await logAudit('update_blog', 'blog_posts', form.id)
    } else {
      const { data, error } = await supabase.from('blog_posts').insert(payload).select().single()
      if (error) { showMsg(error.message, true); return }
      await logAudit('create_blog', 'blog_posts', data.id)
    }
    setForm({ id: '', slug: '', title: '', excerpt: '', content: '', author: 'Sehat Clinic', is_published: true })
    showMsg('Blog post saved')
    onDone()
  }
  async function del(id) {
    if (!window.confirm('Are you sure you want to delete this?')) return
    const { error } = await supabase.from('blog_posts').delete().eq('id', id)
    if (error) { showMsg(error.message, true); return }
    await logAudit('delete', 'blog_posts', id)
    showMsg('Blog post deleted')
    onDone()
  }
  async function togglePublish(p) {
    const { error } = await supabase.from('blog_posts').update({ is_published: !p.is_published }).eq('id', p.id)
    if (error) { showMsg(error.message, true); return }
    await logAudit('toggle_blog_publish', 'blog_posts', p.id)
    onDone()
  }
  return (
    <div className="mt-6">
      <form onSubmit={save} className="card space-y-3">
        <h2 className="font-bold text-slate-900">{form.id ? 'Edit blog post' : 'New blog post'}</h2>
        <input className="input" placeholder="Title" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} required />
        <input className="input" placeholder="Slug, e.g. sehat-ka-khayal (used in the URL /blog/slug)" value={form.slug} onChange={e => setForm({ ...form, slug: e.target.value })} required />
        <input className="input" placeholder="Excerpt (short summary)" value={form.excerpt} onChange={e => setForm({ ...form, excerpt: e.target.value })} />
        <textarea className="input" rows="6" placeholder="Content — plain text, one paragraph per line" value={form.content} onChange={e => setForm({ ...form, content: e.target.value })} />
        <input className="input" placeholder="Author" value={form.author} onChange={e => setForm({ ...form, author: e.target.value })} />
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={form.is_published} onChange={e => setForm({ ...form, is_published: e.target.checked })} /> Published (visible on /blog)
        </label>
        <div className="flex gap-2">
          <button className="btn-primary">{form.id ? 'Save changes' : 'Add post'}</button>
          {form.id && <button type="button" className="btn-outline" onClick={() => setForm({ id: '', slug: '', title: '', excerpt: '', content: '', author: 'Sehat Clinic', is_published: true })}>Cancel</button>}
        </div>
      </form>
      <div className="card mt-3 !p-0 overflow-hidden">
        {posts.length === 0 && <p className="p-5 text-sm text-slate-500">No blog posts yet.</p>}
        {posts.map(p => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-sm last:border-0">
            <span className="text-slate-700">{p.title} · <span className="text-slate-400">/{p.slug}</span></span>
            <span className="flex items-center gap-2">
              <span className={p.is_published ? 'badge-green' : 'badge-slate'}>{p.is_published ? 'Published' : 'Draft'}</span>
              <button onClick={() => togglePublish(p)} className="btn-outline !px-3 !py-1.5 !text-xs">{p.is_published ? 'Unpublish' : 'Publish'}</button>
              <button onClick={() => setForm({ id: p.id, slug: p.slug || '', title: p.title || '', excerpt: p.excerpt || '', content: p.content || '', author: p.author || 'Sehat Clinic', is_published: p.is_published !== false })} className="btn-outline !px-3 !py-1.5 !text-xs">Edit</button>
              <button onClick={() => del(p.id)} className="btn-danger !px-3 !py-1.5 !text-xs">Delete</button>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Patient records (prescriptions / reports) ---------- */
// canDelete=false (doctor): doctor creates records, only admin deletes them.
// lockDoctorId (doctor): the record is always written under the
// doctor's own doctor row — the Doctor select is hidden.
// onOpen: opens the record detail popup (same pattern as Users/Orders).
// Medicines are stored structured in patient_records.medicines
// (jsonb array of {name, dose, duration}) — see SQL_STEP28.sql.
// Old records have medicines = [] and show their content as notes.
function RecordsTab({ records, users, doctors, onDone, logAudit, showMsg, canDelete = true, lockDoctorId = '', onOpen }) {
  const [patientId, setPatientId] = useState('')
  const [doctorId, setDoctorId] = useState(lockDoctorId)
  const [type, setType] = useState('prescription')
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [fileUrl, setFileUrl] = useState('')
  const [medicines, setMedicines] = useState([{ name: '', dose: '', duration: '' }])

  useEffect(() => { if (lockDoctorId) setDoctorId(lockDoctorId) }, [lockDoctorId])

  function updateMed(i, field, value) {
    setMedicines(medicines.map((m, idx) => (idx === i ? { ...m, [field]: value } : m)))
  }
  function addMed() {
    setMedicines([...medicines, { name: '', dose: '', duration: '' }])
  }
  function removeMed(i) {
    if (medicines.length <= 1) return
    setMedicines(medicines.filter((_, idx) => idx !== i))
  }

  async function create(e) {
    e.preventDefault()
    const meds = medicines
      .map(m => ({ name: (m.name || '').trim(), dose: (m.dose || '').trim(), duration: (m.duration || '').trim() }))
      .filter(m => m.name)
    if (meds.length === 0 && !notes.trim()) { showMsg('Add at least one medicine or a note', true); return }
    const { data, error } = await supabase.from('patient_records').insert({
      patient_id: patientId, doctor_id: (lockDoctorId || doctorId) || null, type, title,
      content: notes.trim() || null, medicines: meds, file_url: fileUrl.trim() || null,
    }).select().single()
    if (error) { showMsg(error.message, true); return }
    await logAudit('create_record:' + type, 'patient_records', data.id)
    setTitle(''); setNotes(''); setFileUrl(''); setMedicines([{ name: '', dose: '', duration: '' }])
    showMsg('Record added — the patient can see it in My Account')
    onDone()
  }
  async function del(id) {
    if (!window.confirm('Are you sure you want to delete this?')) return
    const { error } = await supabase.from('patient_records').delete().eq('id', id)
    if (error) { showMsg(error.message, true); return }
    await logAudit('delete', 'patient_records', id)
    showMsg('Record deleted')
    onDone()
  }
  const nameOf = (id, list) => (list.find(x => x.id === id)?.full_name || list.find(x => x.id === id)?.name || (id || '').slice(0, 8))
  return (
    <div className="mt-6">
      <form onSubmit={create} className="card space-y-3">
        <h2 className="font-bold text-slate-900">Add prescription / report</h2>
        <div className="grid gap-3 min-[480px]:grid-cols-2">
          <div><label className="label">Patient</label>
            <select className="input" value={patientId} onChange={e => setPatientId(e.target.value)} required>
              <option value="">Select patient</option>
              {users.filter(u => u.role === 'patient').map(u => <option key={u.id} value={u.id}>{u.full_name || u.id.slice(0, 8)} — {u.phone || ''}</option>)}
            </select></div>
          <div><label className="label">Doctor</label>
            {lockDoctorId ? (
              <p className="input !bg-slate-50">{doctors.find(d => d.id === lockDoctorId)?.name || 'You'}</p>
            ) : (
              <select className="input" value={doctorId} onChange={e => setDoctorId(e.target.value)}>
                <option value="">Select doctor</option>
                {doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            )}</div>
          <div><label className="label">Type</label>
            <select className="input" value={type} onChange={e => setType(e.target.value)}>
              <option value="prescription">Prescription</option>
              <option value="report">Report</option>
            </select></div>
          <div><label className="label">File URL (optional)</label>
            <input className="input" value={fileUrl} onChange={e => setFileUrl(e.target.value)} /></div>
        </div>
        <input className="input" placeholder="Title, e.g. Prescription — 27 Nov 2026" value={title} onChange={e => setTitle(e.target.value)} required />
        <div>
          <label className="label">Medicines</label>
          <div className="space-y-2">
            {medicines.map((m, i) => (
              <div key={i} className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-[1fr_1fr_1fr_auto]">
                <input className="input" placeholder="Medicine name" value={m.name} onChange={e => updateMed(i, 'name', e.target.value)} />
                <input className="input" placeholder="Dose, e.g. 1 tablet twice daily" value={m.dose} onChange={e => updateMed(i, 'dose', e.target.value)} />
                <input className="input" placeholder="Duration, e.g. 7 days" value={m.duration} onChange={e => updateMed(i, 'duration', e.target.value)} />
                <button type="button" onClick={() => removeMed(i)} disabled={medicines.length <= 1} aria-label="Remove medicine" className="btn-outline justify-self-start !px-3 disabled:opacity-40 min-[480px]:justify-self-auto">✕</button>
              </div>
            ))}
          </div>
          <button type="button" onClick={addMed} className="btn-outline mt-2 !px-3 !py-1.5 !text-xs">+ Add medicine</button>
        </div>
        <textarea className="input" rows="3" placeholder="Notes (optional) — extra instructions for the patient" value={notes} onChange={e => setNotes(e.target.value)} />
        <button className="btn-primary">Add record</button>
      </form>
      <div className="card mt-3 !p-0 overflow-hidden">
        {records.length === 0 && <p className="p-5 text-sm text-slate-500">No records yet.</p>}
        {records.map(r => (
          <div key={r.id} onClick={() => onOpen && onOpen(r.id)} onKeyDown={e => { if (e.key === 'Enter' && onOpen) onOpen(r.id) }} tabIndex={0} className="flex cursor-pointer flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-sm last:border-0 hover:bg-slate-50">
            <span className="text-slate-700">{r.title} · {nameOf(r.patient_id, users)} · {formatStatus(r.type)} · {(r.created_at || '').slice(0, 10)}</span>
            <span className="flex items-center gap-2">
              <button onClick={e => { e.stopPropagation(); onOpen && onOpen(r.id) }} className="btn-outline !px-3 !py-1.5 !text-xs">View details</button>
              {canDelete && <button onClick={e => { e.stopPropagation(); del(r.id) }} className="btn-danger !px-3 !py-1.5 !text-xs">Delete</button>}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Invoices ---------- */
function InvoicesTab({ invoices, onDone, logAudit, showMsg }) {
  async function setStatus(inv, status) {
    const { error } = await supabase.from('invoices').update({ status }).eq('id', inv.id)
    if (error) { showMsg(error.message, true); return }
    await logAudit('update_invoice:' + status, 'invoices', inv.id)
    showMsg('Invoice ' + status)
    onDone()
  }
  return (
    <div className="mt-6">
      <div className="card !p-0 overflow-hidden">
        {invoices.length === 0 && <p className="p-5 text-sm text-slate-500">No invoices yet. Invoices are created automatically at checkout.</p>}
        {invoices.map(inv => (
          <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-sm last:border-0">
            <span className="text-slate-700">{inv.invoice_number} · Rs. {inv.total} · Order {String(inv.order_id || '').slice(0, 8)}… · {(inv.created_at || '').slice(0, 10)}</span>
            <span className="flex items-center gap-2">
              <span className={inv.status === 'paid' ? 'badge-green' : 'badge-amber'}>{formatStatus(inv.status)}</span>
              {inv.status !== 'paid' && <button onClick={() => setStatus(inv, 'paid')} className="btn-primary !px-3 !py-1.5 !text-xs">Mark paid</button>}
              {inv.status === 'paid' && <button onClick={() => setStatus(inv, 'unpaid')} className="btn-outline !px-3 !py-1.5 !text-xs">Mark unpaid</button>}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Notifications (in-app only; no email/SMS is sent) ---------- */
function NotificationsTab({ notifications, users, onDone, logAudit, showMsg }) {
  const [userId, setUserId] = useState('')
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  async function send(e) {
    e.preventDefault()
    const { data, error } = await supabase.from('notifications').insert({
      user_id: userId, title, message: message || '', type: 'info',
    }).select().single()
    if (error) { showMsg(error.message, true); return }
    await logAudit('send_notification', 'notifications', data.id)
    setTitle(''); setMessage('')
    showMsg('Notification sent — the user sees it in My Account')
    onDone()
  }
  const nameOf = (id) => (users.find(u => u.id === id)?.full_name || (id || '').slice(0, 8))
  return (
    <div className="mt-6">
      <p className="card text-sm text-slate-500">
        In-app notifications only. No email or SMS is sent from here — that needs a provider key and is not set up yet.
      </p>
      <form onSubmit={send} className="card mt-4 space-y-3">
        <h2 className="font-bold text-slate-900">Send notification</h2>
        <div><label className="label">User</label>
          <select className="input" value={userId} onChange={e => setUserId(e.target.value)} required>
            <option value="">Select user</option>
            {users.map(u => <option key={u.id} value={u.id}>{u.full_name || u.id.slice(0, 8)} — {formatStatus(u.role || 'patient')}</option>)}
          </select></div>
        <input className="input" placeholder="Title" value={title} onChange={e => setTitle(e.target.value)} required />
        <textarea className="input" rows="3" placeholder="Message" value={message} onChange={e => setMessage(e.target.value)} />
        <button className="btn-primary">Send notification</button>
      </form>
      <div className="card mt-3 !p-0 overflow-hidden">
        {notifications.length === 0 && <p className="p-5 text-sm text-slate-500">No notifications yet.</p>}
        {notifications.slice(0, 100).map(n => (
          <div key={n.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-sm last:border-0">
            <span className="text-slate-700">{n.title} · {nameOf(n.user_id)} · {(n.created_at || '').slice(0, 10)}</span>
            <span className={n.is_read ? 'badge-slate' : 'badge-green'}>{n.is_read ? 'Read' : 'Unread'}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Settings (local only, until the client supplies final details) ---------- */
// Step 10b — Website Content (site_settings table) sits on top of the
// older browser-only clinic settings below; that form is unchanged.
// The Website Content card is the Supabase-backed editor: contact
// details + page sentences, English + Roman Urdu, saved with one
// button. Custom keys can be added without any code change.
const WEB_FIELD_GROUPS = [
  { title: 'Contact', fields: [
    { key: 'clinic_name', label: 'Clinic name', neutral: true },
    { key: 'phone', label: 'Phone', neutral: true },
    { key: 'whatsapp', label: 'WhatsApp number (digits only, without +)', neutral: true },
    { key: 'email', label: 'Email', neutral: true },
    { key: 'address', label: 'Address', neutral: true, long: true },
  ] },
  { title: 'Page text', fields: [
    { key: 'hero_title', label: 'Hero title' },
    { key: 'hero_subtitle', label: 'Hero subtitle', long: true },
    { key: 'footer_about', label: 'Footer about', long: true },
    { key: 'referral_note', label: 'Referral note', long: true },
  ] },
]
const ALL_WEB_FIELDS = WEB_FIELD_GROUPS.flatMap(g => g.fields)

function SettingsTab({ logAudit, showMsg }) {
  const [form, setForm] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('clinic-settings') || '{}')
    } catch { return {} }
  })
  const [saved, setSaved] = useState(false)
  const v = {
    clinic_name: form.clinic_name ?? 'Sehat Clinic',
    phone: form.phone ?? '0300-0000000',
    address: form.address ?? 'Main Branch, Multan',
    whatsapp: form.whatsapp ?? '923000000000',
  }
  function save(e) {
    e.preventDefault()
    try { localStorage.setItem('clinic-settings', JSON.stringify(v)) } catch { /* ignore */ }
    setSaved(true)
  }

  // Step 10b — website content from the site_settings table. Values
  // load on tab open; a missing row falls back to the lib DEFAULTS
  // for display, and the save below writes every row, so the table
  // is complete after the first save.
  const [web, setWeb] = useState(null)
  const [webLoaded, setWebLoaded] = useState(false)
  const [webBusy, setWebBusy] = useState(false)
  const [customKey, setCustomKey] = useState('')
  const [customEn, setCustomEn] = useState('')
  const [customRu, setCustomRu] = useState('')
  const [customKeys, setCustomKeys] = useState([])

  async function loadWeb() {
    const { data, error } = await supabase.from('site_settings').select('key,value,value_ru')
    if (error) {
      if (showMsg) showMsg('Website content load nahi hua: ' + error.message + ' — pehle SQL_STEP10B.sql run karo.', true)
      setWebLoaded(true)
      return
    }
    const map = {}
    const extra = []
    for (const r of data || []) {
      map[r.key] = { value: r.value || '', value_ru: r.value_ru || '' }
      if (!SITE_SETTING_KEYS.includes(r.key)) extra.push(r.key)
    }
    setWeb(map)
    setCustomKeys(extra)
    setWebLoaded(true)
  }

  useEffect(() => { loadWeb() }, [])

  function setWebField(key, field, val) {
    setWeb(prev => {
      const cur = (prev && prev[key]) || { value: DEFAULTS.en[key] ?? '', value_ru: DEFAULTS.ru[key] ?? '' }
      return { ...prev, [key]: { ...cur, [field]: val } }
    })
  }

  async function saveWeb(e) {
    e.preventDefault()
    if (webBusy) return
    setWebBusy(true)
    const rows = ALL_WEB_FIELDS.map(f => ({
      key: f.key,
      value: ((web && web[f.key] && web[f.key].value) ?? DEFAULTS.en[f.key] ?? ''),
      value_ru: f.neutral ? '' : ((web && web[f.key] && web[f.key].value_ru) ?? DEFAULTS.ru[f.key] ?? ''),
      updated_at: new Date().toISOString(),
    }))
    const { error } = await supabase.from('site_settings').upsert(rows, { onConflict: 'key' })
    setWebBusy(false)
    if (error) { if (showMsg) showMsg(error.message, true); return }
    if (logAudit) await logAudit('update_site_settings', 'site_settings', 'all')
    if (showMsg) showMsg('Website content saved — site par nayi values dikhne lagengi')
  }

  async function addCustom(e) {
    e.preventDefault()
    const key = customKey.trim().toLowerCase().replace(/\s+/g, '_')
    if (!key) { if (showMsg) showMsg('Setting key likho', true); return }
    if (!/^[a-z0-9_]+$/.test(key)) { if (showMsg) showMsg('Key mein sirf a-z, 0-9 aur _ allowed hain', true); return }
    if (SITE_SETTING_KEYS.includes(key) || customKeys.includes(key)) { if (showMsg) showMsg('Ye key pehle se maujood hai — upar wali list mein edit karo', true); return }
    const { error } = await supabase.from('site_settings').upsert(
      { key, value: customEn, value_ru: customRu, updated_at: new Date().toISOString() },
      { onConflict: 'key' })
    if (error) { if (showMsg) showMsg(error.message, true); return }
    if (logAudit) await logAudit('update_site_settings', 'site_settings', key)
    setWeb(prev => ({ ...prev, [key]: { value: customEn, value_ru: customRu } }))
    setCustomKeys(prev => [...prev, key])
    setCustomKey('')
    setCustomEn('')
    setCustomRu('')
    if (showMsg) showMsg('Custom setting "' + key + '" saved')
  }

  function webField(f) {
    const cur = (web && web[f.key]) || {}
    const enVal = cur.value ?? DEFAULTS.en[f.key] ?? ''
    const ruVal = cur.value_ru ?? DEFAULTS.ru[f.key] ?? ''
    return (
      <div key={f.key}>
        <label className="label">{f.label} — English</label>
        {f.long
          ? <textarea className="input" rows={3} value={enVal} onChange={e => setWebField(f.key, 'value', e.target.value)} />
          : <input className="input" value={enVal} onChange={e => setWebField(f.key, 'value', e.target.value)} />}
        {f.neutral
          ? <p className="mt-1 text-xs text-slate-500">Same in both languages — no Roman Urdu version needed.</p>
          : (
            <div className="mt-3">
              <label className="label">{f.label} — Roman Urdu</label>
              {f.long
                ? <textarea className="input" rows={3} value={ruVal} onChange={e => setWebField(f.key, 'value_ru', e.target.value)} />
                : <input className="input" value={ruVal} onChange={e => setWebField(f.key, 'value_ru', e.target.value)} />}
            </div>
          )}
      </div>
    )
  }

  return (
    <div className="mt-6 space-y-6">
      {/* Step 10b — Website Content */}
      <div className="card space-y-4">
        <h2 className="font-bold text-slate-900">Website Content</h2>
        <p className="text-sm text-slate-500">Ye details site par dikhti hain (footer, home page hero, referral note). Yahan badlo — save karte hi poori site par nayi value aa jayegi. Khali chorne par purani value rehti hai.</p>
        {!webLoaded && <p className="text-sm text-slate-500">Loading...</p>}
        {webLoaded && (
          <form onSubmit={saveWeb} className="space-y-5">
            {WEB_FIELD_GROUPS.map(g => (
              <div key={g.title} className="space-y-3">
                <h3 className="font-bold text-slate-900">{g.title}</h3>
                {g.fields.map(webField)}
              </div>
            ))}
            <button className="btn-primary" disabled={webBusy}>{webBusy ? 'Saving...' : 'Save website content'}</button>
          </form>
        )}
        {customKeys.length > 0 && (
          <div>
            <h3 className="font-bold text-slate-900">Custom settings</h3>
            {customKeys.map(k => (
              <p key={k} className="mt-1 text-sm text-slate-600">
                <span className="font-mono text-xs">{k}</span>{' — '}{((web && web[k] && web[k].value) || '')}
              </p>
            ))}
          </div>
        )}
        <form onSubmit={addCustom} className="space-y-3 border-t border-slate-100 pt-4">
          <h3 className="font-bold text-slate-900">Add custom setting</h3>
          <p className="text-sm text-slate-500">Koi bhi nayi key add karo — code change ke baghair. Key mein sirf chhote harf, number aur _ use karo.</p>
          <div><label className="label">Key</label>
            <input className="input" placeholder="e.g. clinic_hours" value={customKey} onChange={e => setCustomKey(e.target.value)} /></div>
          <div><label className="label">Value — English</label>
            <input className="input" value={customEn} onChange={e => setCustomEn(e.target.value)} /></div>
          <div><label className="label">Value — Roman Urdu</label>
            <input className="input" value={customRu} onChange={e => setCustomRu(e.target.value)} /></div>
          <button className="btn-primary">Add custom setting</button>
        </form>
      </div>
      <form onSubmit={save} className="card space-y-3">
        <h2 className="font-bold text-slate-900">Clinic settings</h2>
        <p className="text-sm text-slate-500">These details are saved in this browser. They will be shown on the site once the final information is supplied.</p>
        <div><label className="label">Clinic name</label>
          <input className="input" value={v.clinic_name} onChange={e => setForm({ ...v, clinic_name: e.target.value })} /></div>
        <div><label className="label">Phone</label>
          <input className="input" value={v.phone} onChange={e => setForm({ ...v, phone: e.target.value })} /></div>
        <div><label className="label">Address</label>
          <input className="input" value={v.address} onChange={e => setForm({ ...v, address: e.target.value })} /></div>
        <div><label className="label">WhatsApp number (without +)</label>
          <input className="input" value={v.whatsapp} onChange={e => setForm({ ...v, whatsapp: e.target.value })} /></div>
        <button className="btn-primary">Save settings</button>
        {saved && <p className="msg-ok">Settings saved.</p>}
      </form>
    </div>
  )
}

/* ---------- Reports (date range + CSV export, client-side only) ---------- */
function ReportsTab({ appts, orders, users, doctors }) {
  const todayStr = new Date().toISOString().slice(0, 10)
  const thirtyDaysAgo = new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const [from, setFrom] = useState(thirtyDaysAgo)
  const [to, setTo] = useState(todayStr)

  const nameOf = (id, list) => (list.find(x => x.id === id)?.full_name || list.find(x => x.id === id)?.name || (id || '').slice(0, 8))
  const inRange = (d) => d && d >= from && d <= to

  const rAppts = appts.filter(a => inRange(a.appointment_date || ''))
  const rOrders = orders.filter(o => inRange((o.created_at || '').slice(0, 10)))
  const revenue = rOrders.filter(o => o.status === 'paid').reduce((s, o) => s + Number(o.total || 0), 0)

  function downloadCsv(filename, rows) {
    const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"'
    const csv = rows.map(r => r.map(esc).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  function exportApptsCsv() {
    const rows = [['Date', 'Patient', 'Doctor', 'Type', 'Status', 'Appointment ID']]
    rAppts.forEach(a => rows.push([
      a.appointment_date || '', nameOf(a.patient_id, users), nameOf(a.doctor_id, doctors),
      a.type || '', a.status || '', a.id || '',
    ]))
    downloadCsv(`appointments-${from}_to_${to}.csv`, rows)
  }

  function exportOrdersCsv() {
    const rows = [['Date', 'Patient', 'Total (Rs.)', 'Status', 'Order ID']]
    rOrders.forEach(o => rows.push([
      (o.created_at || '').slice(0, 10), nameOf(o.patient_id, users),
      o.total || 0, o.status || '', o.id || '',
    ]))
    downloadCsv(`orders-${from}_to_${to}.csv`, rows)
  }

  const cards = [
    ['Appointments', rAppts.length],
    ['Booked', rAppts.filter(a => a.status === 'booked').length],
    ['Completed', rAppts.filter(a => a.status === 'completed').length],
    ['Cancelled', rAppts.filter(a => a.status === 'cancelled').length],
    ['Orders', rOrders.length],
    ['Revenue (paid)', 'Rs. ' + revenue],
  ]

  return (
    <div className="mt-6">
      <div className="card flex flex-wrap items-end gap-3">
        <div><label className="label">From</label>
          <input type="date" className="input" value={from} onChange={e => setFrom(e.target.value)} /></div>
        <div><label className="label">To</label>
          <input type="date" className="input" value={to} onChange={e => setTo(e.target.value)} /></div>
        <button onClick={exportApptsCsv} className="btn-primary">Export appointments CSV</button>
        <button onClick={exportOrdersCsv} className="btn-primary">Export orders CSV</button>
      </div>
      <div className="mt-4 grid gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3">
        {cards.map(([label, value]) => (
          <div key={label} className="card">
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm text-slate-500">
        Showing {rAppts.length} appointments and {rOrders.length} orders from {from} to {to}.
        The CSV files contain exactly the rows shown in this range.
      </p>
    </div>
  )
}

/* ---------- Audit Log (read-only — no edit or delete here) ---------- */
function AuditLogTab() {
  const [logs, setLogs] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [search, setSearch] = useState('')
  const [date, setDate] = useState('')

  useEffect(() => {
    ;(async () => {
      const { data } = await supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100)
      setLogs(data || [])
      setLoaded(true)
    })()
  }, [])

  const q = search.trim().toLowerCase()
  const shown = logs.filter(l => {
    const hay = `${l.action || ''} ${l.table_name || ''} ${l.record_id || ''} ${l.actor_id || ''}`.toLowerCase()
    const okSearch = !q || hay.includes(q)
    const okDate = !date || (l.created_at || '').slice(0, 10) === date
    return okSearch && okDate
  })

  return (
    <div className="mt-6">
      <p className="card text-sm text-slate-500">
        Read-only. Every admin action (verify payment, role change, delete, status change) is written here automatically. Latest 100 entries.
      </p>
      <div className="card mt-4 flex flex-wrap gap-3">
        <input className="input flex-1" placeholder="Search action, table or record…" value={search} onChange={e => setSearch(e.target.value)} />
        <input type="date" className="input" value={date} onChange={e => setDate(e.target.value)} />
        {date && <button onClick={() => setDate('')} className="btn-outline">Clear date</button>}
      </div>
      <div className="card mt-3 !p-0 overflow-hidden">
        {!loaded && <p className="p-5 text-sm text-slate-500">Loading…</p>}
        {loaded && shown.length === 0 && <p className="p-5 text-sm text-slate-500">No audit entries yet. Do an admin action (for example verify a payment), then come back here.</p>}
        {shown.map(l => (
          <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-sm last:border-0">
            <span className="text-slate-700">
              <span className="font-semibold text-slate-900">{l.action}</span>
              {' · '}{l.table_name || '—'}{' · '}{String(l.record_id || '').slice(0, 8)}{String(l.record_id || '').length > 8 ? '…' : ''}
            </span>
            <span className="text-xs text-slate-400">
              {(l.created_at || '').slice(0, 16).replace('T', ' ')}{l.actor_id ? ' · ' + String(l.actor_id).slice(0, 8) + '…' : ''}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Schedules (weekly working pattern per doctor) ---------- */
// schedules table (Day 1 guide): id, doctor_id, weekday int 0-6
// (0 = Sunday), start_time, end_time, slot_minutes (default 30).
// NOTE: schedules are the weekly pattern only. Actual bookable
// slots are separate rows in the slots table and are created by
// the automatic maintain_slots() job (Step 17c). Deleting a
// schedule never deletes slots or appointments.

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function SchedulesTab({ schedules, doctors, onDone, logAudit, showMsg, canManage = true }) {
  const [doctorId, setDoctorId] = useState('')
  const [weekday, setWeekday] = useState('1')
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('17:00')
  const [slotMinutes, setSlotMinutes] = useState('30')

  async function add(e) {
    e.preventDefault()
    if (end <= start) { showMsg('End time must be after start time', true); return }
    const { data, error } = await supabase.from('schedules').insert({
      doctor_id: doctorId, weekday: Number(weekday),
      start_time: start, end_time: end, slot_minutes: Number(slotMinutes || 30),
    }).select().single()
    if (error) { showMsg(error.message, true); return }
    await logAudit('create_schedule', 'schedules', data.id)
    showMsg('Schedule added')
    onDone()
  }

  async function del(s) {
    if (!window.confirm('Are you sure you want to delete this schedule? Existing slots and appointments are not affected.')) return
    const { error } = await supabase.from('schedules').delete().eq('id', s.id)
    if (error) { showMsg(error.message, true); return }
    await logAudit('delete', 'schedules', s.id)
    showMsg('Schedule deleted')
    onDone()
  }

  const nameOf = (id) => (doctors.find(x => x.id === id)?.name || (id || '').slice(0, 8))
  const grouped = {}
  for (const s of schedules || []) {
    ;(grouped[s.doctor_id] = grouped[s.doctor_id] || []).push(s)
  }

  return (
    <div className="mt-6">
      {canManage && (<form onSubmit={add} className="card space-y-3">
        <h2 className="font-bold text-slate-900">Add schedule</h2>
        <div className="grid gap-3 min-[480px]:grid-cols-2">
          <div><label className="label">Doctor</label>
            <select className="input" value={doctorId} onChange={e => setDoctorId(e.target.value)} required>
              <option value="">Select doctor</option>
              {doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select></div>
          <div><label className="label">Day of week</label>
            <select className="input" value={weekday} onChange={e => setWeekday(e.target.value)} required>
              {WEEKDAYS.map((w, i) => <option key={i} value={i}>{w}</option>)}
            </select></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Start</label><input type="time" className="input" value={start} onChange={e => setStart(e.target.value)} required /></div>
            <div><label className="label">End</label><input type="time" className="input" value={end} onChange={e => setEnd(e.target.value)} required /></div>
          </div>
          <div><label className="label">Slot length (minutes)</label>
            <input type="number" min="5" step="5" className="input" value={slotMinutes} onChange={e => setSlotMinutes(e.target.value)} required /></div>
        </div>
        <button className="btn-primary">Add schedule</button>
      </form>)}
      <div className="mt-6 space-y-6">
        {Object.keys(grouped).length === 0 && (
          <p className="card text-sm text-slate-500">No schedules yet.</p>
        )}
        {Object.keys(grouped).map(docId => (
          <div key={docId}>
            <h2 className="font-bold text-slate-900">{nameOf(docId)}</h2>
            <div className="card mt-3 !p-0 overflow-hidden">
              {grouped[docId].map(s => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-sm last:border-0">
                  <span className="text-slate-700">{WEEKDAYS[s.weekday] || ('Day ' + s.weekday)} · {String(s.start_time || '').slice(0, 5)} – {String(s.end_time || '').slice(0, 5)} · every {s.slot_minutes || 30} min</span>
                  {canManage && <button onClick={() => del(s)} className="btn-danger !px-3 !py-1.5 !text-xs">Delete</button>}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Inventory (stock adjust with reason + history) ---------- */
function InventoryTab({ products, user, onDone, logAudit, showMsg }) {
  const [history, setHistory] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [adjId, setAdjId] = useState('')
  const [newStock, setNewStock] = useState('')
  const [reason, setReason] = useState('')

  async function loadHistory() {
    const { data } = await supabase.from('stock_adjustments').select('*').order('created_at', { ascending: false }).limit(50)
    setHistory(data || [])
    setLoaded(true)
  }

  useEffect(() => { loadHistory() }, [])

  const nameOf = (id) => (products.find(p => p.id === id)?.name || (id || '').slice(0, 8))

  function openAdjust(p) {
    setAdjId(p.id)
    setNewStock(String(p.stock ?? 0))
    setReason('')
  }

  async function saveAdjust(p) {
    const ns = Number(newStock)
    if (newStock === '' || Number.isNaN(ns) || ns < 0) { showMsg('Valid new stock likho (0 ya zyada)', true); return }
    if (!reason.trim()) { showMsg('Reason likhna zaroori hai', true); return }
    const oldStock = Number(p.stock || 0)
    if (ns === oldStock) { showMsg('New stock purane stock jaisa hai, kuch badla nahi', true); return }
    // History row FIRST: if the table/SQL is missing, the stock change is
    // blocked here, so no stock ever changes without a reason row.
    const { error: insErr } = await supabase.from('stock_adjustments').insert({
      product_id: p.id, old_stock: oldStock, new_stock: ns, change: ns - oldStock,
      reason: reason.trim(), created_by: user?.id || null,
    })
    if (insErr) { showMsg(insErr.message + ' — pehle SQL_STEP20.sql run karo aur stock_adjustments ko Data API me enable karo.', true); return }
    const { error: updErr } = await supabase.from('products').update({ stock: ns }).eq('id', p.id)
    if (updErr) { showMsg(updErr.message, true); return }
    await logAudit('stock_adjust', 'products', p.id)
    setAdjId('')
    setNewStock('')
    setReason('')
    showMsg(p.name + ' — stock ' + oldStock + ' se ' + ns + ' ho gaya')
    loadHistory()
    onDone()
  }

  return (
    <div className="mt-6">
      <p className="card text-sm text-slate-500">
        Stock yahan se badlo — har change ke saath reason likhna zaroori hai. Neeche har change ki history dikhegi.
      </p>
      <div className="card mt-3 !p-0 overflow-hidden">
        {products.length === 0 && <p className="p-5 text-sm text-slate-500">No products yet.</p>}
        {products.map(p => (
          <div key={p.id} className="border-b border-slate-100 px-5 py-3 text-sm last:border-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-700">
                <span className="font-semibold text-slate-900">{p.name}</span>
                {' · '}{p.category || 'General'}{' · '}Rs. {p.price}
              </span>
              <span className="flex items-center gap-2">
                <span className={Number(p.stock || 0) <= 5 ? 'badge-amber' : 'badge-green'}>Stock: {p.stock}</span>
                {adjId === p.id
                  ? <button onClick={() => setAdjId('')} className="btn-outline !px-3 !py-1.5 !text-xs">Cancel</button>
                  : <button onClick={() => openAdjust(p)} className="btn-primary !px-3 !py-1.5 !text-xs">Adjust</button>}
              </span>
            </div>
            {adjId === p.id && (
              <div className="mt-3 flex flex-wrap gap-2">
                <input className="input !w-32" type="number" min="0" placeholder="New stock" value={newStock} onChange={e => setNewStock(e.target.value)} />
                <input className="input flex-1" placeholder="Reason — jaise: new delivery, damaged, count correction" value={reason} onChange={e => setReason(e.target.value)} />
                <button onClick={() => saveAdjust(p)} className="btn-primary !px-4 !py-2">Save</button>
              </div>
            )}
          </div>
        ))}
      </div>
      <h2 className="mt-8 font-bold text-slate-900">Stock change history (latest 50)</h2>
      <div className="card mt-3 !p-0 overflow-hidden">
        {!loaded && <p className="p-5 text-sm text-slate-500">Loading…</p>}
        {loaded && history.length === 0 && <p className="p-5 text-sm text-slate-500">No stock changes recorded yet.</p>}
        {history.map(h => (
          <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-sm last:border-0">
            <span className="text-slate-700">
              <span className="font-semibold text-slate-900">{nameOf(h.product_id)}</span>
              {' · '}{h.old_stock} → {h.new_stock}
              {' · '}<span className={Number(h.change) >= 0 ? 'text-teal-700 font-semibold' : 'text-red-600 font-semibold'}>{Number(h.change) >= 0 ? '+' : ''}{h.change}</span>
              {' · '}{h.reason}
            </span>
            <span className="text-xs text-slate-400">{(h.created_at || '').slice(0, 10)} {(h.created_at || '').slice(11, 16)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Role Access (admin only — Step 24) ---------- */
// Three things, all in one place:
// 1. Role permissions — the predefined tab access per role. Admin
//    ticks tabs on/off; the change applies on the user's next load.
//    The Role Access tab itself is never grantable (admin-only).
// 2. Staff branch — which branch each staff user belongs to
//    (All branches = they see everything). A doctor's own data
//    does not depend on branch, it depends on the doctor link below.
// 3. Link doctor account — connects a doctor-role user to a row in
//    the doctors table (doctors.profile_id). Until this is done the
//    doctor sees no appointments at all.
// 4. Per-user tab override — Allow/Block one tab for one user;
//    it beats the role default.
const ACCESS_TABS = TABS.filter(tb => tb !== 'access' && tb !== 'directory')

function AccessTab({ users, doctors, branches, onDone, logAudit, showMsg, onPermsChanged }) {
  const [permRole, setPermRole] = useState('doctor')
  const [permRows, setPermRows] = useState([])
  const [checked, setChecked] = useState({})
  const [branchMap, setBranchMap] = useState({})
  const [linkMap, setLinkMap] = useState({})
  const [ovUser, setOvUser] = useState('')
  const [ovTab, setOvTab] = useState('records')
  const [ovAllowed, setOvAllowed] = useState('true')
  const [ovRows, setOvRows] = useState([])

  async function loadAccess() {
    const [perms, ovs] = await Promise.all([
      supabase.from('role_permissions').select('*'),
      supabase.from('user_tab_overrides').select('*').order('created_at', { ascending: false }),
    ])
    if (perms.data) setPermRows(perms.data)
    if (ovs.data) setOvRows(ovs.data)
  }

  useEffect(() => { loadAccess() }, [])

  // Checkboxes follow the stored rows for the picked role.
  useEffect(() => {
    const map = {}
    for (const tb of ACCESS_TABS) {
      const row = permRows.find(p => p.role === permRole && p.tab === tb)
      map[tb] = row ? row.allowed : (ROLE_TABS[permRole] || []).includes(tb)
    }
    setChecked(map)
  }, [permRole, permRows])

  // Branch dropdowns follow the stored profiles.branch_id.
  useEffect(() => {
    const map = {}
    for (const u of users || []) map[u.id] = u.branch_id || ''
    setBranchMap(map)
  }, [users])

  // Doctor-link dropdowns follow doctors.profile_id.
  useEffect(() => {
    const map = {}
    for (const u of (users || []).filter(u => u.role === 'doctor')) {
      map[u.id] = (doctors || []).find(d => d.profile_id === u.id)?.id || ''
    }
    setLinkMap(map)
  }, [users, doctors])

  async function savePerms(e) {
    e.preventDefault()
    const rows = ACCESS_TABS.map(tb => ({
      role: permRole, tab: tb, allowed: !!checked[tb], updated_at: new Date().toISOString(),
    }))
    const { error } = await supabase.from('role_permissions').upsert(rows, { onConflict: 'role,tab' })
    if (error) { showMsg(error.message, true); return }
    await logAudit('update_role_permissions:' + permRole, 'role_permissions', permRole)
    showMsg(ROLE_LABELS[permRole] + ' — permissions saved. They apply on the user\'s next load.')
    loadAccess()
    if (onPermsChanged) onPermsChanged()
  }

  async function saveBranch(u) {
    const branchId = branchMap[u.id] || null
    const { error } = await supabase.from('profiles').update({ branch_id: branchId }).eq('id', u.id)
    if (error) { showMsg(error.message, true); return }
    await logAudit('set_staff_branch', 'profiles', u.id)
    showMsg((u.full_name || 'User') + ' — branch saved')
    onDone()
  }

  async function saveLink(u) {
    const doctorRowId = linkMap[u.id] || ''
    // One account = one doctor row: clear the link everywhere first.
    const { error: clearErr } = await supabase.from('doctors').update({ profile_id: null }).eq('profile_id', u.id)
    if (clearErr) { showMsg(clearErr.message, true); return }
    if (doctorRowId) {
      const { error } = await supabase.from('doctors').update({ profile_id: u.id }).eq('id', doctorRowId)
      if (error) { showMsg(error.message, true); return }
    }
    await logAudit('link_doctor_account', 'doctors', doctorRowId || u.id)
    showMsg((u.full_name || 'User') + ' — doctor account linked')
    onDone()
  }

  async function saveOverride(e) {
    e.preventDefault()
    if (!ovUser) { showMsg('Select a user first', true); return }
    const { error } = await supabase.from('user_tab_overrides').upsert(
      { user_id: ovUser, tab: ovTab, allowed: ovAllowed === 'true' },
      { onConflict: 'user_id,tab' })
    if (error) { showMsg(error.message, true); return }
    await logAudit('set_tab_override', 'user_tab_overrides', ovUser + ':' + ovTab)
    showMsg('Override saved — it beats the role default on next load')
    loadAccess()
  }

  async function deleteOverride(userId, tab) {
    if (!window.confirm('Remove this override? The role default will apply again.')) return
    const { error } = await supabase.from('user_tab_overrides').delete().eq('user_id', userId).eq('tab', tab)
    if (error) { showMsg(error.message, true); return }
    await logAudit('delete_tab_override', 'user_tab_overrides', userId + ':' + tab)
    showMsg('Override removed')
    loadAccess()
  }

  const staffUsers = (users || []).filter(u => u.role !== 'patient')
  const doctorUsers = staffUsers.filter(u => u.role === 'doctor')
  const nameOf = (id) => (users.find(u => u.id === id)?.full_name || (id || '').slice(0, 8))
  const tabLabel = (tb) => tb === 'dashboard' ? 'Dashboard' : tb === 'audit' ? 'Audit Log' : tb.charAt(0).toUpperCase() + tb.slice(1)

  return (
    <div className="mt-6 space-y-6">
      <p className="card text-sm text-slate-500">
        Admin always has full access — these settings only change what doctor, receptionist and store manager see.
        Changes apply when the user reloads /admin. The Role Access and Directory tabs can never be given to another role.
      </p>

      {/* 1. Role permissions */}
      <form onSubmit={savePerms} className="card space-y-3">
        <h2 className="font-bold text-slate-900">1. Role permissions — predefined tab access</h2>
        <div><label className="label">Role</label>
          <select className="input !w-auto" value={permRole} onChange={e => setPermRole(e.target.value)}>
            {EDITABLE_ROLES.map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </select></div>
        <div className="grid gap-2 min-[480px]:grid-cols-2 lg:grid-cols-3">
          {ACCESS_TABS.map(tb => (
            <label key={tb} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700">
              <input type="checkbox" checked={!!checked[tb]} onChange={e => setChecked({ ...checked, [tb]: e.target.checked })} />
              {tabLabel(tb)}
            </label>
          ))}
        </div>
        <button className="btn-primary">Save {ROLE_LABELS[permRole]} permissions</button>
      </form>

      {/* 2. Staff branch */}
      <div className="card space-y-3">
        <h2 className="font-bold text-slate-900">2. Staff branch — limit a user to one branch</h2>
        <p className="text-sm text-slate-500">All branches = the user sees every branch. Pick one branch to limit a receptionist or store manager to it.</p>
        {staffUsers.length === 0 && <p className="text-sm text-slate-500">No staff users yet.</p>}
        {staffUsers.map(u => (
          <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-3 text-sm last:border-0">
            <span className="text-slate-700">{u.full_name || '—'} · <span className="badge-slate">{formatStatus(u.role)}</span></span>
            <span className="flex items-center gap-2">
              <select className="input !w-auto !py-1.5" value={branchMap[u.id] || ''} onChange={e => setBranchMap({ ...branchMap, [u.id]: e.target.value })}>
                <option value="">All branches</option>
                {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <button onClick={() => saveBranch(u)} className="btn-outline !px-3 !py-1.5 !text-xs">Save</button>
            </span>
          </div>
        ))}
      </div>

      {/* 3. Link doctor account */}
      <div className="card space-y-3">
        <h2 className="font-bold text-slate-900">3. Link doctor account — which doctor row is this user?</h2>
        <p className="text-sm text-slate-500">A doctor only sees their own appointments, slots, schedules and records once their login is linked to a doctor row below. Until then they see nothing.</p>
        {doctorUsers.length === 0 && <p className="text-sm text-slate-500">No users with the doctor role yet. Set a user's role to doctor in the Users tab first.</p>}
        {doctorUsers.map(u => (
          <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-3 text-sm last:border-0">
            <span className="text-slate-700">{u.full_name || '—'} · {u.phone || ''}</span>
            <span className="flex items-center gap-2">
              <select className="input !w-auto !py-1.5" value={linkMap[u.id] || ''} onChange={e => setLinkMap({ ...linkMap, [u.id]: e.target.value })}>
                <option value="">Not linked</option>
                {doctors.map(d => <option key={d.id} value={d.id}>{d.name} — {d.specialties || ''}</option>)}
              </select>
              <button onClick={() => saveLink(u)} className="btn-outline !px-3 !py-1.5 !text-xs">Save</button>
            </span>
          </div>
        ))}
      </div>

      {/* 4. Per-user tab override */}
      <form onSubmit={saveOverride} className="card space-y-3">
        <h2 className="font-bold text-slate-900">4. Per-user tab override — beats the role default</h2>
        <div className="grid gap-3 min-[480px]:grid-cols-3">
          <div><label className="label">User</label>
            <select className="input" value={ovUser} onChange={e => setOvUser(e.target.value)} required>
              <option value="">Select staff user</option>
              {staffUsers.map(u => <option key={u.id} value={u.id}>{u.full_name || u.id.slice(0, 8)} — {formatStatus(u.role)}</option>)}
            </select></div>
          <div><label className="label">Tab</label>
            <select className="input" value={ovTab} onChange={e => setOvTab(e.target.value)}>
              {ACCESS_TABS.map(tb => <option key={tb} value={tb}>{tabLabel(tb)}</option>)}
            </select></div>
          <div><label className="label">Access</label>
            <select className="input" value={ovAllowed} onChange={e => setOvAllowed(e.target.value)}>
              <option value="true">Allow</option>
              <option value="false">Block</option>
            </select></div>
        </div>
        <button className="btn-primary">Save override</button>
        {ovRows.length > 0 && (
          <div className="mt-2 !p-0">
            {ovRows.map(o => (
              <div key={o.user_id + ':' + o.tab} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm last:border-0">
                <span className="text-slate-700">{nameOf(o.user_id)} · {tabLabel(o.tab)} · <span className={o.allowed ? 'badge-green' : 'badge-amber'}>{o.allowed ? 'Allowed' : 'Blocked'}</span></span>
                <button type="button" onClick={() => deleteOverride(o.user_id, o.tab)} className="btn-danger !px-3 !py-1.5 !text-xs">Remove</button>
              </div>
            ))}
          </div>
        )}
      </form>
    </div>
  )
}
