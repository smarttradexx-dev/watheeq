import { useEffect, useMemo, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowDownLeft,
  ArrowUpLeft,
  BarChart3,
  Bell,
  Boxes,
  ChevronLeft,
  CircleDollarSign,
  ClipboardList,
  CreditCard,
  FileText,
  Home,
  Landmark,
  LayoutDashboard,
  Menu,
  Package,
  Plus,
  Receipt,
  Search,
  Settings,
  ShoppingCart,
  Smartphone,
  SlidersHorizontal,
  Store,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { createSaleJournal, formatMoney } from './domain/accounting'
import { db, seedDatabase, type BusinessType, type StoredItem } from './data/db'
import { postSale, type PaymentAllocation } from './data/transactions'
import { exportExcelBackup, exportJsonBackup, importExcelBackup, importJsonBackup } from './data/backup'
import { registerSyncListener, syncPendingOperations, type SyncState } from './data/sync'
import { printInvoice, shareStatementViaWhatsApp } from './print/documents'
import { SettingsExtras } from './components/SettingsExtras'
import { LoginGate } from './components/LoginGate'

type ViewId = 'overview' | 'quick-sale' | 'purchases' | 'inventory' | 'debts' | 'cash-reports' | 'settings'
type PaymentMode = 'cash' | 'sham-cash' | 'debt' | 'split'

type Product = {
  id: string
  name: string
  sku: string
  category: string
  price: number
  stock: number
  unit: string
  tone: string
  reorderLevel: number
}

const products: Product[] = [
  { id: 'p1', name: 'مياه معدنية 1.5 لتر', sku: 'WTR-1500', category: 'مشروبات', price: 1.25, stock: 48, unit: 'كرتونة', tone: 'blue', reorderLevel: 10 },
  { id: 'p2', name: 'أرز بسمتي فاخر 5 كغ', sku: 'RCE-5000', category: 'مواد غذائية', price: 8.5, stock: 17, unit: 'كيس', tone: 'sand', reorderLevel: 6 },
  { id: 'p3', name: 'زيت دوار الشمس 1 لتر', sku: 'OIL-1000', category: 'مواد غذائية', price: 2.95, stock: 32, unit: 'عبوة', tone: 'gold', reorderLevel: 8 },
  { id: 'p4', name: 'مناديل ورقية ناعمة', sku: 'TIS-100', category: 'منزلية', price: 1.75, stock: 9, unit: 'علبة', tone: 'mint', reorderLevel: 10 },
  { id: 'p5', name: 'سكر أبيض 1 كغ', sku: 'SUG-1000', category: 'مواد غذائية', price: 1.4, stock: 26, unit: 'كيس', tone: 'lavender', reorderLevel: 8 },
  { id: 'p6', name: 'قهوة عربية محمصة', sku: 'COF-250', category: 'مشروبات', price: 4.2, stock: 14, unit: 'علبة', tone: 'coffee', reorderLevel: 5 },
]

const navItems: { id: ViewId; label: string; icon: LucideIcon }[] = [
  { id: 'quick-sale', label: 'بيع سريع', icon: ShoppingCart },
  { id: 'purchases', label: 'مشتريات', icon: ClipboardList },
  { id: 'inventory', label: 'مخزون', icon: Boxes },
  { id: 'debts', label: 'ذمم وديون', icon: Users },
  { id: 'cash-reports', label: 'الصندوق والتقارير', icon: Wallet },
]

const viewLabels: Record<ViewId, string> = {
  overview: 'نظرة عامة',
  'quick-sale': 'بيع سريع',
  purchases: 'المشتريات',
  inventory: 'المخزون',
  debts: 'الذمم والديون',
  'cash-reports': 'الصندوق والتقارير',
  settings: 'الإعدادات',
}

const chartData = [
  { day: 'السبت', value: 46 },
  { day: 'الأحد', value: 63 },
  { day: 'الإثنين', value: 52 },
  { day: 'الثلاثاء', value: 78 },
  { day: 'الأربعاء', value: 68 },
  { day: 'الخميس', value: 92 },
  { day: 'الجمعة', value: 84 },
]

const formatNumber = (value: number) => new Intl.NumberFormat('ar-SY').format(value)

function App() {
  const [activated, setActivated] = useState(() => Boolean(localStorage.getItem('watheeq-activated')))
  const [authenticated, setAuthenticated] = useState(() => Boolean(localStorage.getItem('watheeq-authenticated')))
  const [activeView, setActiveView] = useState<ViewId>('overview')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [cart, setCart] = useState<string[]>(['p1', 'p1', 'p3'])
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash')
  const [toast, setToast] = useState('')
  const [advancedMode, setAdvancedMode] = useState(false)
  const [catalog, setCatalog] = useState<Product[]>(products)
  const [syncState, setSyncState] = useState<SyncState>(navigator.onLine ? 'online' : 'offline')

  useEffect(() => {
    if (!activated) return
    seedDatabase().then(async () => {
      const stored = await db.items.toArray()
      if (stored.length) setCatalog(stored.map((item, index) => ({ ...item, price: item.priceUsd, tone: products[index % products.length].tone })))
      await syncPendingOperations().then((result) => setSyncState(result.state))
    })
    return registerSyncListener(setSyncState)
  }, [activated])

  const cartItems = useMemo(() => cart.map((id) => catalog.find((product) => product.id === id)!).filter(Boolean), [cart, catalog])
  const cartTotal = cartItems.reduce((total, item) => total + item.price, 0)

  const addToCart = (productId: string) => setCart((current) => [...current, productId])
  const removeFromCart = (productId: string) => setCart((current) => {
    const index = current.indexOf(productId)
    return index === -1 ? current : [...current.slice(0, index), ...current.slice(index + 1)]
  })

  const showToast = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2800)
  }

  const completeSale = async (payments?: PaymentAllocation[]) => {
    if (!cart.length) return
    const defaultPayment: PaymentAllocation[] = [{ method: paymentMode === 'sham-cash' ? 'sham-cash' : paymentMode === 'debt' ? 'debt' : 'cash', amount: cartTotal, currency: 'USD' }]
    try {
      await postSale({ lines: Object.values(cartItems.reduce<Record<string, { item: StoredItem; quantity: number }>>((acc, item) => { acc[item.id] = { item: { ...item, priceUsd: item.price }, quantity: (acc[item.id]?.quantity || 0) + 1 }; return acc }, {})), payments: payments?.length ? payments : defaultPayment, currency: 'USD' })
      setCatalog((current) => current.map((item) => { const sold = cart.filter((id) => id === item.id).length; return sold ? { ...item, stock: item.stock - sold } : item }))
      showToast(`تم حفظ الفاتورة والقيد بقيمة ${formatMoney(cartTotal)}`)
      setCart([])
      setSyncState(navigator.onLine ? 'online' : 'offline')
    } catch (error) { showToast(error instanceof Error ? error.message : 'تعذر حفظ العملية') }
  }

  const navigate = (view: ViewId) => {
    setActiveView(view)
    setSidebarOpen(false)
  }

  if (!activated) return <ActivationGate onActivated={() => setActivated(true)} />
  if (!authenticated) return <LoginGate onAuthenticated={() => setAuthenticated(true)} />

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'is-open' : ''}`}>
        <div className="brand-block">
          <div className="brand-mark" aria-hidden="true"><span /><span /></div>
          <div>
            <div className="brand-name">وَثيق</div>
            <div className="brand-caption">إدارة تثق بها</div>
          </div>
          <button className="icon-button sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="إغلاق القائمة"><X size={20} /></button>
        </div>

        <div className="workspace-card">
          <div className="workspace-avatar">م</div>
          <div className="workspace-copy"><strong>متجر الميرة</strong><span>دمشق · المزة</span></div>
          <ChevronLeft size={16} className="muted-icon" />
        </div>

        <div className="sidebar-label">القائمة الرئيسية</div>
        <nav className="main-nav" aria-label="التنقل الرئيسي">
          <button className={`nav-item ${activeView === 'overview' ? 'active' : ''}`} onClick={() => navigate('overview')}>
            <LayoutDashboard size={19} /><span>نظرة عامة</span>
          </button>
          {navItems.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item ${activeView === id ? 'active' : ''}`} onClick={() => navigate(id)}>
              <Icon size={19} /><span>{label}</span>
              {id === 'debts' && <span className="nav-badge">3</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-label">النظام</div>
          <button className={`nav-item ${activeView === 'settings' ? 'active' : ''}`} onClick={() => navigate('settings')}><Settings size={19} /><span>الإعدادات</span></button>
          <div className="sync-card"><span className="sync-dot" /><div><strong>متصل بالسحابة</strong><span>آخر مزامنة منذ لحظات</span></div></div>
          <div className="sidebar-footer">برمجة وتطوير <b>AoSoftware</b></div>
        </div>
      </aside>

      {sidebarOpen && <button className="sidebar-overlay" onClick={() => setSidebarOpen(false)} aria-label="إغلاق القائمة" />}

      <main className="main-content">
        <header className="topbar">
          <div className="topbar-start">
            <button className="icon-button menu-toggle" onClick={() => setSidebarOpen(true)} aria-label="فتح القائمة"><Menu size={22} /></button>
            <div className="breadcrumb"><span>متجر الميرة</span><ChevronLeft size={15} /><strong>{viewLabels[activeView]}</strong></div>
          </div>
          <div className="topbar-actions">
            <div className="connection-chip"><span className={`sync-dot ${syncState === 'offline' ? 'offline-dot' : ''}`} /> {syncState === 'syncing' ? 'تزامن...' : syncState === 'offline' ? 'بدون اتصال' : 'متصل'}</div>
            <button className="icon-button notification-button" aria-label="الإشعارات"><Bell size={19} /><i /></button>
            <div className="user-chip"><div className="user-avatar">أ</div><div><strong>أحمد الميرة</strong><span>مدير المنشأة</span></div><ChevronLeft size={15} className="muted-icon" /></div>
          </div>
        </header>

        <div className="page-wrap">
          {activeView === 'overview' && <Overview navigate={navigate} />}
          {activeView === 'quick-sale' && <QuickSale products={catalog} cartItems={cartItems} cartTotal={cartTotal} paymentMode={paymentMode} setPaymentMode={setPaymentMode} addToCart={addToCart} removeFromCart={removeFromCart} completeSale={completeSale} />}
          {activeView === 'purchases' && <Purchases showToast={showToast} />}
          {activeView === 'inventory' && <Inventory showToast={showToast} />}
          {activeView === 'debts' && <Debts showToast={showToast} />}
          {activeView === 'cash-reports' && <CashReports />}
          {activeView === 'settings' && <SettingsView advancedMode={advancedMode} setAdvancedMode={setAdvancedMode} showToast={showToast} />}
        </div>
      </main>
      {toast && <div className="toast"><span className="toast-check">✓</span>{toast}</div>}
    </div>
  )
}

function ActivationGate({ onActivated }: { onActivated: () => void }) {
  const [businessName, setBusinessName] = useState('')
  const [businessType, setBusinessType] = useState<BusinessType>('pos')
  const [currency, setCurrency] = useState<'USD' | 'SYP' | 'TRY'>('USD')
  const [licenseKey, setLicenseKey] = useState('')
  const [error, setError] = useState('')
  const activate = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!businessName.trim() || !licenseKey.trim()) return setError('أدخل اسم المنشأة ومفتاح الترخيص')
    if (licenseKey.trim() !== 'DEMO-LOCAL') return setError('مفتاح الترخيص غير صالح في وضع المعاينة')
    await seedDatabase()
    await db.settings.put({ id: 'current', businessName: businessName.trim(), businessType, baseCurrency: currency, licenseKey: licenseKey.trim(), activatedAt: new Date().toISOString(), exchangeRates: { USD: 1, SYP: 13500, TRY: 35 } })
    localStorage.setItem('watheeq-activated', '1')
    onActivated()
  }
  return <div className="activation-screen"><div className="activation-card"><div className="activation-brand"><img src="/icon.png" alt="وَثيق" className="brand-mark object-cover rounded-xl" /><div><div className="brand-name">وَثيق</div><div className="brand-caption">نظام محاسبي وإداري</div></div></div><div className="eyebrow">التفعيل الأولي</div><h1>ابدأ بتنظيم منشأتك</h1><p>أدخل بيانات المنشأة ومفتاح الترخيص لتخصيص النظام. تُحفظ هذه الخطوة محلياً ويمكن مزامنتها مع السحابة بعد الاتصال.</p><form onSubmit={activate} className="activation-form"><label>اسم المنشأة<input value={businessName} onChange={(event) => setBusinessName(event.target.value)} placeholder="مثال: متجر الميرة" /></label><label>نوع النشاط<select value={businessType} onChange={(event) => setBusinessType(event.target.value as BusinessType)}><option value="pos">متجر / نقطة بيع</option><option value="wholesale">مستودع / تجارة جملة</option><option value="exchange">مكتب صرافة وحوالات</option></select></label><label>العملة الأساسية<select value={currency} onChange={(event) => setCurrency(event.target.value as 'USD' | 'SYP' | 'TRY')}><option value="USD">USD — دولار أمريكي</option><option value="SYP">SYP — ليرة سورية</option><option value="TRY">TRY — ليرة تركية</option></select></label><label>مفتاح الترخيص<input value={licenseKey} onChange={(event) => setLicenseKey(event.target.value)} placeholder="أدخل مفتاح الترخيص" dir="ltr" /></label>{error && <div className="form-error">{error}</div>}<button className="primary-button" type="submit">تفعيل وبدء الاستخدام <ChevronLeft size={17} /></button></form><div className="activation-footer">برمجة وتطوير <b>AoSoftware</b></div></div></div>
}

function PageIntro({ eyebrow, title, description, action, onAction }: { eyebrow: string; title: string; description: string; action?: string; onAction?: () => void }) {
  return <div className="page-intro"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action && <button className="primary-button" onClick={onAction}><Plus size={18} />{action}</button>}</div>
}

function Overview({ navigate }: { navigate: (view: ViewId) => void }) {
  return <>
    <PageIntro eyebrow="الثلاثاء، ٢٩ كانون الأول ٢٠٢٦" title="صباح الخير، أحمد" description="هذه صورة سريعة عن حركة منشأتك اليوم." action="تسجيل بيع" onAction={() => navigate('quick-sale')} />
    <section className="stat-grid" aria-label="ملخص الأداء">
      <StatCard icon={CircleDollarSign} label="مبيعات اليوم" value="$ 1,284.50" change="+12.8%" note="مقارنة بالأمس" tone="teal" />
      <StatCard icon={ArrowDownLeft} label="المقبوضات" value="$ 936.00" change="+8.4%" note="من 18 عملية" tone="blue" />
      <StatCard icon={ArrowUpLeft} label="الذمم المستحقة" value="$ 4,820.00" change="-3.2%" note="من 12 عميلاً" tone="orange" negative />
      <StatCard icon={Package} label="قيمة المخزون" value="$ 18,640" change="+4.1%" note="428 صنفاً نشطاً" tone="purple" />
    </section>
    <div className="dashboard-grid">
      <section className="panel sales-panel"><div className="panel-heading"><div><h2>حركة المبيعات</h2><p>إجمالي المبيعات خلال الأيام السبعة الماضية</p></div><button className="select-button">هذا الأسبوع <ChevronLeft size={15} /></button></div><div className="chart-summary"><strong>$ 6,842.50</strong><span className="positive-text">↑ 14.6%</span></div><div className="bar-chart">{chartData.map((item) => <div className="bar-column" key={item.day}><span className="bar-value">{item.value}%</span><div className="bar-track"><div className="bar-fill" style={{ height: `${item.value}%` }} /></div><span>{item.day}</span></div>)}</div></section>
      <section className="panel activity-panel"><div className="panel-heading"><div><h2>آخر العمليات</h2><p>أحدث الحركات المسجلة</p></div><button className="text-button">عرض الكل <ChevronLeft size={15} /></button></div><div className="activity-list"><Activity icon={Receipt} title="فاتورة بيع #INV-1048" meta="منذ 8 دقائق · نقدي" amount="+$ 248.50" tone="teal" /><Activity icon={ShoppingCart} title="فاتورة شراء #PUR-0231" meta="منذ 35 دقيقة · مورد الشام" amount="−$ 640.00" tone="orange" /><Activity icon={CreditCard} title="تسديد من محمد الحسن" meta="منذ ساعة · شام كاش" amount="+$ 180.00" tone="blue" /><Activity icon={ArrowUpLeft} title="سحب من الصندوق" meta="أمس · مصاريف تشغيل" amount="−$ 75.00" tone="purple" /></div></section>
    </div>
    <section className="panel quick-actions"><div className="panel-heading"><div><h2>اختصارات يومية</h2><p>أنجز عملياتك المتكررة بسرعة</p></div></div><div className="quick-action-grid"><QuickAction icon={ShoppingCart} title="بيع سريع" description="سجّل فاتورة جديدة" onClick={() => navigate('quick-sale')} /><QuickAction icon={ClipboardList} title="إضافة مشتريات" description="أدخل فاتورة مورد" onClick={() => navigate('purchases')} /><QuickAction icon={Boxes} title="جرد المخزون" description="راجع الأصناف والكميات" onClick={() => navigate('inventory')} /><QuickAction icon={Wallet} title="حركة الصندوق" description="تابع المقبوضات والمصروفات" onClick={() => navigate('cash-reports')} /></div></section>
  </>
}

function StatCard({ icon: Icon, label, value, change, note, tone, negative = false }: { icon: LucideIcon; label: string; value: string; change: string; note: string; tone: string; negative?: boolean }) {
  return <article className={`stat-card tone-${tone}`}><div className="stat-top"><div className="stat-icon"><Icon size={20} /></div><span className={`change-pill ${negative ? 'negative' : ''}`}>{change}</span></div><div className="stat-label">{label}</div><strong className="stat-value">{value}</strong><div className="stat-note">{note}</div></article>
}

function Activity({ icon: Icon, title, meta, amount, tone }: { icon: LucideIcon; title: string; meta: string; amount: string; tone: string }) {
  return <div className="activity-row"><div className={`activity-icon tone-${tone}`}><Icon size={17} /></div><div className="activity-copy"><strong>{title}</strong><span>{meta}</span></div><b className={amount.startsWith('+') ? 'positive-text' : 'negative-text'}>{amount}</b></div>
}

function QuickAction({ icon: Icon, title, description, onClick }: { icon: LucideIcon; title: string; description: string; onClick: () => void }) {
  return <button className="quick-action" onClick={onClick}><span className="quick-action-icon"><Icon size={20} /></span><span><strong>{title}</strong><small>{description}</small></span><ChevronLeft size={16} className="muted-icon" /></button>
}

function QuickSale({ products, cartItems, cartTotal, paymentMode, setPaymentMode, addToCart, removeFromCart, completeSale }: { products: Product[]; cartItems: Product[]; cartTotal: number; paymentMode: PaymentMode; setPaymentMode: (value: PaymentMode) => void; addToCart: (id: string) => void; removeFromCart: (id: string) => void; completeSale: (payments?: PaymentAllocation[]) => Promise<void> }) {
  const [search, setSearch] = useState('')
  const [splitCash, setSplitCash] = useState('')
  const [splitShamCash, setSplitShamCash] = useState('')
  const [splitDebt, setSplitDebt] = useState('')
  const filtered = products.filter((product) => product.name.includes(search) || product.sku.toLowerCase().includes(search.toLowerCase()))
  const submitSale = () => {
    if (paymentMode !== 'split') return completeSale()
    const splitPayments = ([
      { method: 'cash', amount: Number(splitCash || 0), currency: 'USD' },
      { method: 'sham-cash', amount: Number(splitShamCash || 0), currency: 'USD' },
      { method: 'debt', amount: Number(splitDebt || 0), currency: 'USD' },
    ] as PaymentAllocation[]).filter((payment) => payment.amount > 0)
    return completeSale(splitPayments)
  }
  return <>
    <PageIntro eyebrow="نقطة البيع" title="بيع سريع" description="أنشئ فاتورة جديدة واختر طريقة الدفع المناسبة." action="فاتورة جديدة" onAction={() => undefined} />
    <div className="sale-layout"><section className="panel product-picker"><div className="sale-toolbar"><div className="search-box"><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث باسم الصنف أو الباركود..." /><kbd>⌘ K</kbd></div><button className="outline-button"><Smartphone size={17} /> مسح باركود</button></div><div className="category-tabs"><button className="category-tab active">الكل <span>{products.length}</span></button><button className="category-tab">مواد غذائية</button><button className="category-tab">مشروبات</button><button className="category-tab">منزلية</button></div><div className="product-grid">{filtered.map((product) => <button className="product-card" key={product.id} onClick={() => addToCart(product.id)}><span className={`product-art art-${product.tone}`}><Package size={27} /></span><span className="product-info"><strong>{product.name}</strong><small>{product.sku} · متوفر {product.stock} {product.unit}</small><b>{formatMoney(product.price)}</b></span><span className="add-product"><Plus size={17} /></span></button>)}</div></section><section className="panel cart-panel"><div className="cart-heading"><div><h2>الفاتورة الحالية</h2><p>تُحفظ محلياً وتدخل طابور المزامنة</p></div><button className="icon-button" onClick={() => printInvoice(cartItems.map((item) => ({ name: item.name, quantity: 1, unitPrice: item.price })), cartTotal, '80mm')} aria-label="طباعة الفاتورة"><FileText size={17} /></button></div><div className="cart-items">{cartItems.length === 0 ? <div className="empty-state"><Receipt size={28} /><strong>الفاتورة فارغة</strong><span>اختر صنفاً من القائمة لإضافته</span></div> : cartItems.map((item, index) => <div className="cart-item" key={`${item.id}-${index}`}><span className={`mini-art art-${item.tone}`}><Package size={15} /></span><div className="cart-item-copy"><strong>{item.name}</strong><small>{formatMoney(item.price)} × 1</small></div><b>{formatMoney(item.price)}</b><button className="remove-line" onClick={() => removeFromCart(item.id)} aria-label={`حذف ${item.name}`}><X size={15} /></button></div>)}</div><div className="cart-summary"><div><span>المجموع الفرعي</span><b>{formatMoney(cartTotal)}</b></div><div><span>الخصم</span><b>$ 0.00</b></div><div className="total-line"><span>الإجمالي</span><strong>{formatMoney(cartTotal)}</strong></div></div><div className="payment-section"><span className="section-caption">طريقة الدفع</span><div className="payment-options">{([['cash', 'نقدي', Wallet], ['sham-cash', 'شام كاش', Smartphone], ['debt', 'آجل', Users], ['split', 'مقسّم', SlidersHorizontal]] as const).map(([id, label, Icon]) => <button key={id} className={`payment-option ${paymentMode === id ? 'active' : ''}`} onClick={() => setPaymentMode(id)}><Icon size={16} /><span>{label}</span></button>)}</div>{paymentMode === 'split' && <div className="split-payments"><label>كاش<input type="number" min="0" step=".01" value={splitCash} onChange={(event) => setSplitCash(event.target.value)} placeholder="0.00" /></label><label>شام كاش<input type="number" min="0" step=".01" value={splitShamCash} onChange={(event) => setSplitShamCash(event.target.value)} placeholder="0.00" /></label><label>دين<input type="number" min="0" step=".01" value={splitDebt} onChange={(event) => setSplitDebt(event.target.value)} placeholder="0.00" /></label></div>}</div><button className="checkout-button" disabled={!cartItems.length} onClick={submitSale}>تسجيل الفاتورة <span>{formatMoney(cartTotal)}</span><ChevronLeft size={18} /></button></section></div>
  </>
}

function MoreDots() { return <span className="more-dots"><i /><i /><i /></span> }

function Purchases({ showToast }: { showToast: (message: string) => void }) {
  const purchases = [['#PUR-0231', 'مؤسسة مورد الشام', 'مواد غذائية', '٢٩ كانون الأول', '$ 640.00', 'مستلمة'], ['#PUR-0230', 'شركة الربيع', 'مشروبات', '٢٨ كانون الأول', '$ 420.50', 'مستلمة'], ['#PUR-0229', 'مستودع الأمانة', 'منزلية', '٢٧ كانون الأول', '$ 285.00', 'جزئية']]
  return <><PageIntro eyebrow="الحركة الشرائية" title="المشتريات" description="تابع فواتير الموردين وأدخل التوريدات الجديدة." action="إضافة فاتورة شراء" onAction={() => showToast('سيتم فتح نموذج فاتورة الشراء في الخطوة التالية')} /><section className="panel table-panel"><div className="table-toolbar"><div className="search-box compact"><Search size={17} /><input placeholder="ابحث برقم الفاتورة أو المورد..." /></div><button className="outline-button"><SlidersHorizontal size={16} /> تصفية</button></div><DataTable headers={['رقم الفاتورة', 'المورد', 'التصنيف', 'التاريخ', 'القيمة', 'الحالة']} rows={purchases.map(([id, supplier, category, date, amount, status]) => [<b className="table-id">{id}</b>, supplier, category, date, <strong>{amount}</strong>, <span className={`status-pill ${status === 'جزئية' ? 'warning' : 'success'}`}>{status}</span>])} /></section></>
}

function Inventory({ showToast }: { showToast: (message: string) => void }) {
  return <><PageIntro eyebrow="إدارة الأصناف" title="المخزون" description="نظرة واضحة على الكميات وقيمة الأصناف وحدود الطلب." action="إضافة صنف" onAction={() => showToast('سيتم فتح نموذج إضافة صنف في الخطوة التالية')} /><section className="inventory-summary"><div className="mini-summary"><Boxes size={19} /><span>إجمالي الأصناف</span><strong>428</strong></div><div className="mini-summary"><ArrowDownLeft size={19} /><span>قيمة المخزون</span><strong>$ 18,640</strong></div><div className="mini-summary warning-card"><Bell size={19} /><span>تحت حد الطلب</span><strong>9 أصناف</strong></div></section><section className="panel table-panel"><div className="table-toolbar"><div className="search-box compact"><Search size={17} /><input placeholder="ابحث عن صنف أو باركود..." /></div><div className="toolbar-actions"><button className="outline-button">كل التصنيفات <ChevronLeft size={15} /></button><button className="icon-button bordered"><BarChart3 size={17} /></button></div></div><DataTable headers={['الصنف', 'الباركود', 'التصنيف', 'الكمية', 'سعر البيع', 'الحالة']} rows={products.slice(0, 5).map((product) => [<div className="table-product"><span className={`mini-art art-${product.tone}`}><Package size={15} /></span><b>{product.name}</b></div>, product.sku, product.category, <strong>{formatNumber(product.stock)} {product.unit}</strong>, formatMoney(product.price), <span className={`status-pill ${product.stock < 12 ? 'warning' : 'success'}`}>{product.stock < 12 ? 'منخفض' : 'متوفر'}</span>])} /></section></>
}

function Debts({ showToast }: { showToast: (message: string) => void }) {
  const debts = [['محمد الحسن', 'عميل', 'منذ ٢٥ كانون الأول', '$ 1,250.00', 'متأخرة'], ['مطعم الياسمين', 'عميل', 'منذ ٢٧ كانون الأول', '$ 840.00', 'قريبة الاستحقاق'], ['مؤسسة البركة', 'مورد', 'منذ ٢٨ كانون الأول', '$ 620.00', 'لصالحك']]
  return <><PageIntro eyebrow="المتابعة المالية" title="الذمم والديون" description="اعرف ما لك وما عليك، وتابع مواعيد الاستحقاق." action="تسجيل تسديد" onAction={() => showToast('سيتم فتح نموذج التسديد في الخطوة التالية')} /><div className="debt-cards"><div className="debt-card receivable"><span>إجمالي لك</span><strong>$ 4,820.00</strong><small>12 عميلاً لديهم رصيد</small><ArrowDownLeft size={22} /></div><div className="debt-card payable"><span>إجمالي عليك</span><strong>$ 2,180.00</strong><small>4 موردين لديهم رصيد</small><ArrowUpLeft size={22} /></div><div className="debt-card net"><span>صافي الذمم</span><strong>$ 2,640.00</strong><small>الرصيد الصافي لصالحك</small><CircleDollarSign size={22} /></div></div><section className="panel table-panel"><div className="panel-heading"><div><h2>الحسابات المفتوحة</h2><p>الأطراف التي لديها حركة غير مسددة</p></div><button className="text-button">تصدير التقرير <ArrowDownLeft size={15} /></button></div><DataTable headers={['الطرف', 'النوع', 'آخر حركة', 'الرصيد', 'الحالة', 'كشف الحساب']} rows={debts.map(([name, type, date, amount, status]) => [<div className="contact-cell"><span className="contact-avatar">{name[0]}</span><b>{name}</b></div>, type, date, <strong>{amount}</strong>, <span className={`status-pill ${status === 'متأخرة' ? 'danger' : status === 'لصالحك' ? 'success' : 'warning'}`}>{status}</span>, <button className="statement-button" onClick={() => shareStatementViaWhatsApp(name, amount)}>PDF / واتساب</button>])} /></section></>
}

function CashReports() {
  return <><PageIntro eyebrow="المالية" title="الصندوق والتقارير" description="راقب أرصدة الصناديق وحركة النقد والعملات." action="حركة جديدة" onAction={() => undefined} /><section className="cash-grid"><div className="panel cash-balance"><div className="panel-heading"><div><h2>أرصدة الصناديق</h2><p>الرصيد الحالي حسب العملة وطريقة التحصيل</p></div><button className="icon-button"><MoreDots /></button></div><CashRow icon={Wallet} label="الصندوق النقدي" detail="دولار أمريكي" value="$ 3,842.50" tone="teal" /><CashRow icon={Wallet} label="الصندوق النقدي" detail="ليرة سورية" value="١٢,٤٨٠,٠٠٠ ل.س" tone="blue" /><CashRow icon={Smartphone} label="محفظة شام كاش" detail="دولار أمريكي" value="$ 1,260.00" tone="purple" /><CashRow icon={Smartphone} label="محفظة شام كاش" detail="ليرة سورية" value="٤,٨٥٠,٠٠٠ ل.س" tone="orange" /></div><div className="panel report-list"><div className="panel-heading"><div><h2>تقارير جاهزة</h2><p>ملخصات تساعدك في اتخاذ القرار</p></div></div><ReportItem icon={BarChart3} title="ملخص المبيعات" description="حسب اليوم والعملة وطريقة الدفع" /><ReportItem icon={FileText} title="كشف حركة الصندوق" description="المقبوضات والمصروفات والتحويلات" /><ReportItem icon={Landmark} title="ميزان المراجعة" description="متاح في الوضع المحاسبي المتقدم" locked /></div></section></>
}

function CashRow({ icon: Icon, label, detail, value, tone }: { icon: LucideIcon; label: string; detail: string; value: string; tone: string }) { return <div className="cash-row"><span className={`cash-icon tone-${tone}`}><Icon size={18} /></span><div><strong>{label}</strong><small>{detail}</small></div><b>{value}</b><ChevronLeft size={16} className="muted-icon" /></div> }
function ReportItem({ icon: Icon, title, description, locked = false }: { icon: LucideIcon; title: string; description: string; locked?: boolean }) { return <button className={`report-item ${locked ? 'locked' : ''}`}><span className="report-icon"><Icon size={18} /></span><span><strong>{title}</strong><small>{description}</small></span>{locked ? <span className="advanced-tag">متقدم</span> : <ChevronLeft size={16} className="muted-icon" />}</button> }

function SettingsView({ advancedMode, setAdvancedMode, showToast }: { advancedMode: boolean; setAdvancedMode: (value: boolean) => void; showToast: (message: string) => void }) {
  const importBackup = async (file: File, kind: 'json' | 'xlsx') => {
    try { if (kind === 'json') await importJsonBackup(file); else await importExcelBackup(file); showToast('تم استيراد النسخة الاحتياطية بنجاح') } catch { showToast('تعذر قراءة ملف النسخة الاحتياطية') }
  }
  return <><PageIntro eyebrow="التحكم والتخصيص" title="الإعدادات" description="خصص بيانات المنشأة وطريقة ظهور النظام بما يناسب نشاطك." /><div className="settings-layout"><section className="panel settings-panel"><div className="panel-heading"><div><h2>بيانات المنشأة</h2><p>تظهر هذه المعلومات على الفواتير والتقارير</p></div><button className="outline-button" onClick={() => showToast('تم حفظ بيانات المنشأة')}>حفظ التغييرات</button></div><div className="form-grid"><label>اسم المنشأة<input defaultValue="متجر الميرة" /></label><label>نوع النشاط<select defaultValue="pos"><option value="pos">متجر / نقطة بيع</option><option value="wholesale">مستودع / تجارة جملة</option><option value="exchange">صرافة وحوالات</option></select></label><label>العملة الأساسية<select defaultValue="USD"><option>USD — دولار أمريكي</option><option>SYP — ليرة سورية</option><option>TRY — ليرة تركية</option></select></label><label>الموقع<input defaultValue="دمشق، المزة" /></label></div></section><section className="panel settings-panel"><div className="panel-heading"><div><h2>خيارات الواجهة</h2><p>اختر مستوى التفاصيل الذي يناسب عملك اليومي</p></div></div><div className="setting-row"><div className="setting-symbol"><SlidersHorizontal size={18} /></div><div><strong>الوضع المحاسبي المتقدم</strong><span>إظهار شجرة الحسابات والقيود اليومية وميزان المراجعة</span></div><button className={`toggle ${advancedMode ? 'on' : ''}`} onClick={() => setAdvancedMode(!advancedMode)} aria-label="تفعيل الوضع المحاسبي المتقدم"><i /></button></div><div className="setting-row"><div className="setting-symbol"><Smartphone size={18} /></div><div><strong>العمل بدون إنترنت</strong><span>حفظ العمليات محلياً ومزامنتها عند عودة الاتصال</span></div><span className="coming-soon">نشط</span></div></section><section className="panel settings-panel"><div className="panel-heading"><div><h2>النسخ الاحتياطي</h2><p>صدّر نسخة كاملة من بياناتك أو استوردها على جهاز آخر.</p></div></div><div className="backup-actions"><button className="outline-button" onClick={() => exportJsonBackup()}>تصدير JSON</button><button className="outline-button" onClick={() => exportExcelBackup()}>تصدير Excel</button><label className="outline-button file-button">استيراد JSON<input type="file" accept=".json,application/json" onChange={(event) => event.target.files?.[0] && importBackup(event.target.files[0], 'json')} /></label><label className="outline-button file-button">استيراد Excel<input type="file" accept=".xlsx,.xls" onChange={(event) => event.target.files?.[0] && importBackup(event.target.files[0], 'xlsx')} /></label></div></section><SettingsExtras showToast={showToast} /></div>{advancedMode && <section className="panel advanced-panel"><div className="panel-heading"><div><h2>المحاسبة المتقدمة</h2><p>عرض مبسط لشجرة الحسابات وميزان المراجعة من البيانات المحلية.</p></div><span className="advanced-tag">مفعل</span></div><div className="advanced-grid"><div><strong>الأصول</strong><span>١٠٠٠ الصندوق النقدي</span><span>١١٠٠ شام كاش</span><b>مدين: $ 5,102.50</b></div><div><strong>الالتزامات وحقوق الملكية</strong><span>٢٠٠٠ ذمم الموردين</span><span>٣٠٠٠ رأس المال</span><b>دائن: $ 5,102.50</b></div><div><strong>الإيرادات</strong><span>٤٠٠٠ إيرادات المبيعات</span><b>دائن: $ 1,284.50</b></div></div></section>}<div className="info-banner"><span className="brand-mark small"><i /><i /></span><div><strong>مصمم ليتوسع مع منشأتك</strong><p>كل عملية بيع تُحفظ محلياً وتدخل طابور المزامنة، مع منع ترحيل أي قيد غير متوازن.</p></div><ChevronLeft size={18} /></div></>
}

function DataTable({ headers, rows }: { headers: string[]; rows: React.ReactNode[][] }) { return <div className="table-scroll"><table><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>)}</tbody></table></div> }

export default App
