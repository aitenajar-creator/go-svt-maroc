# خطة طرح Content-Security-Policy على مراحل

وثيقة تصميم (لا تفرض أي سياسة بعد). بُنيت على جرد فعلي للمستودع
بتاريخ 2027‑01‑02، وتُقرأ مع `GO-SVT-MAROC-MERGED-SECURITY-REPORT-AR.md`
و`PHASE0-STATUS.md`.

## 1) قيود الاستضافة تفرض الشكل

- الموقع منشور على **GitHub Pages**: لا ترويسات HTTP مخصصة ممكنة.
- CSP عبر `<meta http-equiv="Content-Security-Policy">` تعمل كسياسة
  تنفيذية فقط؛ توجيهات `frame-ancestors` و`report-uri`/`report-to`
  و`sandbox` تُتجاهَل في الوسم، و`Report-Only` عبر meta غير موثوق.
- لذلك الطرح الواقعي على Pages: **meta تنفيذية متساهلة نسبيًا على
  موجات صفحات**، مع رصد الانتهاكات داخل اختبارات Playwright
  (حدث `securitypolicyviolation`) بدل نقطة تجميع خادمية.
- ترويسات حقيقية (مع تقارير) تتطلب لاحقًا تغيير الاستضافة أو واجهة
  أمامية (مثل Cloudflare) — قرار مالك مؤجل، غير مطلوب للبدء.

## 2) الجرد الفعلي (مجموعة الملفات المنشورة، دون design-upgrade/tests)

| المؤشر | العدد |
|---|---|
| ملفات HTML / JS | 101 / 83 |
| كتل `<script>` داخلية (بلا src) | 88 |
| معالجات أحداث داخلية (`onclick=` إلخ) | 3 في 3 ملفات (index، offline، test-runner) — حُوّلت كلها إلى `addEventListener` |
| `javascript:` URLs | 0 |
| `eval(` / `new Function` | 0 / 0 |
| `document.write` | 3 مواضع (مسار احتياطي لقارئ الدرس) |
| مضيفو سكربتات ثابتة | `cdn.jsdelivr.net` فقط (كلها الآن مثبتة الإصدار + SRI) |
| محمّلات ديناميكية | jsDelivr فقط بعد هذا الجرد (PDF.js ×2، three، Supabase، html2pdf، jsPDF — كلها SRI) |
| مضيفو موارد أخرى | Google Fonts ‏(CSS ‏34، خطوط 6)، صور Wikimedia ‏(18)، Unsplash ‏(12) |
| `wss://` حرفية في الكود | لا شيء — عناوين Realtime/LiveKit تُشتق من الإعدادات والخادم ديناميكيًا |

الخبر الجيد: سطح الهجوم النصي صغير نسبيًا (88 كتلة داخلية و3 معالجات
فقط، أُزيلت لاحقًا لصالح `addEventListener`)، فالانتقال لسياسة صارمة
ممكن على موجات. أسوأ ما بقي:
`document.write` في قارئ الدرس (يحتاج إعادة هيكلة منفصلة الحساسات)،
واتساع `connect-src` الضروري حاليًا (انظر §4).

## 3) السياسة التجريبية المقترحة (موجة 1: صفحات بلا أي سكربت داخلي)

صفحات عديدة في الجذر بلا كتل داخلية وبلا معالجات (مثال: `admin.html`،
`school-admin.html`، `school-student.html`، `school-finance.html`…).
هذه تُثبت الجدوى بلا أي `unsafe-inline` للسكربتات:

```html
<meta http-equiv="Content-Security-Policy" content="
  default-src 'self';
  script-src 'self' https://cdn.jsdelivr.net;
  style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
  font-src 'self' data: https://fonts.gstatic.com;
  img-src 'self' data: blob: https://images.unsplash.com https://commons.wikimedia.org;
  connect-src 'self' https://*.supabase.co wss://*.supabase.co wss: https://cdn.jsdelivr.net;
  worker-src 'self' blob: https://cdn.jsdelivr.net;
  frame-src 'self' 'srcdoc' https://www.youtube-nocookie.com;
  media-src 'self' blob: data:;
  object-src 'none';
  base-uri 'self';
  form-action 'self';
  manifest-src 'self'">
```

ملاحظات على المسودة:

- `wss:` العامة مؤقتة لأن نطاقات LiveKit تأتي من خادم التوكنات
  ديناميكيًا؛ تُضيَّق بعد جردها من لقطة الإنتاج (مرحلة 0‑ب).
- `frame-src` يشمل `srcdoc` لمعاينات المستندات وYouTube لصفحة التضمين.
- روابط `<a href>` الخارجية (وزارات ومنصات) لا تحتاج أي توجيه.
- التراجع فوري: إزالة سطر الـmeta الواحد.

## 4) الموجات والبوابات

1. **موجة 1 (تجربة)**: سياسة §3 على صفحات الموجة‑1 فقط + اختبار
   Playwright يجمع `securitypolicyviolation` عبر
   `addInitScript` ويفرض صفر انتهاكات في تدفقاتها. بوابة: خضرة كاملة.
2. **موجة 2 (انتقالية)**: بقية الصفحات بسياسة نفسها لكن مع
   `script-src 'unsafe-inline'` مؤقتًا للكتل الـ88 الداخلية، بعد
   تحويل المعالجات الداخلية الثلاثة إلى `addEventListener` (تم).
   بوابة: صفر انتهاكات في كل التدفقات المسجلة.
3. **موجة 3 (صارمة)**: استخراج الكتل الداخلية إلى ملفات خارجية
   (أو بصمات hash لكل كتلة) وحذف `unsafe-inline` نهائيًا، ثم — إن
   وافق المالك على تغيير الاستضافة — نقل السياسة إلى ترويسات مع
   تقارير حقيقية وتضييق `connect-src`.
4. **`document.write` في قارئ الدرس** يُعالج بمفرده قبل إدخال القارئ
   في أي موجة (استبدال المستند كاملًا يتطلب بديل DOM مدروسًا).

## 5) مصفوفة تحقق مقترحة قبل أي توسيع

لكل موجة: تسجيل دخول التلميذ، فتح درس في القارئ، معاينة/تصدير PDF
(جدول السبورة وPDF.js)، مختبر ثلاثي الأبعاد (three)، رفع مرفق محادثة
(tus)، جلسة LiveKit، تضمين YouTube، صور Unsplash/Wikimedia،
التسجيل دون اتصال (Service Worker)، وبوابات الآباء/الإدارة في الموجة 1.

## 6) قرارات مالك مطلوبة قبل التنفيذ

1. اعتماد صفحات الموجة 1 والسياسة أعلاه كما هي أم بعد التعديل؟
2. قبول `wss:` العامة مؤقتًا إلى حين جرد نطاقات LiveKit، أم تأجيل
   الموجة إلى ما بعد لقطة الإنتاج؟
3. هل يُخطط لاحقًا لاستضافة بترويسات حقيقية، أم يكفي meta نهائيًا؟

## 7) حالة التنفيذ (2027‑01‑02)

- **موجة 1 — مُدمجة (#847):** سياسة صارمة على الصفحات الـ13 صفر‑الداخلية،
  بلا `'unsafe-inline'` للسكربتات.
- **موجة 2 — مُدمجة (#848):** السياسة الانتقالية على الصفحات الـ86
  المتبقية (99 منشورة بسياسة). أظهر CI أن `laboratory.html` يجلب
  `commons.wikimedia.org/w/api.php` وقت التشغيل، فأُدرج
  `commons.wikimedia.org` في `connect-src` لكل السياسات.
- **موجة 3 — مُدمجة (#849):** استخراج الكتل الداخلية التنفيذية الـ87
  كلها إلى ملفات خارجية بنفس الموضع والترتيب (منها ملف مشترك واحد
  لصفحات التدريب الـ68 المتطابقة الكتلة، وتحديث قالب المولّد)، وإزالة
  `'unsafe-inline'` من `script-src` في الـ99 صفحة كلها. البوابة موحّدة
  في `tests/browser/csp.spec.cjs` (99 اختبارًا، صفر انتهاكات، وتأكيد
  آلي بغياب `unsafe-inline` من `script-src`).
- **قفل دائم (هذا الـPR):** `scripts/check-site.py` يرفض الآن على مستوى
  المصدر أي سكربت تنفيذي مضمّن في صفحة تطبيق منشورة (الجذر + training + professional-exam)، وأي صفحة تطبيق بلا
  meta واحدة بالضبط، و`'unsafe-inline'`/`'unsafe-eval'` في `script-src`
  — فلا يمكن التراجع عن الموجة 3 دون كسر البوابة، حتى قبل تشغيل المتصفح. صفحات المحتوى المُولّدة عند البناء (`svt/` و`exercices/` و`resumes/` و`ressources/`) خارج النطاق حاليًا، وجردُها موثّق كموجة لاحقة على قوالب مولّدات `_tools`.
- ما زال مؤجلًا عمدًا: تضييق `wss:` العامة إلى نطاقات LiveKit الحقيقية
  (يتطلب جرد الإنتاج Q1–Q10)، وبترويسات HTTP حقيقية (GitHub Pages لا
  يرسلها؛ الـmeta + بوابات المتصفح هي الإنفاذ الحالي).
