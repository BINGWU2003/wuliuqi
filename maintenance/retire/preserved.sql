SELECT 'codm_accounts' AS name, count(*) AS rows, md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id)) AS digest FROM public.codm_accounts t UNION ALL
SELECT 'codm_emails' AS name, count(*) AS rows, md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id)) AS digest FROM public.codm_emails t UNION ALL
SELECT 'users' AS name, count(*) AS rows, md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id)) AS digest FROM public.users t UNION ALL
SELECT 'carousels' AS name, count(*) AS rows, md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id)) AS digest FROM public.carousels t UNION ALL
SELECT 'game_email_postfixes' AS name, count(*) AS rows, md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id)) AS digest FROM public.game_email_postfixes t UNION ALL
SELECT 'game_attribute_definitions' AS name, count(*) AS rows, md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id)) AS digest FROM public.game_attribute_definitions t WHERE NOT (game_key = 'sanguosha') UNION ALL
SELECT 'sequence_counters' AS name, count(*) AS rows, md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id)) AS digest FROM public.sequence_counters t WHERE NOT (counter_name = 'SANGUOSHA_ACCOUNT');
