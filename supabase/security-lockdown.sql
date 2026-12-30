-- قفل حماية صفوف تطبيقات الكنائس الستة في جدول app_state (RLS)
-- ================================================================
-- نسخة واحدة حرفيًا في التطبيقات الستة:
--   «عند قدمي يسوع» مفردًا (هاتف/لابتوب)، «عند قدمي يسوع للكنائس»
--   (هاتف/لابتوب)، «أمانة السر للكنائس»، «أمين الصندوق للكنائس».
--
-- ترتيب النشر الإلزامي (لا تعكس الترتيب):
--   1) الوسيط أولًا: انشر الوسيط الموحّد مرة واحدة على مشروع
--      Supabase نفسه:
--        supabase functions deploy church-data-gateway
--      (ومعه وسائط الإشعارات إن لم تكن منشورة، فهي تعمل بمفتاح
--       service_role وتتجاوز RLS.) في هذه المرحلة النسخ القديمة
--      ما زالت تعمل كما هي.
--   2) ثم التطبيقات الستة المحدّثة التي تمر كل قراءتها وكتابتها
--      عبر الوسيط، وتجربتها فعليًا: دخول المؤسس، إنشاء كنيسة،
--      دخول صاحبها، مزامنة، إيقاف وتفعيل، ونسخة احتياطية مشفّرة
--      من كل تطبيق فيه نسخة احتياطية. إن ظهر عطل هنا أصلحه قبل
--      الخطوة التالية؛ لا رجوع صامت لمفتاح anon في النسخ الجديدة.
--   3) ثم SQL أخيرًا: خذ نسخة احتياطية مشفّرة واحفظ ملفها وكلمة
--      سرها منفصلين، ثم طبّق هذا الملف في محرر SQL بلوحة Supabase.
--      بعد تطبيقه تنكسر أي نسخة قديمة تقرأ app_state مباشرة بمفتاح
--      anon، فلا يُطبَّق قبل جاهزية الوسيط والتطبيقات المحدّثة.
--      تحقق بعده:
--        أ) بمفتاح anon من خارج اللوحة: قراءة/كتابة أي صف محمي
--           تعود فارغة أو تُرفض.
--        ب) دخول المؤسس وأصحاب الكنائس والمزامنة عبر الوسيط تعمل
--           كما هي (service_role يتجاوز RLS، فالوسيط لا يتأثر).
--        ج) بقية صفوف app_state لتطبيقات أخرى تعمل كما كانت تمامًا.
--
-- ما يفعله هذا الملف: تفعيل RLS على app_state وسياسة تقييدية
-- (RESTRICTIVE) واحدة تمنع anon وauthenticated عن الصفوف المحمية
-- حصرًا، وتُركَّب بـ AND فوق أي سياسات سماح موجودة دون حذفها أو
-- تعديلها، فلا تنكسر بقية صفوف app_state ولا تتسع صلاحياتها.
-- الصفوف المحمية حصرًا:
--   at-jesus-feet, ajf-church-%, at-jesus-feet-churches-registry,
--   amanat-church-%, amanat-churches-registry,
--   fund-church-%, fund-churches-registry
-- سياسة سماح للصفوف غير المحمية تُنشأ فقط إن كان RLS معطّلًا أصلًا
-- (فتفعيله بلا سماح يكسر بقية التطبيقات) أو إن وُجدت سياسة سماح
-- واسعة/سابقة من نسخ هذا القفل؛ إن كانت السياسات الحالية أضيق
-- عمدًا لا تُوسَّع. صلاحيات الجدول الأساسية (GRANT) لا تُمسّ هنا؛
-- راجعها قبل التشغيل إن كانت بقية التطبيقات تعتمد عليها كما هي.
-- ملاحظة صادقة: مالك مشروع Supabase يستطيع تقنيًا الوصول من لوحة
-- التحكم بمفاتيح المشروع؛ هذا القفل يمنع الوصول عبر التطبيقات
-- والمفاتيح العامة واعتماد المؤسس، لا مالك المشروع نفسه.
-- للتراجع الطارئ عن القفل وحده:
--   drop policy if exists app_state_church_rows_lockdown
--     on public.app_state;

begin;

-- حالة الجدول قبل أي تغيير، لتقرير هل يلزم سماح للصفوف غير المحمية.
do $$
declare
  rls_was_enabled boolean;
  needs_unprotected_allow boolean;
begin
  select relrowsecurity into rls_was_enabled
  from pg_class
  where oid = 'public.app_state'::regclass;

  select
    (not rls_was_enabled)
    or exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = 'app_state'
        and permissive = 'PERMISSIVE'
        and (
          policyname in (
            'app_state_allow_unprotected',
            'app_state_unprotected_rows_open',
            'app_state_non_church_rows_only',
            'app_state_anon_unprotected_rows',
            'app_state_unprotected_rows_allow'
          )
          or coalesce(qual, 'true') = 'true'
        )
    )
  into needs_unprotected_allow;

  -- إزالة سياسات نسخ القفل السابقة وحدها حتى لا تتكرر أو تتعارض؛
  -- سياسات بقية التطبيقات لا تُحذف ولا تُعدَّل.
  execute 'drop policy if exists app_state_lockdown_church_rows on public.app_state';
  execute 'drop policy if exists app_state_protected_rows_lockdown on public.app_state';
  execute 'drop policy if exists app_state_block_protected_rows on public.app_state';
  execute 'drop policy if exists app_state_church_rows_lockdown on public.app_state';
  execute 'drop policy if exists app_state_allow_unprotected on public.app_state';
  execute 'drop policy if exists app_state_unprotected_rows_open on public.app_state';
  execute 'drop policy if exists app_state_non_church_rows_only on public.app_state';
  execute 'drop policy if exists app_state_anon_unprotected_rows on public.app_state';
  execute 'drop policy if exists app_state_unprotected_rows_allow on public.app_state';

  -- دالة نسخة قفل سابقة إن بقيت بلا استعمال؛ إن اعتمدتها سياسة أخرى
  -- تبقى كما هي ولا ينكسر شيء.
  begin
    execute 'drop function if exists public.is_protected_app_state(text)';
  exception when dependent_objects_still_exist then
    null;
  end;

  alter table public.app_state enable row level security;

  if needs_unprotected_allow then
    execute $p$
      create policy app_state_unprotected_rows_allow
        on public.app_state
        as permissive
        for all
        to anon, authenticated
        using (
          id <> 'at-jesus-feet'
          and id not like 'ajf-church-%'
          and id <> 'at-jesus-feet-churches-registry'
          and id not like 'amanat-church-%'
          and id <> 'amanat-churches-registry'
          and id not like 'fund-church-%'
          and id <> 'fund-churches-registry'
        )
        with check (
          id <> 'at-jesus-feet'
          and id not like 'ajf-church-%'
          and id <> 'at-jesus-feet-churches-registry'
          and id not like 'amanat-church-%'
          and id <> 'amanat-churches-registry'
          and id not like 'fund-church-%'
          and id <> 'fund-churches-registry'
        )
    $p$;
  end if;

  -- المنع التقييدي للصفوف المحمية: يُفرض فوق أي سياسة سماح موجودة،
  -- فلا يقرأ anon/authenticated الصفوف المحمية ولا يكتبانها ولا
  -- يحذفانها مهما كانت السياسات الأخرى، ولا يتأثر غيرها.
  execute $p$
    create policy app_state_church_rows_lockdown
      on public.app_state
      as restrictive
      for all
      to anon, authenticated
      using (
        id <> 'at-jesus-feet'
        and id not like 'ajf-church-%'
        and id <> 'at-jesus-feet-churches-registry'
        and id not like 'amanat-church-%'
        and id <> 'amanat-churches-registry'
        and id not like 'fund-church-%'
        and id <> 'fund-churches-registry'
      )
      with check (
        id <> 'at-jesus-feet'
        and id not like 'ajf-church-%'
        and id <> 'at-jesus-feet-churches-registry'
        and id not like 'amanat-church-%'
        and id <> 'amanat-churches-registry'
        and id not like 'fund-church-%'
        and id <> 'fund-churches-registry'
      )
  $p$;
end $$;

commit;

-- تحقق اختياري بعد التطبيق (بمفتاح anon من خارج اللوحة، لا من محرر
-- SQL الذي يعمل بصلاحيات المالك فيرى كل شيء):
--   select id from public.app_state
--   where id = 'at-jesus-feet' or id like 'ajf-church-%'
--      or id like 'amanat-church-%' or id like 'fund-church-%';
-- يجب أن تعود فارغة بمفتاح anon، وأن تعمل قراءة صف غير محمي كما كانت.
-- وللاطلاع على السياسات:
--   select policyname, permissive, roles, cmd
--   from pg_policies where schemaname = 'public' and tablename = 'app_state';
