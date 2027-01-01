CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('task','event','github')),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  target_url text,
  dedupe_key text NOT NULL,
  scheduled_for timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  UNIQUE(workspace_id,dedupe_key)
);
CREATE INDEX IF NOT EXISTS notifications_workspace_created_idx ON notifications(workspace_id,created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_workspace_unread_idx ON notifications(workspace_id,created_at DESC) WHERE read_at IS NULL;

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications FORCE ROW LEVEL SECURITY;
CREATE POLICY notifications_workspace_policy ON notifications
  USING (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid)
  WITH CHECK (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
GRANT SELECT,INSERT,UPDATE,DELETE ON notifications TO mindnest_app;
