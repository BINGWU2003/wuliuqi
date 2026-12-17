-- Historical migrations still create these empty tables on a fresh database.
-- Existing installations with business data require a separate archive first.
DO $$
BEGIN
  IF to_regclass('public.sanguosha_accounts') IS NOT NULL THEN
    LOCK TABLE public.sanguosha_accounts IN ACCESS EXCLUSIVE MODE;
    IF EXISTS (SELECT FROM public.sanguosha_accounts) THEN
      RAISE EXCEPTION 'Archive retired accounts before migrating';
    END IF;
  END IF;
  IF to_regclass('public.sanguosha_emails') IS NOT NULL THEN
    LOCK TABLE public.sanguosha_emails IN ACCESS EXCLUSIVE MODE;
    IF EXISTS (SELECT FROM public.sanguosha_emails) THEN
      RAISE EXCEPTION 'Archive retired emails before migrating';
    END IF;
  END IF;
  IF EXISTS (SELECT FROM public.game_attribute_definitions WHERE game_key = 'sanguosha')
     OR EXISTS (SELECT FROM public.sequence_counters WHERE counter_name = 'SANGUOSHA_ACCOUNT' AND current_value <> 0) THEN
    RAISE EXCEPTION 'Archive retired attributes and counters before migrating';
  END IF;
  DROP TABLE IF EXISTS public.sanguosha_accounts, public.sanguosha_emails;
  DELETE FROM public.sequence_counters WHERE counter_name = 'SANGUOSHA_ACCOUNT' AND current_value = 0;
END $$;
