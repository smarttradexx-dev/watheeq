export type Currency = 'USD' | 'SYP' | 'TRY'

export type JournalLine = {
  accountId: string
  accountName: string
  debit: number
  credit: number
  currency: Currency
}

export type JournalEntry = {
  id: string
  description: string
  date: string
  lines: JournalLine[]
}

const EPSILON = 0.000001

export function journalTotals(lines: JournalLine[]) {
  return lines.reduce(
    (totals, line) => ({
      debit: totals.debit + line.debit,
      credit: totals.credit + line.credit,
    }),
    { debit: 0, credit: 0 },
  )
}

export function isBalancedJournal(lines: JournalLine[]) {
  const { debit, credit } = journalTotals(lines)
  return Math.abs(debit - credit) < EPSILON && lines.length > 1
}

export function assertBalancedJournal(lines: JournalLine[]) {
  if (!isBalancedJournal(lines)) {
    const { debit, credit } = journalTotals(lines)
    throw new Error(`القيد غير متوازن: المدين ${debit} لا يساوي الدائن ${credit}`)
  }
  return true
}

export function formatMoney(value: number, currency: Currency = 'USD') {
  const symbol = currency === 'USD' ? '$' : currency === 'TRY' ? '₺' : 'ل.س'
  return `${new Intl.NumberFormat('ar-SY', { maximumFractionDigits: currency === 'SYP' ? 0 : 2 }).format(value)} ${symbol}`
}

export function createSaleJournal(total: number, paymentAccount: string, date = new Date().toISOString()): JournalEntry {
  const lines: JournalLine[] = [
    { accountId: paymentAccount, accountName: 'حساب التحصيل', debit: total, credit: 0, currency: 'USD' },
    { accountId: 'sales', accountName: 'إيرادات المبيعات', debit: 0, credit: total, currency: 'USD' },
  ]
  assertBalancedJournal(lines)
  return { id: `JE-${Date.now()}`, description: 'قيد مبيعات', date, lines }
}
