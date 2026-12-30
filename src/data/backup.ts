import { utils, writeFile, read, type WorkBook } from 'xlsx'
import { db } from './db'

function download(name: string, content: string, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = name; anchor.click(); URL.revokeObjectURL(url)
}

export async function exportJsonBackup() {
  const payload = { exportedAt: new Date().toISOString(), settings: await db.settings.toArray(), invoices: await db.invoices.toArray(), journalEntries: await db.journalEntries.toArray(), items: await db.items.toArray() }
  download(`watheeq-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2), 'application/json')
}

export async function exportExcelBackup() {
  const workbook: WorkBook = utils.book_new()
  const [invoices, journals, items] = await Promise.all([db.invoices.toArray(), db.journalEntries.toArray(), db.items.toArray()])
  utils.book_append_sheet(workbook, utils.json_to_sheet(invoices), 'الفواتير')
  utils.book_append_sheet(workbook, utils.json_to_sheet(journals.flatMap((entry) => entry.lines.map((line) => ({ القيد: entry.id, التاريخ: entry.date, الحساب: line.accountName, المدين: line.debit, الدائن: line.credit, العملة: line.currency })))), 'القيود')
  utils.book_append_sheet(workbook, utils.json_to_sheet(items), 'المخزون')
  writeFile(workbook, `watheeq-backup-${new Date().toISOString().slice(0, 10)}.xlsx`)
}

export async function importJsonBackup(file: File) {
  const payload = JSON.parse(await file.text()) as { settings?: unknown[]; invoices?: unknown[]; journalEntries?: unknown[]; items?: unknown[] }
  await db.transaction('rw', [db.settings, db.invoices, db.journalEntries, db.items], async () => {
    if (payload.settings?.length) await db.settings.bulkPut(payload.settings as never[])
    if (payload.invoices?.length) await db.invoices.bulkPut(payload.invoices as never[])
    if (payload.journalEntries?.length) await db.journalEntries.bulkPut(payload.journalEntries as never[])
    if (payload.items?.length) await db.items.bulkPut(payload.items as never[])
  })
}

export async function importExcelBackup(file: File) {
  const workbook = read(await file.arrayBuffer())
  const sheet = workbook.Sheets['المخزون'] || workbook.Sheets[workbook.SheetNames[0]]
  if (!sheet) throw new Error('ملف Excel لا يحتوي على ورقة قابلة للاستيراد')
  const rows = utils.sheet_to_json(sheet) as Array<Record<string, unknown>>
  await db.items.bulkPut(rows.map((row, index) => ({ id: String(row.id || `import-${index}`), name: String(row.name || row['الاسم'] || 'صنف مستورد'), sku: String(row.sku || row['الرمز'] || `IMP-${index}`), category: String(row.category || row['التصنيف'] || 'عام'), priceUsd: Number(row.priceUsd || row['سعر البيع'] || 0), stock: Number(row.stock || row['الكمية'] || 0), unit: String(row.unit || 'قطعة'), reorderLevel: Number(row.reorderLevel || 0) })))
}
