SELECT 'sanguosha_accounts' AS name, count(*) AS rows, md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id)) AS digest FROM public.sanguosha_accounts t UNION ALL
SELECT 'sanguosha_emails' AS name, count(*) AS rows, md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id)) AS digest FROM public.sanguosha_emails t UNION ALL
SELECT 'knowledge_bases' AS name, count(*) AS rows, md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id)) AS digest FROM public.knowledge_bases t UNION ALL
SELECT 'knowledge_categories' AS name, count(*) AS rows, md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id)) AS digest FROM public.knowledge_categories t UNION ALL
SELECT 'knowledge_articles' AS name, count(*) AS rows, md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id)) AS digest FROM public.knowledge_articles t UNION ALL
SELECT 'faq_items' AS name, count(*) AS rows, md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id)) AS digest FROM public.faq_items t UNION ALL
SELECT 'knowledge_chunks' AS name, count(*) AS rows, md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id)) AS digest FROM public.knowledge_chunks t UNION ALL
SELECT 'rag_conversations' AS name, count(*) AS rows, md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id)) AS digest FROM public.rag_conversations t UNION ALL
SELECT 'rag_messages' AS name, count(*) AS rows, md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id)) AS digest FROM public.rag_messages t UNION ALL
SELECT 'game_attribute_definitions' AS name, count(*) AS rows, md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id)) AS digest FROM public.game_attribute_definitions t WHERE game_key = 'sanguosha' UNION ALL
SELECT 'sequence_counters' AS name, count(*) AS rows, md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id)) AS digest FROM public.sequence_counters t WHERE counter_name = 'SANGUOSHA_ACCOUNT';
