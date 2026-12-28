-- Só no Supabase. O sistema entra com um usuário próprio, que lê e grava estas tabelas e nada mais.
-- A senha é definida à parte e não fica neste arquivo.
CREATE ROLE leadmap LOGIN NOINHERIT NOCREATEDB NOCREATEROLE CONNECTION LIMIT 30;
ALTER ROLE leadmap SET search_path = leadmap;
ALTER ROLE leadmap SET statement_timeout = '30s';
REVOKE ALL ON SCHEMA leadmap FROM PUBLIC;
GRANT USAGE ON SCHEMA leadmap TO leadmap;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA leadmap TO leadmap;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA leadmap TO leadmap;
-- Segunda tranca: mesmo que o esquema seja exposto por engano, só o usuário do sistema vê as linhas.
DO $$ DECLARE t text; BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'leadmap' LOOP
    EXECUTE format('ALTER TABLE leadmap.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY so_o_sistema ON leadmap.%I TO leadmap USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;
