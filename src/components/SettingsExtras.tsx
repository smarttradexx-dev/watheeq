import { useState } from 'react'

export function SettingsExtras({ showToast }: { showToast: (message: string) => void }) {
  const apiBase = import.meta.env.VITE_API_BASE_URL || 'https://watheeq.elomary-sh.workers.dev/api'
  const [developerPassword, setDeveloperPassword] = useState('')
  const [businessName, setBusinessName] = useState('')
  const [generatedKey, setGeneratedKey] = useState('')
  const [provider, setProvider] = useState<'cloud' | 'ultramsg'>('cloud')
  const [token, setToken] = useState('')
  const [instanceId, setInstanceId] = useState('')
  const [phoneNumberId, setPhoneNumberId] = useState('')
  const [verifyToken, setVerifyToken] = useState('')

  async function generateLicense(event: React.FormEvent) {
    event.preventDefault()
    try {
      const response = await fetch(`${apiBase}/licenses/generate`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-developer-password': developerPassword }, credentials: 'include', body: JSON.stringify({ businessName }) })
      const data = await response.json() as { licenseKey?: string; error?: string }
      if (!response.ok) throw new Error(data.error || 'تعذر توليد المفتاح')
      setGeneratedKey(data.licenseKey || ''); showToast('تم توليد مفتاح ترخيص جديد')
    } catch (error) { showToast(error instanceof Error ? error.message : 'تعذر توليد مفتاح الترخيص') }
  }

  async function saveWhatsApp(event: React.FormEvent) {
    event.preventDefault()
    try {
      const response = await fetch(`${apiBase}/settings/whatsapp`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ provider, token, instanceId, phoneNumberId, verifyToken }) })
      const data = await response.json() as { error?: string }
      if (!response.ok) throw new Error(data.error || 'تعذر حفظ إعدادات الواتساب')
      setToken(''); showToast('تم حفظ إعدادات الواتساب بشكل مشفّر')
    } catch (error) { showToast(error instanceof Error ? error.message : 'تعذر حفظ إعدادات الواتساب') }
  }

  return <>
    <section className="panel settings-panel integration-panel"><div className="panel-heading"><div><h2>مولّد مفاتيح الترخيص</h2><p>للمطور فقط. لا تُحفظ كلمة المرور داخل المتصفح أو المستودع.</p></div><span className="advanced-tag">AoSoftware</span></div><form className="integration-form" onSubmit={generateLicense}><label>كلمة مرور المطوّر<input type="password" value={developerPassword} onChange={(event) => setDeveloperPassword(event.target.value)} placeholder="كلمة المرور السرية" autoComplete="off" /></label><label>اسم العميل<input value={businessName} onChange={(event) => setBusinessName(event.target.value)} placeholder="اسم المنشأة" /></label><button className="primary-button" type="submit">توليد مفتاح جديد</button></form>{generatedKey && <div className="generated-key"><span>المفتاح الجديد</span><code>{generatedKey}</code><button className="outline-button" onClick={() => navigator.clipboard?.writeText(generatedKey)}>نسخ</button></div>}</section>
    <section className="panel settings-panel integration-panel"><div className="panel-heading"><div><h2>ربط بوت الواتساب</h2><p>يمكن استخدام WhatsApp Cloud API الرسمي أو بوابة UltraMsg. تُشفّر المفاتيح قبل تخزينها في D1.</p></div><span className="advanced-tag">Webhook</span></div><form className="integration-form whatsapp-form" onSubmit={saveWhatsApp}><label>المزوّد<select value={provider} onChange={(event) => setProvider(event.target.value as 'cloud' | 'ultramsg')}><option value="cloud">WhatsApp Cloud API</option><option value="ultramsg">UltraMsg</option></select></label><label>Token<input type="password" value={token} onChange={(event) => setToken(event.target.value)} placeholder="Token" autoComplete="off" /></label>{provider === 'ultramsg' ? <label>Instance ID<input value={instanceId} onChange={(event) => setInstanceId(event.target.value)} placeholder="instance12345" /></label> : <label>Phone Number ID<input value={phoneNumberId} onChange={(event) => setPhoneNumberId(event.target.value)} placeholder="معرّف رقم الهاتف" /></label>}<label>Verify Token<input type="password" value={verifyToken} onChange={(event) => setVerifyToken(event.target.value)} placeholder="رمز التحقق للـWebhook" autoComplete="off" /></label><button className="primary-button" type="submit">حفظ إعدادات الواتساب</button></form><div className="webhook-hint"><code>/api/webhook/whatsapp</code><span>استخدم هذا المسار في إعدادات Webhook لدى المزوّد.</span></div></section>
  </>
}
