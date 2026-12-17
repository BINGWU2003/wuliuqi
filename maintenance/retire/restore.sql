-- Run in one transaction. Conflicts must abort recovery.
ALTER TABLE retirement_backup_20261217.sanguosha_accounts SET SCHEMA public;
ALTER TABLE retirement_backup_20261217.sanguosha_emails SET SCHEMA public;
ALTER TABLE retirement_backup_20261217.knowledge_bases SET SCHEMA public;
ALTER TABLE retirement_backup_20261217.knowledge_categories SET SCHEMA public;
ALTER TABLE retirement_backup_20261217.knowledge_articles SET SCHEMA public;
ALTER TABLE retirement_backup_20261217.faq_items SET SCHEMA public;
ALTER TABLE retirement_backup_20261217.knowledge_chunks SET SCHEMA public;
ALTER TABLE retirement_backup_20261217.rag_conversations SET SCHEMA public;
ALTER TABLE retirement_backup_20261217.rag_messages SET SCHEMA public;
INSERT INTO public.game_attribute_definitions SELECT * FROM retirement_backup_20261217.game_attribute_definitions;
INSERT INTO public.sequence_counters SELECT * FROM retirement_backup_20261217.sequence_counters;
