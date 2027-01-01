# مصفوفة التحقق في بيئة اختبار (Staging/Test فقط)
قاعدة صارمة: حسابات اختبار وكائنات اصطناعية صغيرة فقط، على مشروع اختبار فارغ بتطبيق هجرات المستودع. أبدًا على الإنتاج ببيانات حقيقية.

الحسابات: anon | studentA/studentB | teacherOwner/teacherUnrelated | suspendedTeacher | communityPending/Approved/Suspended | siteAdmin

| # | الحالة | المتوقَّع تحت سياسات المستودع/الموثقة | مصدر الإثبات |
|---|---|---|---|
| 1 | teacherUnrelated يقرأ teacher-content-private | ALLOW حاليًا (S-02)؛ DENY بعد مقترح 5.1 | LIVE-DOC 2026-12-28 |
| 2 | suspendedTeacher يقرأ teacher-content-private/professional-training | ALLOW حاليًا (S-07) | تعريف الـ helper |
| 3 | student آخر يقرأ إثبات دفع غيره | DENY (0 صفوف) | tests/database.test.cjs |
| 4 | غير مسجّل يقرأ مورد kurs منشورًا | DENY؛ المسجّل النشط ALLOW | tests/database.test.cjs |
| 5 | غير عضو يقرأ مرفق مجموعة chat | DENY (0 صفوف) | tests/class-group-chat-migration.test.cjs:103-126 |
| 6 | تزوير مسار groups أو غير-UUID أو متداخل | INSERT مرفوض RLS | نفس الاختبار |
| 7 | عميل مباشر يقرأ teacher-public-library | DENY؛ عبر الدالة public-url فقط | غياب سياسات + الدالة |
| 8 | أي عميل على live-session-recordings | DENY متوقَّع؛ أي ALLOW = انحراف فوري | لا دليل مستودع |
| 9 | anon يجلب كائن teacher من site-content | ALLOW حاليًا (S-01)؛ بعد الفصل يجب DENY/404 | public=true |
| 10 | كتابات professional-training عبر API | UNKNOWN - سجّل من Q2 أولًا | لا دليل |
| 11 | عضو مجتمع suspended يرفع/يحدّث teacher-community | DENY؛ حذف ملفه ALLOW عمدًا | 20261117/23 |
| 12 | student يحدّث profiles.role=admin | DENY بمشغّل منع تغيير الدور (تحقق Q5) | موثق 2026-11-17 |

سجل التنفيذ: لكل حالة اكتب الحساب الاختباري، العملية، النتيجة الفعلية، والحكم. لا ترفع بيانات حقيقية ولا روابط موقعة حقيقية.
