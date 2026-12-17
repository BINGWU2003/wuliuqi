-- Run inside the transaction managed by run.mjs.
CREATE SCHEMA retirement_backup_20261217;
REVOKE ALL ON SCHEMA retirement_backup_20261217 FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public.sanguosha_accounts SET SCHEMA retirement_backup_20261217;
ALTER TABLE public.sanguosha_emails SET SCHEMA retirement_backup_20261217;
ALTER TABLE public.knowledge_bases SET SCHEMA retirement_backup_20261217;
ALTER TABLE public.knowledge_categories SET SCHEMA retirement_backup_20261217;
ALTER TABLE public.knowledge_articles SET SCHEMA retirement_backup_20261217;
ALTER TABLE public.faq_items SET SCHEMA retirement_backup_20261217;
ALTER TABLE public.knowledge_chunks SET SCHEMA retirement_backup_20261217;
ALTER TABLE public.rag_conversations SET SCHEMA retirement_backup_20261217;
ALTER TABLE public.rag_messages SET SCHEMA retirement_backup_20261217;
CREATE TABLE retirement_backup_20261217.game_attribute_definitions AS SELECT * FROM public.game_attribute_definitions WHERE game_key = 'sanguosha';
DELETE FROM public.game_attribute_definitions WHERE game_key = 'sanguosha';
CREATE TABLE retirement_backup_20261217.sequence_counters AS SELECT * FROM public.sequence_counters WHERE counter_name = 'SANGUOSHA_ACCOUNT';
DELETE FROM public.sequence_counters WHERE counter_name = 'SANGUOSHA_ACCOUNT';
