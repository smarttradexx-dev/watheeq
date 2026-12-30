type PrintLine = { name: string; quantity: number; unitPrice: number }
const esc = (value: string) => value.replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#039;', '"': '&quot;' }[char] || char))

function openPrintWindow(title: string, body: string, size: '80mm' | 'A4') {
  const popup = window.open('', '_blank', 'width=900,height=700')
  if (!popup) throw new Error('يرجى السماح بفتح نافذة الطباعة')
  popup.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(title)}</title><style>@page{size:${size};margin:${size === '80mm' ? '5mm' : '14mm'}}*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#172d40;margin:0;line-height:1.7}h1{font-size:${size === '80mm' ? '18px' : '25px'};margin:0 0 3px}.muted{color:#70808a;font-size:11px}.head{display:flex;justify-content:space-between;border-bottom:2px solid #0d9488;padding-bottom:12px;margin-bottom:18px}.brand{color:#0f2942;font-weight:bold}.brand b{color:#0d9488}.meta{font-size:11px}.total{font-size:18px;font-weight:bold;color:#0d9488}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{font-size:11px;text-align:right;padding:7px 4px;border-bottom:1px solid #e4eaec}th{color:#647681;background:#f5f8f8}.footer{margin-top:25px;text-align:center;color:#7c8b92;font-size:10px}@media print{button{display:none}}</style></head><body>${body}</body></html>`)
  popup.document.close(); popup.focus(); window.setTimeout(() => popup.print(), 250)
}

export function printInvoice(lines: PrintLine[], total: number, format: '80mm' | 'A4' = 'A4') {
  const rows = lines.map((line) => `<tr><td>${esc(line.name)}</td><td>${line.quantity}</td><td>${line.unitPrice.toFixed(2)}</td><td>${(line.quantity * line.unitPrice).toFixed(2)}</td></tr>`).join('')
  openPrintWindow('فاتورة وَثيق', `<div class="head"><div><h1>وَثيق</h1><div class="muted">برمجة وتطوير AoSoftware</div></div><div class="meta">فاتورة بيع<br>${new Date().toLocaleString('ar-SY')}</div></div><table><thead><tr><th>الصنف</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>${rows}</tbody></table><p class="total">الإجمالي: $ ${total.toFixed(2)}</p><div class="footer">شكراً لثقتكم</div>`, format)
}

export function shareStatementViaWhatsApp(name: string, balance: string) {
  const text = `كشف حساب — ${name}%0Aالرصيد الحالي: ${balance}%0Aصادر من نظام وَثيق — برمجة وتطوير AoSoftware`
  window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer')
}
