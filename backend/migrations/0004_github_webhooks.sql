CREATE TABLE IF NOT EXISTS github_webhook_deliveries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  integration_id uuid NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
  delivery_id uuid NOT NULL,
  event_name text NOT NULL,
  action_name text,
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (integration_id, delivery_id)
);
CREATE INDEX IF NOT EXISTS github_webhook_workspace_received_idx ON github_webhook_deliveries(workspace_id, received_at DESC);
ALTER TABLE github_webhook_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE github_webhook_deliveries FORCE ROW LEVEL SECURITY;
CREATE POLICY github_webhook_workspace_policy ON github_webhook_deliveries
  USING (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid)
  WITH CHECK (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
GRANT SELECT,INSERT,UPDATE,DELETE ON github_webhook_deliveries TO mindnest_app;
GRANT USAGE,SELECT ON SEQUENCE github_webhook_deliveries_id_seq TO mindnest_app;
