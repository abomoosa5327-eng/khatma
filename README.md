# ختمتي الشهرية — نسخة الموقع الكاملة

- تاريخ هذه النسخة الاحتياطية: 2026-12-15
- نسخة العامل المنشورة على Cloudflare وقت النسخ: 335dfaff-1237-4acf-9dbb-674b790eb397 (app.js?v=273، styles.css?v=253، sw kh-175)
- رابط الموقع: https://khatma.islamic1.workers.dev
- بوت التليجرام: @Khatmty1bot

## المحتوى
- `site/` — كل ملفات الواجهة: الصفحات، app.js، styles.css، الأصول، الأيقونات واللوجو الجديد، الخطوط، بيانات التدبر، ملفات المصحف، manifest.webmanifest، sw.js، offline.html.
- `src/index.js` — العامل (Worker): مسارات الواجهة البرمجية، تسجيل الدخول والجلسات، الختمات، البطاقات والشهادات، منطق البوت.
- `wrangler.jsonc` — إعدادات النشر والارتباطات (D1، KV، الأصول، الكرون).
- `schema.sql` — مخطط قاعدة البيانات D1 كاملًا (25 جدولًا و25 فهرسًا) بدون أي بيانات مستخدمين.
- `package.json` — أوامر التشغيل والنشر.

## المتطلبات
- Node.js 20 أو أحدث
- حساب Cloudflare (الخطة المجانية تكفي)
- wrangler

## خطوات النشر من الصفر
1. `npm install`
2. `npx wrangler login`
3. أنشئ قاعدة D1: `npx wrangler d1 create khatma-shahriya` ثم ضع `database_id` الناتج في `wrangler.jsonc`.
4. أنشئ مساحة KV: `npx wrangler kv namespace create KV` ثم ضع `id` الناتج في `wrangler.jsonc`.
5. طبّق المخطط: `npx wrangler d1 execute khatma-shahriya --remote --file=./schema.sql`
6. ارفع الأسرار (القيم لا تُحفظ في الملفات):
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_WEBHOOK_SECRET`
   - `TELEGRAM_BOT_USERNAME`
   - `PASSWORD_PEPPER`
   - `VAPID_PUBLIC_KEY` و`VAPID_PRIVATE_JWK` و`VAPID_SUBJECT` (إشعارات الويب)
   - `GOOGLE_CLIENT_ID` (اختياري)
   مثال: `npx wrangler secret put TELEGRAM_BOT_TOKEN`
7. انشر: `npx wrangler deploy`

## ملاحظة قبل النشر
`ADMIN_EMAIL` في `wrangler.jsonc` محطوط كقيمة افتراضية `admin@example.com` — غيّرها لإيميلك قبل النشر.

## تنبيه مهم عند التحديث
مجلد `site/` لازم يترفع كاملًا مع العامل في نفس أمر النشر. رفع ملف العامل وحده يمسح كل الأصول الثابتة من الموقع ويظهر خطأ 1101.

## تحديث نسخة الواجهة بعد أي تعديل
- ارفع رقم `?v=` في `site/index.html` لكل من app.js وstyles.css وملفات الصور المعدّلة.
- ارفع `VER` داخل `site/sw.js` حتى يُحدَّث كاش المستخدمين.
- للاختبار بدون نشر: `npx wrangler versions upload` ثم افتح رابط المعاينة، وبعد الموافقة `npx wrangler versions deploy`.

## ملاحظة عن صور صفحات المصحف
صور الصفحات (`site/mushaf/` للمصحف المحفّز و`site/mushaf-mad/` لمصحف المدينة) حجمها حوالي 148 ميجابايت، فمش مرفوعة في هذه الحزمة عشان حجمها. الطريقة الوحيدة لاسترجاعها بالظبط زي ما هي:
```
bash tools/fetch-mushaf-pages.sh
```
شغّل السكربت قبل أي نشر، لأن `site/precache.json` بيضم صفحات المصحف للتحميل بدون إنترنت. السكربت بينزّل الـ 726 صفحة من الموقع الحالي حسب القائمة في `tools/mushaf-pages.txt`. لو الموقع اتقفل يومًا، الصور موجودة كمان في أرشيف Google Drive اللي اتبنى منه الموقع.

## اللي مش موجود في الحزمة
- `node_modules/` — بيتعمل بـ `npm install`.
- أي أسرار أو توكنات — كلها متغيرات بيئة على Cloudflare (القائمة فوق بأسماء المتغيرات بس، بدون قيم).
- بيانات المستخدمين — الحزمة فيها `schema.sql` بس، بدون أي صفوف بيانات.
- ملفات `shot*.js` — سكربتات تصوير للاختبار فقط، مش جزء من الموقع.

## حالة الميزات في هذه النسخة
الختمة الشهرية، الختمة السنوية التدبرية، رحلتك مع سورة البقرة (الورد اليومي، العنوان اليومي، محطات كل 7 أيام، السجل، الحسنات 258,640، القارئ بصيغتي المصحف)، الإشعارات وصوتها الجديد، والعمل بدون إنترنت مع إرسال المنجز المتأخر مرة واحدة.
