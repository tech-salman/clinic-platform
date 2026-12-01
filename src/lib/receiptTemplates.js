// Printable A4 receipt / invoice templates (Step 27).
// No dependencies and no PDF library: each function opens a new
// window with a complete standalone HTML document and opens the
// browser print dialog, so the user picks "Save as PDF" to
// download the PDF. Call directly from a click handler so the
// popup is allowed. Returns false when the popup was blocked.

function escapeHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function money(n) {
  return 'Rs. ' + Number(n || 0).toLocaleString('en-PK')
}

function shortId(id) {
  return id ? String(id).slice(0, 8).toUpperCase() : '—'
}

function fmtDate(ts) {
  if (!ts) return '—'
  const d = String(ts).slice(0, 10)
  const t = String(ts).slice(11, 16)
  return t ? d + ' ' + t : d
}

const BASE_CSS = `
  @page { size: A4; margin: 16mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; margin: 0; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0f766e; padding-bottom: 16px; }
  .clinic { font-size: 24px; font-weight: bold; color: #0f766e; }
  .clinic-sub { font-size: 12px; color: #64748b; margin-top: 4px; line-height: 1.5; }
  .doc-title { text-align: right; }
  .doc-title h1 { font-size: 26px; letter-spacing: 2px; color: #0f766e; margin: 0; }
  .doc-title p { font-size: 12px; color: #64748b; margin: 4px 0 0; }
  .meta { display: flex; justify-content: space-between; gap: 24px; margin-top: 20px; }
  .meta h3 { font-size: 11px; letter-spacing: 1px; text-transform: uppercase; color: #64748b; margin: 0 0 6px; }
  .meta p { font-size: 13px; line-height: 1.6; margin: 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 24px; font-size: 13px; }
  th { text-align: left; background: #f0fdfa; color: #0f766e; padding: 10px 8px; border-bottom: 2px solid #0f766e; }
  td { padding: 10px 8px; border-bottom: 1px solid #e2e8f0; }
  td.num, th.num { text-align: right; }
  .totals { margin-left: auto; width: 260px; margin-top: 16px; font-size: 13px; }
  .totals .row { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #e2e8f0; }
  .totals .grand { font-size: 16px; font-weight: bold; color: #0f766e; border-bottom: none; }
  .pay { margin-top: 24px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 16px; font-size: 13px; line-height: 1.7; }
  .pay h3 { font-size: 11px; letter-spacing: 1px; text-transform: uppercase; color: #64748b; margin: 0 0 6px; }
  .footer { margin-top: 32px; border-top: 1px solid #e2e8f0; padding-top: 12px; font-size: 12px; color: #64748b; line-height: 1.6; text-align: center; }
  .sig { margin-top: 56px; display: flex; justify-content: flex-end; font-size: 13px; }
  .sig .line { border-top: 1px solid #334155; padding-top: 6px; width: 220px; text-align: center; }
`

function openDoc(html) {
  const w = window.open('', '_blank')
  if (!w) return false
  w.document.write(html)
  w.document.close()
  w.focus()
  // Let the document render before opening the print dialog.
  setTimeout(() => { try { w.print() } catch { /* window closed */ } }, 300)
  return true
}

function docShell({ title, docNo, date, clinicName, clinicLines, billedTo, bodyHtml, metaLabel = 'Billed to', metaExtra = '' }) {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>${escapeHtml(title)} ${escapeHtml(docNo)}</title><style>${BASE_CSS}</style></head>
<body>
  <div class="header">
    <div>
      <div class="clinic">${escapeHtml(clinicName)}</div>
      <div class="clinic-sub">${clinicLines}</div>
    </div>
    <div class="doc-title">
      <h1>${escapeHtml(title)}</h1>
      <p>No: ${escapeHtml(docNo)}</p>
      <p>Date: ${escapeHtml(date)}</p>
    </div>
  </div>
  <div class="meta">
    <div>
      <h3>${escapeHtml(metaLabel)}</h3>
      <p>${billedTo}</p>
    </div>
    ${metaExtra}
  </div>
  ${bodyHtml}
  <div class="footer">
    Thank you for visiting ${escapeHtml(clinicName)}.<br />
    This is a computer-generated document. Manual payment — please keep the transaction ID for your records.
  </div>
</body>
</html>`
}

function billedToHtml(patient) {
  const lines = []
  if (patient?.full_name) lines.push(escapeHtml(patient.full_name))
  if (patient?.email) lines.push(escapeHtml(patient.email))
  if (patient?.phone) lines.push(escapeHtml(patient.phone))
  if (patient?.address) lines.push(escapeHtml(patient.address))
  return lines.length ? lines.join('<br />') : '—'
}

// Receipt for a pharmacy order: full items table + payment block.
// items: [{ name, quantity, price, lineTotal }] (lineTotal computed
// here when missing). payment: the payment row for this order, if any.
export function openReceipt(order, { patient = null, items = [], payment = null, branch = null } = {}) {
  const clinicName = branch?.name || 'Sehat Clinic'
  const clinicLines = [branch?.address, branch?.phone].filter(Boolean).map(escapeHtml).join('<br />')
    || 'Main Branch, Multan<br />Phone: 03001234567'
  const lines = items.map(i => ({
    name: i.name || 'Product',
    qty: Number(i.quantity || 0),
    price: Number(i.price || 0),
    lineTotal: Number(i.lineTotal ?? (Number(i.quantity || 0) * Number(i.price || 0))),
  }))
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0)
  const total = Number(order?.total ?? subtotal)
  const rows = lines.length
    ? lines.map(l => `<tr><td>${escapeHtml(l.name)}</td><td class="num">${l.qty} × ${money(l.price)}</td><td class="num">${money(l.lineTotal)}</td></tr>`).join('')
    : `<tr><td colspan="3">No items on this order.</td></tr>`
  const address = order?.address || patient?.address || ''
  const bodyHtml = `
  ${address ? `<div class="meta"><div><h3>Delivery address</h3><p>${escapeHtml(address)}</p></div></div>` : ''}
  <table>
    <thead><tr><th>Item</th><th class="num">Qty × Price</th><th class="num">Amount</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="totals">
    <div class="row"><span>Subtotal</span><span>${money(subtotal)}</span></div>
    <div class="row grand"><span>Total</span><span>${money(total)}</span></div>
  </div>
  <div class="pay">
    <h3>Payment</h3>
    ${payment
      ? `Method: ${escapeHtml(payment.method || '—')}<br />Transaction ID: ${escapeHtml(payment.transaction_id || '—')}<br />Status: ${escapeHtml(payment.status || '—')}<br />Amount: ${money(payment.amount ?? total)}`
      : `Order status: ${escapeHtml(order?.status || '—')}<br />Amount: ${money(total)}`}
  </div>`
  return openDoc(docShell({
    title: 'RECEIPT',
    docNo: 'RCPT-' + shortId(order?.id),
    date: fmtDate(order?.created_at),
    clinicName,
    clinicLines,
    billedTo: billedToHtml(patient),
    bodyHtml,
  }))
}

// Invoice for a payment: one line describing the order + amount.
// order: the linked order row (may be null for appointment payments).
export function openInvoice(payment, { order = null, patient = null, branch = null } = {}) {
  const clinicName = branch?.name || 'Sehat Clinic'
  const clinicLines = [branch?.address, branch?.phone].filter(Boolean).map(escapeHtml).join('<br />')
    || 'Main Branch, Multan<br />Phone: 03001234567'
  const desc = order
    ? `Pharmacy order ${shortId(order.id)} — ${order.status || ''}`.trim()
    : 'Clinic payment'
  const amount = Number(payment?.amount ?? order?.total ?? 0)
  const bodyHtml = `
  <table>
    <thead><tr><th>Description</th><th class="num">Amount</th></tr></thead>
    <tbody><tr><td>${escapeHtml(desc)}</td><td class="num">${money(amount)}</td></tr></tbody>
  </table>
  <div class="totals">
    <div class="row grand"><span>Total</span><span>${money(amount)}</span></div>
  </div>
  <div class="pay">
    <h3>Payment</h3>
    Method: ${escapeHtml(payment?.method || '—')}<br />Transaction ID: ${escapeHtml(payment?.transaction_id || '—')}<br />Status: ${escapeHtml(payment?.status || '—')}
    ${order ? `<br />Order No: ${escapeHtml(shortId(order.id))} · Order status: ${escapeHtml(order.status || '—')}` : ''}
  </div>`
  return openDoc(docShell({
    title: 'INVOICE',
    docNo: 'INV-' + shortId(payment?.id),
    date: fmtDate(payment?.created_at),
    clinicName,
    clinicLines,
    billedTo: billedToHtml(patient),
    bodyHtml,
  }))
}

// Prescription / report for a patient record: medicines table + notes.
// record: the patient_records row; medicines is a jsonb array of
// {name, dose, duration}. Old records have no medicines — their
// content is shown as free text instead of a medicines table.
export function openRecord(record, { patient = null, doctor = null, branch = null } = {}) {
  const clinicName = branch?.name || 'Sehat Clinic'
  const clinicLines = [branch?.address, branch?.phone].filter(Boolean).map(escapeHtml).join('<br />')
    || 'Main Branch, Multan<br />Phone: 03001234567'
  const isPrescription = (record?.type || 'prescription') === 'prescription'
  const meds = Array.isArray(record?.medicines)
    ? record.medicines.filter(m => m && (m.name || '').trim())
    : []
  const notes = (record?.content || '').trim()
  const medRows = meds.map((m, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(m.name)}</td><td>${escapeHtml(m.dose || '—')}</td><td>${escapeHtml(m.duration || '—')}</td></tr>`).join('')
  const doctorHtml = doctor
    ? `${escapeHtml(doctor.name || '—')}${doctor.specialties ? '<br />' + escapeHtml(doctor.specialties) : ''}`
    : '—'
  let bodyHtml = ''
  if (meds.length) {
    bodyHtml += `
  <table>
    <thead><tr><th>#</th><th>Medicine</th><th>Dose</th><th>Duration</th></tr></thead>
    <tbody>${medRows}</tbody>
  </table>`
    if (notes) {
      bodyHtml += `
  <div class="pay">
    <h3>Notes</h3>
    ${escapeHtml(notes).replace(/\n/g, '<br />')}
  </div>`
    }
  } else if (notes) {
    // Old record without structured medicines: show its content as
    // free text instead of an empty medicines table.
    bodyHtml += `
  <div class="pay">
    <h3>Details</h3>
    ${escapeHtml(notes).replace(/\n/g, '<br />')}
  </div>`
  } else {
    bodyHtml += `
  <p style="margin-top: 24px; font-size: 13px; color: #64748b;">No medicines or notes on this record.</p>`
  }
  if (record?.file_url) {
    bodyHtml += `
  <div class="pay">
    <h3>Attached file</h3>
    <a href="${escapeHtml(record.file_url)}">${escapeHtml(record.file_url)}</a>
  </div>`
  }
  bodyHtml += `
  <div class="sig"><div class="line">Doctor's signature</div></div>`
  return openDoc(docShell({
    title: isPrescription ? 'PRESCRIPTION' : 'REPORT',
    docNo: 'REC-' + shortId(record?.id),
    date: fmtDate(record?.created_at),
    clinicName,
    clinicLines,
    metaLabel: 'Patient',
    metaExtra: `<div><h3>Doctor</h3><p>${doctorHtml}</p></div>`,
    billedTo: billedToHtml(patient),
    bodyHtml,
  }))
}
