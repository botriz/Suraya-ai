# ثریا | Suraya

سامانه خدمات عمومی هوش مصنوعی و زیرساخت مرحله‌ای جهان دیجیتال ثریا.

## وضعیت فعلی

این مخزن در حال حاضر یک **هسته خدمات عمومی عملیاتی با قابلیت ثبت سفارش در PostgreSQL** و یک **بنیاد فقط‌خواندنی برای API جهان دیجیتال** را فراهم می‌کند. وجود پوشه‌ها یا قراردادهای هوشمند به‌تنهایی به معنی فعال بودن آن قابلیت‌ها در محیط عملیاتی نیست.

### قابلیت‌های قابل استفاده در این نسخه

- صفحه عمومی خدمات فارسی در مسیر `/`.
- فهرست خدمات در `GET /api/services`.
- وضعیت سرویس در `GET /api/status`.
- وضعیت دقیق قابلیت‌های فعال و غیرفعال در `GET /api/capabilities`.
- نسخهٔ قابل نصب وب‌اپ (PWA) با پوستهٔ آفلاین محدود؛ APIها و داده‌های پویا هرگز در حافظهٔ آفلاین ذخیره نمی‌شوند.
- رابط اصلی موبایل در سه فضای داخلی «جهان»، «خدمات» و «اتصالات»؛ پیمایش صفحه درون هر فضای فعال انجام می‌شود.
- سلامت فرایند در `GET /health`.
- آمادگی پایگاه داده و وضعیت جهان دیجیتال در `GET /ready`.
- ثبت درخواست خدمات در `POST /api/order`، فقط در صورت آماده بودن PostgreSQL.
- API بنیاد جهان دیجیتال در `/api/world/v1`؛ خواندنی و بدون فعال‌سازی اقدامات خودکار یا پرداخت واقعی.

## راه‌اندازی محلی

نیازمندی: Node.js 20 یا جدیدتر و npm.

```bash
npm install
cp .env.example .env
```

مقدار `DATABASE_URL` را در فایل `.env` با نشانی PostgreSQL خود جایگزین کنید. بدون پایگاه داده، صفحه عمومی اجرا می‌شود اما ثبت سفارش با پاسخ 503 غیرفعال می‌ماند.

اجرای توسعه با بارگذاری مجدد خودکار:

```bash
npm run dev
```

اجرای عادی:

```bash
npm start
```

اجرای بررسی‌ها و تست‌ها:

```bash
npm run check
```

## مسیرهای API

| روش | مسیر | کاربرد |
|---|---|---|
| GET | `/health` | زنده بودن فرایند |
| GET | `/ready` | آمادگی پایگاه داده و قابلیت جهان دیجیتال |
| GET | `/api/status` | وضعیت سرویس و ثبت سفارش |
| GET | `/api/capabilities` | وضعیت امن و بدون افشای رازِ قابلیت‌های فعال |
| GET | `/api/services` | کاتالوگ خدمات |
| POST | `/api/order` | ثبت درخواست مشتری |
| GET | `/api/operator/v1/orders` | فهرست خصوصی سفارش‌ها با توکن اپراتور |\n| GET | `/api/operator/v1/orders/:publicId/events` | تاریخچه خصوصی تغییرات سفارش |\n| PATCH | `/api/operator/v1/orders/:publicId` | تغییر وضعیت و پیش‌فاکتور سفارش |\n| GET | `/api/world/v1/status` | وضعیت بنیاد جهان دیجیتال |
| GET | `/api/world/v1/manifest` | مشخصات نسخه و قابلیت‌های فعال |
| GET | `/api/world/v1/events` | رویدادهای عمومی ثبت‌شده |

## استقرار رایگان

برای شروع بدون VPS و بدون دیتابیس پولی، از [راهنمای استقرار رایگان Render Free + Neon Free](FREE_DEPLOYMENT.md) و فایل `render.yaml` استفاده کنید.

- برنامه روی Render Free اجرا می‌شود و PostgreSQL روی Neon Free قرار می‌گیرد.
- از Render Postgres Free برای داده‌های واقعی استفاده نکنید؛ دیتابیس رایگان Render پس از ۳۰ روز منقضی می‌شود.
- سرویس رایگان Render پس از ۱۵ دقیقه بی‌کاری خاموش می‌شود و درخواست بعدی ممکن است با تأخیر بیدار شود.
- ثبت سفارش را فقط وقتی فعال بدانید که `/ready` و `/api/status` وضعیت سالم نشان دهند و آزمون ثبت و خواندن سفارش موفق باشد.

## مرزهای امنیتی و عملیاتی

- پرداخت واقعی تا زمان پیاده‌سازی تأیید سمت سرور و اعتبارسنجی امضای webhook فعال نیست.
- API جهان دیجیتال در مرحله بنیاد و فقط‌خواندنی است.
- کیف پول و کلیدهای خصوصی نباید در پاسخ API یا مخزن کد قرار گیرند.
- محدودکننده درخواست فعلی درون‌حافظه‌ای و مناسب یک نمونه سرور است؛ برای چند نمونه به محدودسازی توزیع‌شده نیاز است.
- ماژول‌های قدیمی در پوشه‌های دیگر تا زمان تبدیل به ماژول‌های سازگار با ESM، افزودن وابستگی‌های لازم و تست مستقل، بخشی از مسیر اجرایی اصلی محسوب نمی‌شوند.
- متغیرهای محرمانه را فقط در تنظیمات امن محیط میزبانی قرار دهید و هرگز در Git commit نکنید.

## اسناد

- [راهنمای استقرار](DEPLOYMENT.md)
- [مستندات API جهان دیجیتال](docs/digital-world-api-v1.md)
- [نقشه راه جهان دیجیتال](docs/digital-world-roadmap.md)
- [مالکیت پروژه](OWNERSHIP.md)
- [معماری هسته مستقل و انتقال میزبانی](docs/portable-core-and-infrastructure-independence.md)
- [نقشه راه کیف پول و بلاک‌چین اختصاصی](docs/wallet-and-independent-blockchain-roadmap.md)


## Legacy setup scripts

The old `setup.js`, `suraya-master-setup.js`, and `setup-revenue.js` bootstrappers are disabled. They previously overwrote application files, generated placeholder credentials, or created simulated wallet/payment state. Do not run them. The active service is deployed from reviewed Git commits and uses PostgreSQL migrations.


## Revenue operations v1

- Public order intake is available at `POST /api/order`.
- Private operator endpoints are mounted at `/api/operator/v1` and require `Authorization: Bearer <SURAYA_OPERATOR_TOKEN>`.
- The operator desk is served at `/operator.html`; it supports listing/filtering orders, quoting, status transitions, internal notes, and delivery timestamps.
- Migration `002_revenue_operations.sql` adds quote fields and an immutable event history for operator changes.
- Configure a long random `SURAYA_OPERATOR_TOKEN` in the Render service environment before using the operator desk. The operator API intentionally fails closed when it is missing.
- This release does not charge customers, send invoices, deliver generated AI content, or activate subscriptions. Quotes and fulfilment remain manual until a payment provider and production AI provider are configured and tested.


## Creator content engine

- Creator UI: `/creator.html`.
- API: `POST /api/creator/v1/draft`.
- Configure `AI_API_KEY` in the hosting environment. Optional: `AI_BASE_URL` (OpenAI-compatible API base URL) and `AI_MODEL`.
- The engine validates topic, platform, tone, language and model output. It fails closed without a provider key and never publishes content automatically.
- Supported platform targets: Instagram, YouTube, Rubika, Telegram and LinkedIn. Supported languages: Persian, English, Arabic and Turkish.
- This code integration is not a claim that the provider is configured or that generation is live. Provider credentials and billing/quota must be configured separately.


## وضعیت قابلیت‌ها و فعال‌سازی

پاسخ `GET /api/capabilities` مرجع وضعیت اجرایی قابلیت‌هاست و هیچ مقدار محرمانه‌ای برنمی‌گرداند:

- ثبت درخواست و دفتر سفارش: با آماده بودن PostgreSQL فعال است.
- تولید پیش‌نویس محتوا: فقط با تنظیم امن `AI_API_KEY` در محیط میزبانی فعال می‌شود.
- پنل اپراتور: به `SURAYA_OPERATOR_TOKEN` و پایگاه دادهٔ آماده نیاز دارد.
- پرداخت آنلاین، اتصال OAuth شبکه‌های اجتماعی، کیف پول واقعی، حساب‌های کاربری سمت سرور و انتشار خودکار: در این نسخه غیرفعال‌اند.
- فایل ویدئوی پس‌زمینه در این نسخه وجود ندارد؛ این بخش عمداً خارج از محدودهٔ انتشار فعلی است.

وب‌اپ را می‌توان از مرورگر سازگار روی صفحهٔ اصلی گوشی نصب کرد. حالت آفلاین فقط پوستهٔ سایت را نگه می‌دارد؛ ثبت سفارش، تولید محتوا و سایر درخواست‌های API برای کارکردن به اتصال شبکه نیاز دارند.


## Social Operations workspace

- Unified social operations UI: `/social-studio.html`, linked from the `social_monthly` and `social_content` service entries.
- Includes platform directory, AI draft workspace, browser-local editorial calendar, analytics readiness, and central health/capability view.
- Draft generation calls `POST /api/creator/v1/draft`; it requires the provider to be configured through the hosting environment.
- The editorial calendar is local to the current browser in this release; it is not synced to PostgreSQL and does not schedule publishing.
- Account OAuth, platform write scopes, automatic publishing, and verified analytics remain disabled until official adapters and security controls are implemented.
- See `docs/social-operations-v1.md` for architecture, permission boundaries, and next implementation gates.


## Central operations dashboard

- Read-only operations overview: `/control-center.html`.
- Reads `/api/status`, `/api/capabilities`, and `/api/services` to display server-reported health, enabled capabilities, and the active service catalogue.
- Reports deterministic diagnostics for disabled capabilities; it does not run production repairs or claim autonomous AI control.
- The Social Operations workspace is available at `/social-studio.html`.
