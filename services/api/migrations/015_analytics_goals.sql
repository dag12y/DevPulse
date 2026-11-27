CREATE TABLE analytics_goals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES analytics_projects(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL CHECK (length(trim(name)) > 0),
    event_name VARCHAR(64) NOT NULL CHECK (event_name ~ '^[a-z][a-z0-9_]{0,63}$'),
    UNIQUE (project_id, event_name)
);
