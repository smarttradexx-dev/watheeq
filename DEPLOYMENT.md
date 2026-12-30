# تسليم وَثيق

## Worker وD1

تم تثبيت D1 database id في `worker/wrangler.toml`. قبل النشر، عرّف الأسرار من خلال Wrangler، ولا تضعها في Git:

```bash
cd worker
wrangler secret put SESSION_SECRET
wrangler secret put AO_DEVELOPER_PASSWORD
wrangler secret put INTEGRATION_ENCRYPTION_KEY
wrangler secret put WHATSAPP_VERIFY_TOKEN
wrangler d1 migrations apply watheeq --remote
wrangler deploy
```

ضع كلمة مرور المطوّر التي تعتمدها الإدارة في `AO_DEVELOPER_PASSWORD`، ثم استخدم نفس المسار في واجهة مولّد الترخيص. يجب أن يكون `INTEGRATION_ENCRYPTION_KEY` قيمة عشوائية طويلة وثابتة؛ فقدانها يمنع فك رموز تكاملات الواتساب القديمة.

لربط الواجهة، اضبط `VITE_API_BASE_URL` على عنوان Worker قبل البناء. لا تستخدم كلمة المرور أو Token في متغيرات `VITE_*` لأنها تصل إلى المتصفح.

## GitHub Actions

Workflow `.github/workflows/build-apps.yml` يبني `Watheeq.apk` و`Watheeq.exe` ويرفعهما كـ artifacts عند كل push إلى `main` أو عند تشغيله يدويًا. Android يُنشأ بواسطة Capacitor، وWindows بواسطة Tauri.

## واتساب

استخدم `/api/webhook/whatsapp` كعنوان Webhook. يدعم Worker صيغة WhatsApp Cloud API وصيغة UltraMsg، ويُخزّن Token مشفراً داخل D1 بعد حفظه من صفحة الإعدادات.
