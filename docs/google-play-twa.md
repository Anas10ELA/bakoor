# بكور على Google Play (Trusted Web Activity) — دليل التحضير

> أُعدّ في 2 ديسمبر 2026 (الدفعة L3). لا شيء هنا يُنفَّذ تلقائياً: كل خطوة بقرار المالك وبحسابه.
> الطريق: Trusted Web Activity (TWA) — تطبيق أندرويد خفيف يفتح الموقع المنشور بملء الشاشة. لا كود أندرويد منفصل، وكل تحديث للموقع يصل للتطبيق فوراً.

## ما هو جاهز الآن [مُشغَّل 2026-12-02]

| الشرط | الحالة |
|---|---|
| التطبيق قابل للتثبيت (PWA) | ✅ فحص Chrome نفسه (`Page.getInstallabilityErrors`) على الموقع: لا خطأ في الـ manifest ولا في عامل الخدمة |
| `manifest.webmanifest`: الاسم، `start_url`، `display: standalone`، أيقونات 192 و512 (maskable) | ✅ |
| سياسة الخصوصية برابط عام | ✅ `https://bakoor-42e34f57.base44.app/privacy.html` |
| طريق حذف الحساب داخل التطبيق + رابط ويب | ✅ «حسابي ← احذف حسابي» (L1)، وقسم «حقوقك» في صفحة الخصوصية |
| تسجيل الدخول بـ Google يعمل خارج المتصفحات الداخلية | ✅ (TWA يفتح في Chrome الحقيقي، لا WebView) |

## ما يجب حسمه قبل البناء

1. **النطاق (Domain) — قرار مهم:** التطبيق على Play سيُربط بنطاق واحد. الآن `bakoor-42e34f57.base44.app`. لو انتقلت لاحقاً إلى نطاق خاص (مثل `bakoor.app`) ستحتاج إصداراً جديداً للتطبيق. الأفضل حسم النطاق أولاً.
2. **ملف ربط النطاق `/.well-known/assetlinks.json`:** [مُشغَّل] Base44 تجيب هذا المسار الآن بنفسها: `200 application/json` ومحتواه `[]`. يجب التأكد أنها تقبل ملفنا (`public/.well-known/assetlinks.json` في المشروع) بعد النشر — إن بقي `[]` فسيظهر شريط عنوان أعلى التطبيق، والحل: نطاق خاص، أو سؤال دعم Base44.
3. **شارة «Made with Base44»** ستظهر داخل التطبيق أيضاً (A-05، لا تعطّل شيئاً) حتى الخطة المدفوعة.
4. **حساب مطوّر Google Play:** 25 دولاراً مرة واحدة، والتحقق من الهوية.

## الخطوات (على جهازك، خارج مجلد المشروع)

1. ثبّت Bubblewrap (أداة Google لـ TWA)، وتحتاج Java وAndroid SDK (تنزّلهما الأداة عند أول تشغيل):
   ```powershell
   npm install -g @bubblewrap/cli
   ```
   (هذا تثبيت عام على جهازك، لا داخل المشروع، فلا يتعارض مع قاعدة pnpm.)
2. في مجلد جديد مثل `C:\Users\<you>\bakoor-android`:
   ```powershell
   bubblewrap init --manifest https://bakoor-42e34f57.base44.app/manifest.webmanifest
   ```
   - معرّف الحزمة (Package ID) — اختره مرة واحدة ولا يتغير، مثل `app.bakoor.planner`.
   - مفتاح التوقيع: احفظ ملف المفتاح وكلمتي المرور في مكان آمن خارج المشروع. **لا تضعه في git ولا ترسله لأحد.**
3. البناء:
   ```powershell
   bubblewrap build
   ```
   ينتج `app-release-bundle.aab`.
4. في Play Console: أنشئ التطبيق، فعّل **Play App Signing**، وارفع الـ `.aab` في «Internal testing» أولاً.
5. من Play Console ← App integrity ← انسخ **SHA-256 certificate fingerprint** (مفتاح Play، لا مفتاحك المحلي فقط).
6. أنشئ في المشروع `public/.well-known/assetlinks.json` (أطلب مني ذلك مع البصمة واسم الحزمة):
   ```json
   [{
     "relation": ["delegate_permission/common.handle_all_urls"],
     "target": { "namespace": "android_app", "package_name": "<PACKAGE_ID>", "sha256_cert_fingerprints": ["<SHA256>"] }
   }]
   ```
   ثم انشر (`pnpm deploy:site`) وتحقق أن الرابط يعيد ملفنا لا `[]`.
7. ثبّت التطبيق من «Internal testing» على هاتفك: لا شريط عنوان = الربط صحيح.
8. بيانات المتجر: الوصف، لقطات (لديك `bakoor_media/`)، رابط الخصوصية، استبيان «Data safety» (البريد والاسم للدخول؛ بيانات التخطيط؛ لا مشاركة مع طرف ثالث سوى Base44 وAlAdhan؛ الحذف عبر «احذف حسابي»).

## ما لا يتغير
الموقع نفسه وحساباته وبياناته؛ التطبيق نافذة عليه. لا رفع للجداول، ولا تغيير في Base44.
