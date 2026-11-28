CREATE TABLE analytics_saved_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES analytics_projects(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL CHECK (char_length(name) > 0),
    href VARCHAR(2048) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX analytics_saved_reports_project_idx
    ON analytics_saved_reports (project_id, created_at, id);
