# توثيق ترحيل فصل جمهور المحتوى والتخزين الخاص

- **معرّف Supabase المسجّل:** `20261228200749`
- **اسم الترحيل المسجّل:** `separate_teacher_content_audience_and_storage_access`
- **المشروع:** `faztvkeyrxvmjzzfuyiu`
- **تاريخ التسجيل في سجل الإنتاج:** 2026-12-28
- **الحالة:** نُفّذ على الإنتاج؛ هذا الملف توثيق تاريخي ولا يُعد ترحيلاً قابلاً للتطبيق.

## تنبيه إلزامي

لم يُعثر على ملف SQL الأصلي المطابق لهذا الإصدار ضمن `supabase/migrations` في فرع المراجعة. لذلك فالمحتوى أدناه **إعادة بناء توثيقية مكافئة للحالة التي قُرئت من كتالوج قاعدة الإنتاج**، وليس ادعاءً باستعادة البايتات الأصلية للترحيل. لا تنفّذ هذه الأوامر على الإنتاج ولا تنسخها إلى مجلد `supabase/migrations`؛ فذلك قد يعيد إنشاء قيود وسياسات موجودة أو يكرر آثار الترحيل. الغرض هو حفظ وصف قابل للمراجعة وإعادة البناء، مع إبقاء سجل Supabase الإنتاجي مرجع التنفيذ.

قبل أي إعادة بناء مستقبلية في بيئة جديدة، يجب مقارنة هذا التوثيق بمخطط القاعدة والسياسات الفعلية ومراجعة كل اختلاف.

## التغييرات المثبتة في كتالوج الإنتاج

### 1. تصنيف الجمهور في `public.site_content_items`

- إضافة `audience text NOT NULL DEFAULT 'teacher'`.
- تصنيف السجلات القديمة ذات القيمة الفارغة في الفئات `documents`, `fiches`, `resumes`, `ressources` إلى `teacher`.
- قيد القيم: `student`, `teacher`, `shared`.
- سياسات القراءة النهائية:
  - `anon`: السجلات المنشورة وغير المحذوفة ذات الجمهور `student/shared` فقط.
  - `authenticated`: المدير يرى جميع السجلات؛ بقية المستخدمين يرون السجلات المنشورة `student/shared`؛ الأستاذ والمدير يستطيعان رؤية `teacher` وفق `gosvt_is_teacher_or_admin()`.
- سياسات الإدارة السابقة `site_content_admin_insert/update/delete` بقيت موجودة، ولم تُستبدل ضمن هذا التوثيق.

### 2. الحاوية الخاصة `teacher-content-private`

- `public = false`.
- الحد الأقصى للحجم: 52,428,800 بايت (50 MiB).
- أنواع MIME المسموح بها:
  `text/html`, `text/css`, `text/javascript`, `application/javascript`, `application/json`, `text/plain`, `image/png`, `image/jpeg`, `image/webp`, `image/svg+xml`, `application/pdf`, `application/zip`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `application/vnd.ms-powerpoint`, `application/vnd.openxmlformats-officedocument.presentationml.presentation`, `application/vnd.ms-excel`, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.
- سياسات `storage.objects`:
  - `teacher_content_private_teacher_admin_read`: SELECT للمستخدم المصادق عليه عندما `bucket_id='teacher-content-private'` و`gosvt_is_teacher_or_admin()`.
  - `teacher_content_private_admin_insert`: INSERT للمدير فقط.
  - `teacher_content_private_admin_update`: UPDATE للمدير فقط.
  - `teacher_content_private_admin_delete`: DELETE للمدير فقط.

### 3. حاوية التدريب المهني

السياسة النهائية المرصودة:
- `professional_training_teacher_admin_read`: SELECT للمستخدم المصادق عليه عندما `bucket_id='professional-training'` و`gosvt_is_teacher_or_admin()`.
- لم تُنقل ملفات هذه الحاوية ولم تُغيّر مساراتها ضمن هذا العمل.

## SQL مرجعي مُعاد بناؤه من حالة الإنتاج

> الأوامر التالية مرجع توثيقي فقط. لا تُشغّلها على قاعدة الإنتاج الحالية. قد تحتاج بيئة جديدة إلى ترتيب أو مواءمة حسب المخطط السابق ووجود القيود والسياسات.

```sql
-- 1) Audience column and legacy classification
ALTER TABLE public.site_content_items
  ADD COLUMN audience text DEFAULT 'teacher';

UPDATE public.site_content_items
SET audience = 'teacher'
WHERE audience IS NULL
  AND category IN ('documents', 'fiches', 'resumes', 'ressources');

ALTER TABLE public.site_content_items
  ALTER COLUMN audience SET DEFAULT 'teacher';

ALTER TABLE public.site_content_items
  ADD CONSTRAINT site_content_items_audience_check
  CHECK (audience IN ('student', 'teacher', 'shared'));

ALTER TABLE public.site_content_items
  ALTER COLUMN audience SET NOT NULL;

-- 2) Public and authenticated metadata visibility
CREATE POLICY site_content_audience_public_read
ON public.site_content_items
FOR SELECT TO anon
USING (
  is_deleted = false
  AND audience IN ('student', 'shared')
);

CREATE POLICY site_content_audience_authenticated_read
ON public.site_content_items
FOR SELECT TO authenticated
USING (
  gosvt_is_site_admin()
  OR (
    is_deleted = false
    AND (
      audience IN ('student', 'shared')
      OR (audience = 'teacher' AND gosvt_is_teacher_or_admin())
    )
  )
);

-- 3) Private teacher bucket definition
INSERT INTO storage.buckets
  (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'teacher-content-private',
  'teacher-content-private',
  false,
  52428800,
  ARRAY[
    'text/html', 'text/css', 'text/javascript', 'application/javascript',
    'application/json', 'text/plain', 'image/png', 'image/jpeg', 'image/webp',
    'image/svg+xml', 'application/pdf', 'application/zip', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
);

-- 4) Private teacher bucket object policies
CREATE POLICY teacher_content_private_teacher_admin_read
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'teacher-content-private'
  AND gosvt_is_teacher_or_admin()
);

CREATE POLICY teacher_content_private_admin_insert
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'teacher-content-private'
  AND gosvt_is_site_admin()
);

CREATE POLICY teacher_content_private_admin_update
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'teacher-content-private'
  AND gosvt_is_site_admin()
)
WITH CHECK (
  bucket_id = 'teacher-content-private'
  AND gosvt_is_site_admin()
);

CREATE POLICY teacher_content_private_admin_delete
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'teacher-content-private'
  AND gosvt_is_site_admin()
);

-- 5) Professional training read policy (final observed definition)
CREATE POLICY professional_training_teacher_admin_read
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'professional-training'
  AND gosvt_is_teacher_or_admin()
);
```

## الاعتماديات والحدود

- تعتمد السياسات على الدالتين الموجودتين مسبقاً `public.gosvt_is_site_admin()` و`public.gosvt_is_teacher_or_admin()`. لم يُعَد تعريفهما هنا.
- تعريف `gosvt_is_teacher_or_admin()` المرصود يستخدم `SECURITY DEFINER` و`SET search_path TO 'public'` ويتحقق من `profiles.role IN ('teacher','admin')` للمستخدم الحالي.
- الحاوية `site-content` ما زالت عامة. إضافة الحاوية الخاصة لا تُغلق الروابط العامة القديمة ولا تنقل أي ملف تلقائياً.
- لم تُحذف أي نسخة أصلية ولم تُنقل ملفات `site-content` ضمن هذا الترحيل.
- لا يُعد هذا التوثيق دليلاً على أن الملفات الستة الثابتة نُقلت؛ أداة الاستيراد تحتاج إلى تشغيل إداري واختبار عملي منفصل.

## تحقق لاحق

بعد إضافة هذا التوثيق إلى المستودع، يجب أن يبقى سجل الترحيل الإنتاجي كما هو. لا تستخدم `apply_migration` لهذا الإصدار. تحقق فقط من تطابق أعمدة الجدول والقيود والسياسات والحاويات في بيئة الاختبار أو الإنتاج عبر استعلامات قراءة.
