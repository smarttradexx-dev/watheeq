import { Hono, type Context } from 'hono'
import { cors } from 'hono/cors'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'

export type Env = {
  Bindings: {
    DB: D1Database
    SESSION_SECRET: string
    AO_DEVELOPER_PASSWORD: string
    INTEGRATION_ENCRYPTION_KEY: string
    WHATSAPP_VERIFY_TOKEN?: string
    APP_ORIGIN?: string
  }
}

type User = { id: string; username: string; role: 'admin' | 'user'; business_id: string | null }
type WhatsAppConfig = { provider: 'cloud' | 'ultramsg'; token: string; instanceId?: string; phoneNumberId?: string; verifyToken?: string }

const app = new Hono<Env>()
app.use('/api/*', cors({ origin: (origin) => origin || '*', credentials: true }))
const encoder = new TextEncoder()
const decoder = new TextDecoder()
const ITERATIONS = 120_000

function bytesToB64(bytes: ArrayBuffer | Uint8Array) { const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes); let binary = ''; for (const byte of view) binary += String.fromCharCode(byte); return btoa(binary) }
function b64ToBytes(value: string) { const binary = atob(value); return Uint8Array.from(binary, (char) => char.charCodeAt(0)) }
function b64Url(value: string) { return btoa(value).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '') }
function fromB64Url(value: string) { return atob(value.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - (value.length % 4)) % 4)) }
function timingSafeEqual(a: string, b: string) { if (a.length !== b.length) return false; let result = 0; for (let index = 0; index < a.length; index += 1) result |= a.charCodeAt(index) ^ b.charCodeAt(index); return result === 0 }

async function hashPassword(password: string, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const hash = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' }, key, 256)
  return `pbkdf2$${ITERATIONS}$${bytesToB64(salt)}$${bytesToB64(hash)}`
}
async function verifyPassword(password: string, stored: string) { const [, iterations, salt, hash] = stored.split('$'); if (!iterations || !salt || !hash) return false; const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']); const derived = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: b64ToBytes(salt), iterations: Number(iterations), hash: 'SHA-256' }, key, 256); return timingSafeEqual(bytesToB64(derived), hash) }

async function sign(value: string, secret: string) { const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return bytesToB64(await crypto.subtle.sign('HMAC', key, encoder.encode(value))) }
async function issueSession(user: User, secret: string) { const payload = b64Url(JSON.stringify({ sub: user.id, username: user.username, role: user.role, exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 14 })); return `${payload}.${await sign(payload, secret)}` }
async function readSession(c: Context<{ Bindings: Env['Bindings'] }>): Promise<User | null> {
  const token = getCookie(c, 'watheeq_session'); if (!token) return null
  const [payload, signature] = token.split('.'); if (!payload || !signature || !timingSafeEqual(signature, await sign(payload, c.env.SESSION_SECRET))) return null
  try { const data = JSON.parse(fromB64Url(payload)) as { sub: string; exp: number }; if (data.exp < Math.floor(Date.now() / 1000)) return null; return await c.env.DB.prepare('SELECT id, username, role, business_id FROM users WHERE id = ? AND is_active = 1').bind(data.sub).first<User>() } catch { return null }
}
async function requireUser(c: any) { const user = await readSession(c); if (!user) return { response: c.json({ error: 'غير مصرح' }, 401) }; return { user } }

async function deriveIntegrationKey(secret: string) { return crypto.subtle.digest('SHA-256', encoder.encode(secret)) }
async function encryptSecret(value: string, secret: string) { const iv = crypto.getRandomValues(new Uint8Array(12)); const key = await crypto.subtle.importKey('raw', await deriveIntegrationKey(secret), 'AES-GCM', false, ['encrypt']); const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(value)); return `${bytesToB64(iv)}.${bytesToB64(ciphertext)}` }
async function decryptSecret(value: string, secret: string) { const [iv, ciphertext] = value.split('.'); const key = await crypto.subtle.importKey('raw', await deriveIntegrationKey(secret), 'AES-GCM', false, ['decrypt']); const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(iv) }, key, b64ToBytes(ciphertext)); return decoder.decode(plaintext) }

async function getWhatsAppConfig(env: Env['Bindings']) {
  const row = await env.DB.prepare('SELECT provider, token_encrypted, instance_id, phone_number_id, verify_token_encrypted FROM whatsapp_integrations WHERE id = ?').bind('current').first<{ provider: 'cloud' | 'ultramsg'; token_encrypted: string; instance_id?: string; phone_number_id?: string; verify_token_encrypted?: string }>()
  if (!row) return null
  return { provider: row.provider, token: await decryptSecret(row.token_encrypted, env.INTEGRATION_ENCRYPTION_KEY), instanceId: row.instance_id, phoneNumberId: row.phone_number_id, verifyToken: row.verify_token_encrypted ? await decryptSecret(row.verify_token_encrypted, env.INTEGRATION_ENCRYPTION_KEY) : env.WHATSAPP_VERIFY_TOKEN } satisfies WhatsAppConfig
}

async function sendWhatsAppMessage(env: Env['Bindings'], to: string, message: string) {
  const config = await getWhatsAppConfig(env); if (!config) return { sent: false, reason: 'whatsapp_not_configured' }
  if (config.provider === 'ultramsg') { const response = await fetch(`https://api.ultramsg.com/${config.instanceId}/messages/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: config.token, to, body: message }) }); return { sent: response.ok } }
  const response = await fetch(`https://graph.facebook.com/v20.0/${config.phoneNumberId}/messages`, { method: 'POST', headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: message } }) }); return { sent: response.ok }
}

function normalizePhone(value: string) { return value.replace(/[^\d+]/g, '').replace(/^00/, '+') }
function parseAmount(value: string) { return Number(value.replace(/,/g, '')) }
function parseCurrency(value?: string) { if (!value) return 'USD'; if (value.toUpperCase() === 'SYP' || value.includes('سوري')) return 'SYP'; if (value.toUpperCase() === 'TRY' || value.includes('تركي')) return 'TRY'; return 'USD' }
function extractIncoming(body: any) { const cloud = body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0]; if (cloud) return { phone: normalizePhone(cloud.from), text: cloud.text?.body || '' }; const local = body?.data || body; return { phone: normalizePhone(local.from || local.author || local.phone || ''), text: local.body || local.message || local.text || '' } }

app.get('/api/health', (c) => c.json({ ok: true, service: 'watheeq-worker', database: Boolean(c.env.DB), auth: 'independent-password' }))

app.post('/api/auth/register', async (c) => {
  const body = await c.req.json<{ username: string; password: string }>(); if (!body.username || !body.password || body.password.length < 8) return c.json({ error: 'اسم المستخدم وكلمة المرور مطلوبان، وكلمة المرور 8 أحرف على الأقل' }, 400)
  const count = await c.env.DB.prepare('SELECT COUNT(*) as count FROM users').first<{ count: number }>(); if (Number(count?.count || 0) > 0) return c.json({ error: 'التسجيل الأولي مغلق' }, 403)
  const user: User = { id: crypto.randomUUID(), username: body.username.trim().toLowerCase(), role: 'admin', business_id: null }; const passwordHash = await hashPassword(body.password)
  await c.env.DB.prepare('INSERT INTO users (id, username, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)').bind(user.id, user.username, passwordHash, user.role).run()
  setCookie(c, 'watheeq_session', await issueSession(user, c.env.SESSION_SECRET), { httpOnly: true, secure: true, sameSite: 'None', path: '/', maxAge: 60 * 60 * 24 * 14 })
  return c.json({ ok: true, user: { id: user.id, username: user.username, role: user.role } })
})

app.post('/api/auth/login', async (c) => {
  const body = await c.req.json<{ username: string; password: string }>(); const user = await c.env.DB.prepare('SELECT id, username, password_hash, role, business_id FROM users WHERE username = ? AND is_active = 1').bind(body.username.trim().toLowerCase()).first<User & { password_hash: string }>()
  if (!user || !(await verifyPassword(body.password, user.password_hash))) return c.json({ error: 'بيانات الدخول غير صحيحة' }, 401)
  setCookie(c, 'watheeq_session', await issueSession(user, c.env.SESSION_SECRET), { httpOnly: true, secure: true, sameSite: 'None', path: '/', maxAge: 60 * 60 * 24 * 14 }); return c.json({ ok: true, user: { id: user.id, username: user.username, role: user.role } })
})
app.get('/api/auth/me', async (c) => { const result = await requireUser(c); return result.response || c.json({ user: result.user }) })
app.post('/api/auth/logout', (c) => { deleteCookie(c, 'watheeq_session', { path: '/' }); return c.json({ ok: true }) })

app.post('/api/activate', async (c) => {
  const body = await c.req.json<{ businessName: string; businessType: string; baseCurrency: string; licenseKey: string }>(); if (!body.businessName || !body.businessType || !body.baseCurrency || !body.licenseKey) return c.json({ error: 'بيانات التفعيل غير مكتملة' }, 400)
  const license = await c.env.DB.prepare('SELECT id, business_name FROM licenses WHERE license_key = ? AND is_active = 1').bind(body.licenseKey).first(); if (!license) return c.json({ error: 'مفتاح الترخيص غير صالح' }, 403)
  await c.env.DB.prepare('INSERT INTO settings (id, business_name, business_type, base_currency, license_key, exchange_rates) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET business_name=excluded.business_name, business_type=excluded.business_type, base_currency=excluded.base_currency, license_key=excluded.license_key').bind('current', body.businessName, body.businessType, body.baseCurrency, body.licenseKey, JSON.stringify({ USD: 1, SYP: 13500, TRY: 35 })).run(); return c.json({ ok: true })
})

app.post('/api/licenses/generate', async (c) => {
  if (!c.env.AO_DEVELOPER_PASSWORD || c.req.header('x-developer-password') !== c.env.AO_DEVELOPER_PASSWORD) return c.json({ error: 'غير مصرح' }, 401)
  const body = await c.req.json<{ businessName: string; expiresAt?: string }>(); if (!body.businessName) return c.json({ error: 'اسم المنشأة مطلوب' }, 400)
  const key = `WTQ-${crypto.randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase()}`; await c.env.DB.prepare('INSERT INTO licenses (id, license_key, business_name, expires_at, is_active) VALUES (?, ?, ?, ?, 1)').bind(crypto.randomUUID(), key, body.businessName, body.expiresAt || null).run(); return c.json({ ok: true, licenseKey: key })
})

app.post('/api/settings/whatsapp', async (c) => {
  const result = await requireUser(c); if (result.response) return result.response
  const body = await c.req.json<WhatsAppConfig>(); if (!body.token || !body.provider) return c.json({ error: 'بيانات ربط الواتساب غير مكتملة' }, 400)
  const token = await encryptSecret(body.token, c.env.INTEGRATION_ENCRYPTION_KEY); const verifyToken = body.verifyToken ? await encryptSecret(body.verifyToken, c.env.INTEGRATION_ENCRYPTION_KEY) : null
  await c.env.DB.prepare('INSERT INTO whatsapp_integrations (id, provider, token_encrypted, instance_id, phone_number_id, verify_token_encrypted, updated_at) VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET provider=excluded.provider, token_encrypted=excluded.token_encrypted, instance_id=excluded.instance_id, phone_number_id=excluded.phone_number_id, verify_token_encrypted=excluded.verify_token_encrypted, updated_at=CURRENT_TIMESTAMP').bind('current', body.provider, token, body.instanceId || null, body.phoneNumberId || null, verifyToken).run(); return c.json({ ok: true })
})

app.post('/api/sync', async (c) => {
  const result = await requireUser(c); if (result.response) return result.response
  const { operations } = await c.req.json<{ operations: Array<{ entity: string; entityId: string; payload: Record<string, any> }> }>(); if (!Array.isArray(operations)) return c.json({ error: 'operations must be an array' }, 400)
  for (const operation of operations) { if (operation.entity === 'invoice') await c.env.DB.prepare('INSERT OR IGNORE INTO invoices (id, invoice_number, invoice_type, total, currency, payment_status, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(operation.entityId, operation.payload.invoiceNumber, operation.payload.invoiceType, operation.payload.total, operation.payload.currency, operation.payload.paymentStatus, JSON.stringify(operation.payload), operation.payload.createdAt).run(); if (operation.entity === 'journal-entry') await c.env.DB.prepare('INSERT OR IGNORE INTO journal_entries (id, description, entry_date, payload_json) VALUES (?, ?, ?, ?)').bind(operation.entityId, operation.payload.description || 'قيد مرحل', operation.payload.date || new Date().toISOString(), JSON.stringify(operation.payload)).run() }
  return c.json({ ok: true, accepted: operations.length })
})

app.get('/api/webhook/whatsapp', (c) => { const mode = c.req.query('hub.mode'); const token = c.req.query('hub.verify_token'); const challenge = c.req.query('hub.challenge'); if (mode === 'subscribe' && token && token === (c.env.WHATSAPP_VERIFY_TOKEN || '')) return c.text(challenge || ''); return c.text('Forbidden', 403) })
app.post('/api/webhook/whatsapp', async (c) => {
  const incoming = extractIncoming(await c.req.json()); if (!incoming.phone || !incoming.text) return c.json({ ok: true, ignored: true })
  const contact = await c.env.DB.prepare('SELECT id, name, contact_type, phone, balance, currency FROM contacts WHERE phone = ?').bind(incoming.phone).first<{ id: string; name: string; contact_type: string; phone: string; balance: number; currency: string }>(); if (!contact) { await sendWhatsAppMessage(c.env, incoming.phone, 'هذا الرقم غير مسجل في جهات اتصال وَثيق. يرجى مراجعة الإدارة.'); return c.json({ ok: true, matched: false }) }
  const text = incoming.text.trim(); const receipt = text.match(/^قبض\s+([\d,.]+)\s*(USD|SYP|TRY|دولار|سوري|تركي)?\s*(.*)$/i)
  if (contact.contact_type === 'driver' && receipt) { const amount = parseAmount(receipt[1]); const currency = parseCurrency(receipt[2]); const merchantName = receipt[3].trim(); const merchant = await c.env.DB.prepare('SELECT id, name, phone, balance FROM contacts WHERE contact_type IN (\'customer\', \'agent\') AND (name LIKE ? OR phone = ?)').bind(`%${merchantName}%`, merchantName).first<{ id: string; name: string; phone: string; balance: number }>(); const collectionId = crypto.randomUUID(); await c.env.DB.prepare('INSERT INTO agent_cash_collections (id, driver_id, merchant_id, amount, currency, method, status, raw_message) VALUES (?, ?, ?, ?, ?, ?, \'pending\', ?)').bind(collectionId, contact.id, merchant?.id || null, amount, currency, text.includes('شام') ? 'sham-cash' : 'cash', text).run(); await sendWhatsAppMessage(c.env, incoming.phone, `تم تسجيل القبض بقيمة ${amount} ${currency} كعهدة معلّقة برقم ${collectionId.slice(0, 8)}. بانتظار تأكيد المحاسب.`); if (merchant?.phone) await sendWhatsAppMessage(c.env, normalizePhone(merchant.phone), `تم استلام دفعة بقيمة ${amount} ${currency} بواسطة المندوب ${contact.name}. الحالة: معلّقة حتى تأكيد المحاسب.`); return c.json({ ok: true, action: 'pending_collection', collectionId }) }
  if (contact.contact_type === 'agent' && text.startsWith('طلبية')) { const orderId = crypto.randomUUID(); await c.env.DB.prepare('INSERT INTO agent_orders (id, agent_id, message, status) VALUES (?, ?, ?, \'pending\')').bind(orderId, contact.id, text.slice(6).trim()).run(); await sendWhatsAppMessage(c.env, incoming.phone, `تم استلام الطلبية ${orderId.slice(0, 8)} وتحويلها إلى شاشة المبيعات للمراجعة.`); return c.json({ ok: true, action: 'pending_order', orderId }) }
  if ((contact.contact_type === 'agent' || contact.contact_type === 'customer') && text.includes('كشف')) { await sendWhatsAppMessage(c.env, incoming.phone, `كشف حساب ${contact.name}: الرصيد الحالي ${contact.balance || 0} ${contact.currency || 'USD'}.`); return c.json({ ok: true, action: 'statement' }) }
  if (contact.contact_type === 'owner' && text.includes('ملخص')) { const today = new Date().toISOString().slice(0, 10); const sales = await c.env.DB.prepare('SELECT COALESCE(SUM(total), 0) as total, COUNT(*) as count FROM invoices WHERE invoice_type = \'sale\' AND created_at LIKE ?').bind(`${today}%`).first<{ total: number; count: number }>(); const pending = await c.env.DB.prepare('SELECT COUNT(*) as count FROM agent_cash_collections WHERE status = \'pending\'').first<{ count: number }>(); await sendWhatsAppMessage(c.env, incoming.phone, `ملخص اليوم: مبيعات ${sales?.total || 0} USD من ${sales?.count || 0} فاتورة. عهد معلّقة: ${pending?.count || 0}.`); return c.json({ ok: true, action: 'owner_summary' }) }
  await sendWhatsAppMessage(c.env, incoming.phone, 'الأوامر المتاحة: قبض [المبلغ] [العملة] [اسم التاجر]، طلبية [التفاصيل]، كشف، ملخص.'); return c.json({ ok: true, action: 'help' })
})

app.post('/api/agent-collections/:id/confirm', async (c) => { const result = await requireUser(c); if (result.response) return result.response; if (result.user?.role !== 'admin') return c.json({ error: 'صلاحية المدير مطلوبة' }, 403); const id = c.req.param('id'); await c.env.DB.prepare('UPDATE agent_cash_collections SET status = \'confirmed\', confirmed_by = ?, confirmed_at = CURRENT_TIMESTAMP WHERE id = ? AND status = \'pending\'').bind(result.user.id, id).run(); return c.json({ ok: true, id }) })
app.get('/api/agent-collections/pending', async (c) => { const result = await requireUser(c); if (result.response) return result.response; const rows = await c.env.DB.prepare('SELECT * FROM agent_cash_collections WHERE status = \'pending\' ORDER BY created_at DESC').all(); return c.json({ collections: rows.results }) })

export default app
