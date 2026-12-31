import { useState } from 'react'

export function LoginGate({ onAuthenticated }: { onAuthenticated: () => void }) {
  const apiBase = import.meta.env.VITE_API_BASE_URL || 'https://watheeq.elomary-sh.workers.dev/api'
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError('')
    try {
      const response = await fetch(`${apiBase}/auth/${mode}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ username, password }) })
      const data = await response.json() as { error?: string }
      if (!response.ok) throw new Error(data.error || 'تعذر إتمام العملية')
      localStorage.setItem('watheeq-authenticated', '1'); onAuthenticated()
    } catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'تعذر الاتصال بخادم المصادقة') }
  }
  const localPreview = () => { localStorage.setItem('watheeq-authenticated', '1'); onAuthenticated() }
  return <div className="activation-screen"><div className="activation-card login-card"><div className="activation-brand"><img src="/icon.png" alt="وَثيق" className="brand-mark object-cover rounded-xl" /><div><div className="brand-name">وَثيق</div><div className="brand-caption">دخول مستقل وآمن</div></div></div><div className="eyebrow">{mode === 'login' ? 'تسجيل الدخول' : 'إعداد المدير الأول'}</div><h1>{mode === 'login' ? 'أهلاً بعودتك' : 'أنشئ حساب المدير'}</h1><p>{mode === 'login' ? 'استخدم حساب المنشأة للوصول إلى بياناتك وعملياتك.' : 'يُسمح بإنشاء الحساب الأول مرة واحدة من خلال Worker.'}</p><form onSubmit={submit} className="activation-form"><label>اسم المستخدم<input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="اسم المستخدم" autoComplete="username" dir="ltr" /></label><label>كلمة المرور<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="8 أحرف على الأقل" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} dir="ltr" /></label>{error && <div className="form-error">{error}</div>}<button className="primary-button" type="submit">{mode === 'login' ? 'دخول إلى النظام' : 'إنشاء الحساب والدخول'} <span>←</span></button></form><button className="auth-switch" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'إعداد حساب المدير الأول' : 'لدي حساب بالفعل'}</button>{import.meta.env.DEV && <button className="local-preview-button" onClick={localPreview}>متابعة بالمعاينة المحلية فقط</button>}<div className="activation-footer">برمجة وتطوير <b>AoSoftware</b></div></div></div>
}
