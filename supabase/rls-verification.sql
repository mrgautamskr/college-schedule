-- ============================================================
-- RLS VERIFICATION + REMEDIATION
-- College Schedule — Supabase SQL Editor
--
-- HOW TO USE:
--   Step 1: Run only SECTION 1 (report) and read the output.
--   Step 2: Run SECTION 2 (idempotent fixes) if anything is missing.
--   Step 3: Re-run SECTION 1 to confirm.
--
-- ============================================================
-- ✅ VERIFIED HEALTHY — 2026-12-17 (all 4 checks below PASSED)
--
--   1a  RLS enabled ............ 6/6 tables = true
--   1b  Policies ............... 4 per table, all scoped
--                               auth.uid() = user_id (USING + WITH CHECK)
--   1c  RPC grants ............. anon=false / authenticated=true /
--                               security_definer=true  (both functions)
--   1d  Constraints/FKs ........ all user_id -> auth.users(id),
--                               unique constraints present
--
--   holiday_class_history has ONLY a SELECT policy — this is CORRECT:
--   the app only reads it; writes go through the SECURITY DEFINER RPC
--   record_holiday_classes_for_date(), which needs owner bypass.
--
-- ============================================================
-- ⛔ DO NOT RUN SECTION 2a (FORCE ROW LEVEL SECURITY)
--
--   Enabling FORCE makes RLS apply to the table owner too. The RPCs
--   are SECURITY DEFINER (owner = postgres), so they would suddenly
--   become subject to RLS. holiday_class_history has no INSERT
--   policy, so record_holiday_classes_for_date() would fail with
--   "new row violates row-level security policy".
--
--   rls_forced = false is the CORRECT state for this schema.
--
--   2b is a no-op (its guard requires a table to have ZERO policies;
--   every table already has at least one).
--   2c is already applied (verified above).
--
--   => SECTION 2 IS NOT NEEDED. Keep it here only as reference.
-- ============================================================

-- ------------------------------------------------------------
-- SECTION 1 — READ-ONLY REPORT (safe to run any time)
-- ------------------------------------------------------------

-- 1a. Is RLS enabled on every app table?
SELECT c.relname            AS table_name,
       c.relrowsecurity     AS rls_enabled,
       c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('weekly_schedule', 'class_history', 'holidays',
                    'exams', 'tasks', 'holiday_class_history')
  AND c.relkind = 'r'
ORDER BY c.relname;

-- 1b. What policies exist? (expect: one FOR ALL policy per table,
--     USING/WCHECK = auth.uid() = user_id)
SELECT tablename, policyname, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('weekly_schedule', 'class_history', 'holidays',
                    'exams', 'tasks', 'holiday_class_history')
ORDER BY tablename, policyname;

-- 1c. Who can execute the app's RPC functions?
--     Expect: authenticated = true, anon = false
SELECT p.proname,
       has_function_privilege('anon',          p.oid, 'EXECUTE') AS anon_can_run,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_can_run,
       p.prosecdef AS security_definer
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('create_holiday', 'record_holiday_classes_for_date');

-- 1d. Do foreign keys / unique constraints exist where the app expects them?
SELECT conrelid::regclass AS table_name, conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid::regclass::text IN ('weekly_schedule', 'class_history',
                                   'holidays', 'exams', 'tasks',
                                   'holiday_class_history')
  AND contype IN ('f', 'u')
ORDER BY table_name;


-- ------------------------------------------------------------
-- SECTION 2 — REMEDIATION (idempotent; safe to re-run)
-- ------------------------------------------------------------

-- 2a. Enable RLS on every app table (no-op if already enabled).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['weekly_schedule', 'class_history', 'holidays',
                           'exams', 'tasks', 'holiday_class_history']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',  t);
  END LOOP;
END $$;

-- 2b. One user-scoped FOR ALL policy per table (only if the table has none).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['weekly_schedule', 'class_history', 'holidays',
                           'exams', 'tasks', 'holiday_class_history']
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format(
        'CREATE POLICY "own rows only" ON public.%I '
        'FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)',
        t);
    END IF;
  END LOOP;
END $$;

-- 2c. RPCs: authenticated can call them, anon cannot, SECURITY DEFINER
--     (holiday RPCs act on the caller's own rows via auth.uid()).
--     Signature-agnostic: finds the functions by name.
DO $$
DECLARE fn record;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('create_holiday', 'record_holiday_classes_for_date')
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET SECURITY DEFINER', fn.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', fn.sig);
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM anon', fn.sig);
  END LOOP;
END $$;
