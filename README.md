# وَثيق — نظام محاسبي وإداري

نسخة أولية عربية RTL لنظام محاسبي وإداري مخصص للسوق السوري. الواجهة مبنية بـ React وTypeScript وVite، مع إعداد Tailwind جاهز للتوسع، وطبقة نطاق محاسبية مستقلة ومخطط SQL أولي.

## التشغيل

```bash
pnpm install
pnpm dev
```

## الاختبارات والبناء

```bash
pnpm test
pnpm build
```

## الهيكل

- `src/App.tsx`: واجهة لوحة التحكم والواجهات الأساسية.
- `src/styles.css`: نظام الألوان والتجاوب والتصميم البصري.
- `src/domain/accounting.ts`: قواعد القيد المزدوج وتنسيق العملات.
- `db/schema.sql`: مخطط الجداول المحاسبية المقترح.
- `requirements.md` و`architecture.md`: مرجع المنتج والمعمارية.
- `DEPLOYMENT.md`: خطوات ربط D1 والأسرار وبناء APK وEXE.
