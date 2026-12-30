import Dexie, { type Table } from 'dexie'
import type { Currency, JournalLine } from '../domain/accounting'

export type BusinessType = 'pos' | 'wholesale' | 'exchange'

export type BusinessSettings = {
  id: 'current'
  businessName: string
  businessType: BusinessType
  baseCurrency: Currency
  licenseKey: string
  activatedAt: string
  exchangeRates: Record<Currency, number>
  logoUrl?: string
}

export type StoredInvoice = {
  id: string
  invoiceNumber: string
  invoiceType: 'sale' | 'purchase' | 'receipt'
  contactId?: string
  total: number
  currency: Currency
  paymentStatus: 'paid' | 'partial' | 'credit'
  payments: Array<{ method: 'cash' | 'sham-cash' | 'debt'; amount: number; currency: Currency }>
  lines: Array<{ itemId: string; name: string; quantity: number; unitPrice: number }>
  createdAt: string
  synced: boolean
}

export type StoredJournalEntry = {
  id: string
  description: string
  date: string
  lines: JournalLine[]
  sourceId: string
  synced: boolean
}

export type StoredItem = {
  id: string
  name: string
  sku: string
  category: string
  priceUsd: number
  stock: number
  unit: string
  reorderLevel: number
}

export type SyncOperation = {
  id?: number
  operationId: string
  entity: 'invoice' | 'journal-entry' | 'item' | 'settings'
  entityId: string
  payload: unknown
  createdAt: string
  attempts: number
  lastError?: string
}

export class WatheeqDB extends Dexie {
  settings!: Table<BusinessSettings, string>
  invoices!: Table<StoredInvoice, string>
  journalEntries!: Table<StoredJournalEntry, string>
  items!: Table<StoredItem, string>
  syncQueue!: Table<SyncOperation, number>

  constructor() {
    super('watheeq-local')
    this.version(1).stores({
      settings: 'id',
      invoices: 'id, invoiceNumber, invoiceType, createdAt, synced',
      journalEntries: 'id, date, sourceId, synced',
      items: 'id, sku, category, name',
      syncQueue: '++id, operationId, entity, entityId, createdAt',
    })
  }
}

export const db = new WatheeqDB()

export const defaultItems: StoredItem[] = [
  { id: 'p1', name: 'مياه معدنية 1.5 لتر', sku: 'WTR-1500', category: 'مشروبات', priceUsd: 1.25, stock: 48, unit: 'كرتونة', reorderLevel: 10 },
  { id: 'p2', name: 'أرز بسمتي فاخر 5 كغ', sku: 'RCE-5000', category: 'مواد غذائية', priceUsd: 8.5, stock: 17, unit: 'كيس', reorderLevel: 6 },
  { id: 'p3', name: 'زيت دوار الشمس 1 لتر', sku: 'OIL-1000', category: 'مواد غذائية', priceUsd: 2.95, stock: 32, unit: 'عبوة', reorderLevel: 8 },
  { id: 'p4', name: 'مناديل ورقية ناعمة', sku: 'TIS-100', category: 'منزلية', priceUsd: 1.75, stock: 9, unit: 'علبة', reorderLevel: 10 },
  { id: 'p5', name: 'سكر أبيض 1 كغ', sku: 'SUG-1000', category: 'مواد غذائية', priceUsd: 1.4, stock: 26, unit: 'كيس', reorderLevel: 8 },
  { id: 'p6', name: 'قهوة عربية محمصة', sku: 'COF-250', category: 'مشروبات', priceUsd: 4.2, stock: 14, unit: 'علبة', reorderLevel: 5 },
]

export async function seedDatabase() {
  if ((await db.items.count()) === 0) await db.items.bulkAdd(defaultItems)
  if (!(await db.settings.get('current'))) {
    await db.settings.add({
      id: 'current', businessName: 'متجر الميرة', businessType: 'pos', baseCurrency: 'USD',
      licenseKey: 'DEMO-LOCAL', activatedAt: new Date().toISOString(), exchangeRates: { USD: 1, SYP: 13500, TRY: 35 },
    })
  }
}
