import { db } from './db'

export type SyncState = 'online' | 'offline' | 'syncing' | 'error'

export async function syncPendingOperations(apiBase = import.meta.env.VITE_API_BASE_URL || 'https://watheeq.elomary-sh.workers.dev/api') {
  if (!navigator.onLine) return { state: 'offline' as SyncState, synced: 0 }
  const pending = await db.syncQueue.orderBy('createdAt').toArray()
  if (!pending.length) return { state: 'online' as SyncState, synced: 0 }
  try {
    const response = await fetch(`${apiBase}/sync`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ operations: pending }) })
    if (!response.ok) throw new Error(`sync_${response.status}`)
    await db.transaction('rw', db.syncQueue, async () => { await db.syncQueue.bulkDelete(pending.map((operation) => operation.id!)) })
    await db.invoices.where('id').anyOf(pending.filter((x) => x.entity === 'invoice').map((x) => x.entityId)).modify({ synced: true })
    await db.journalEntries.where('id').anyOf(pending.filter((x) => x.entity === 'journal-entry').map((x) => x.entityId)).modify({ synced: true })
    return { state: 'online' as SyncState, synced: pending.length }
  } catch { return { state: 'error' as SyncState, synced: 0 } }
}

export function registerSyncListener(onState: (state: SyncState) => void) {
  const sync = async () => { onState('syncing'); const result = await syncPendingOperations(); onState(result.state) }
  window.addEventListener('online', sync)
  window.addEventListener('offline', () => onState('offline'))
  return () => { window.removeEventListener('online', sync) }
}
