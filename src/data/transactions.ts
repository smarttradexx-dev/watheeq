import { assertBalancedJournal, type Currency, type JournalLine } from '../domain/accounting'
import { db, type StoredInvoice, type StoredItem } from './db'

export type PaymentAllocation = { method: 'cash' | 'sham-cash' | 'debt'; amount: number; currency: Currency }

type SaleInput = {
  lines: Array<{ item: StoredItem; quantity: number }>
  payments: PaymentAllocation[]
  currency: Currency
  contactId?: string
}

function id(prefix: string) { return `${prefix}-${crypto.randomUUID()}` }

export async function postSale(input: SaleInput) {
  if (!input.lines.length) throw new Error('لا يمكن تسجيل فاتورة فارغة')
  const total = input.lines.reduce((sum, line) => sum + line.item.priceUsd * line.quantity, 0)
  const paid = input.payments.reduce((sum, payment) => sum + payment.amount, 0)
  if (Math.abs(paid - total) > 0.000001) throw new Error('مجموع الدفعات يجب أن يساوي إجمالي الفاتورة')

  const invoiceId = id('INV')
  const journalId = id('JE')
  const lines: JournalLine[] = input.payments.map((payment) => ({
    accountId: payment.method === 'cash' ? `cash-${payment.currency.toLowerCase()}` : payment.method === 'sham-cash' ? `sham-cash-${payment.currency.toLowerCase()}` : 'receivables',
    accountName: payment.method === 'cash' ? `الصندوق النقدي ${payment.currency}` : payment.method === 'sham-cash' ? `شام كاش ${payment.currency}` : 'ذمم العملاء',
    debit: payment.amount, credit: 0, currency: payment.currency,
  }))
  lines.push({ accountId: 'sales', accountName: 'إيرادات المبيعات', debit: 0, credit: total, currency: input.currency })
  assertBalancedJournal(lines)

  const invoice: StoredInvoice = {
    id: invoiceId, invoiceNumber: invoiceId.replace('INV-', 'INV-'), invoiceType: 'sale', contactId: input.contactId,
    total, currency: input.currency, paymentStatus: input.payments.some((p) => p.method === 'debt') ? 'partial' : 'paid',
    payments: input.payments, lines: input.lines.map(({ item, quantity }) => ({ itemId: item.id, name: item.name, quantity, unitPrice: item.priceUsd })),
    createdAt: new Date().toISOString(), synced: false,
  }
  await db.transaction('rw', [db.invoices, db.journalEntries, db.items, db.syncQueue], async () => {
    await db.invoices.add(invoice)
    await db.journalEntries.add({ id: journalId, description: `مبيعات ${invoice.invoiceNumber}`, date: invoice.createdAt, lines, sourceId: invoiceId, synced: false })
    for (const line of input.lines) {
      const item = await db.items.get(line.item.id)
      if (!item || item.stock < line.quantity) throw new Error(`الكمية غير متوفرة للصنف: ${line.item.name}`)
      await db.items.update(item.id, { stock: item.stock - line.quantity })
    }
    await db.syncQueue.bulkAdd([
      { operationId: id('SYNC'), entity: 'invoice', entityId: invoiceId, payload: invoice, createdAt: invoice.createdAt, attempts: 0 },
      { operationId: id('SYNC'), entity: 'journal-entry', entityId: journalId, payload: { id: journalId, lines }, createdAt: invoice.createdAt, attempts: 0 },
    ])
  })
  return invoice
}

export async function postPurchase(input: SaleInput) {
  if (!input.lines.length) throw new Error('لا يمكن تسجيل فاتورة شراء فارغة')
  const total = input.lines.reduce((sum, line) => sum + line.item.priceUsd * line.quantity, 0)
  const paid = input.payments.reduce((sum, payment) => sum + payment.amount, 0)
  if (Math.abs(paid - total) > 0.000001) throw new Error('مجموع دفعات الشراء يجب أن يساوي الإجمالي')
  const invoiceId = id('PUR')
  const journalId = id('JE')
  const lines: JournalLine[] = [{ accountId: 'inventory', accountName: 'المخزون', debit: total, credit: 0, currency: input.currency }]
  lines.push(...input.payments.map((payment) => ({ accountId: payment.method === 'cash' ? `cash-${payment.currency.toLowerCase()}` : payment.method === 'sham-cash' ? `sham-cash-${payment.currency.toLowerCase()}` : 'payables', accountName: payment.method === 'cash' ? `الصندوق النقدي ${payment.currency}` : payment.method === 'sham-cash' ? `شام كاش ${payment.currency}` : 'ذمم الموردين', debit: 0, credit: payment.amount, currency: payment.currency })))
  assertBalancedJournal(lines)
  const invoice: StoredInvoice = { id: invoiceId, invoiceNumber: invoiceId, invoiceType: 'purchase', contactId: input.contactId, total, currency: input.currency, paymentStatus: input.payments.some((p) => p.method === 'debt') ? 'partial' : 'paid', payments: input.payments, lines: input.lines.map(({ item, quantity }) => ({ itemId: item.id, name: item.name, quantity, unitPrice: item.priceUsd })), createdAt: new Date().toISOString(), synced: false }
  await db.transaction('rw', [db.invoices, db.journalEntries, db.items, db.syncQueue], async () => {
    await db.invoices.add(invoice)
    await db.journalEntries.add({ id: journalId, description: `مشتريات ${invoice.invoiceNumber}`, date: invoice.createdAt, lines, sourceId: invoiceId, synced: false })
    for (const line of input.lines) { const item = await db.items.get(line.item.id); if (item) await db.items.update(item.id, { stock: item.stock + line.quantity }) }
    await db.syncQueue.bulkAdd([{ operationId: id('SYNC'), entity: 'invoice', entityId: invoiceId, payload: invoice, createdAt: invoice.createdAt, attempts: 0 }, { operationId: id('SYNC'), entity: 'journal-entry', entityId: journalId, payload: { id: journalId, lines }, createdAt: invoice.createdAt, attempts: 0 }])
  })
  return invoice
}

export async function postReceipt(amount: number, method: PaymentAllocation['method'], currency: Currency = 'USD', contactId?: string) {
  if (amount <= 0) throw new Error('قيمة القبض يجب أن تكون أكبر من صفر')
  const invoiceId = id('REC')
  const journalId = id('JE')
  const lines: JournalLine[] = [{ accountId: method === 'cash' ? `cash-${currency.toLowerCase()}` : `sham-cash-${currency.toLowerCase()}`, accountName: method === 'cash' ? `الصندوق النقدي ${currency}` : `شام كاش ${currency}`, debit: amount, credit: 0, currency }, { accountId: 'receivables', accountName: 'ذمم العملاء', debit: 0, credit: amount, currency }]
  assertBalancedJournal(lines)
  const invoice: StoredInvoice = { id: invoiceId, invoiceNumber: invoiceId, invoiceType: 'receipt', contactId, total: amount, currency, paymentStatus: 'paid', payments: [{ method, amount, currency }], lines: [], createdAt: new Date().toISOString(), synced: false }
  await db.transaction('rw', [db.invoices, db.journalEntries, db.syncQueue], async () => { await db.invoices.add(invoice); await db.journalEntries.add({ id: journalId, description: `قبض ${invoice.invoiceNumber}`, date: invoice.createdAt, lines, sourceId: invoiceId, synced: false }); await db.syncQueue.bulkAdd([{ operationId: id('SYNC'), entity: 'invoice', entityId: invoiceId, payload: invoice, createdAt: invoice.createdAt, attempts: 0 }, { operationId: id('SYNC'), entity: 'journal-entry', entityId: journalId, payload: { id: journalId, lines }, createdAt: invoice.createdAt, attempts: 0 }]) })
  return invoice
}
