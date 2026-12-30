import { describe, expect, it } from 'vitest'
import { assertBalancedJournal, isBalancedJournal, journalTotals } from './accounting'

describe('double-entry accounting', () => {
  const balancedLines = [
    { accountId: 'cash', accountName: 'الصندوق', debit: 125, credit: 0, currency: 'USD' as const },
    { accountId: 'sales', accountName: 'المبيعات', debit: 0, credit: 125, currency: 'USD' as const },
  ]

  it('detects a balanced journal', () => {
    expect(isBalancedJournal(balancedLines)).toBe(true)
    expect(journalTotals(balancedLines)).toEqual({ debit: 125, credit: 125 })
    expect(assertBalancedJournal(balancedLines)).toBe(true)
  })

  it('rejects an unbalanced journal', () => {
    expect(isBalancedJournal([{ ...balancedLines[0], debit: 124 }, balancedLines[1]])).toBe(false)
    expect(() => assertBalancedJournal([{ ...balancedLines[0], debit: 124 }, balancedLines[1]])).toThrow('القيد غير متوازن')
  })
})
