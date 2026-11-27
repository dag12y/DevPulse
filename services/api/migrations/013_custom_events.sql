CREATE TABLE analytics_events (
    id BIGSERIAL PRIMARY KEY,
    event_id UUID NOT NULL,
    project_id UUID NOT NULL REFERENCES analytics_projects(id) ON DELETE CASCADE,
    visitor_id UUID NOT NULL REFERENCES analytics_visitors(id) ON DELETE CASCADE,
    session_id UUID NOT NULL REFERENCES analytics_sessions(id) ON DELETE CASCADE,
    name VARCHAR(64) NOT NULL CHECK (name ~ '^[a-z][a-z0-9_]{0,63}$'),
    path VARCHAR(1024) NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_bot BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (project_id, event_id)
);

CREATE INDEX analytics_events_project_occurred_idx ON analytics_events (project_id, occurred_at);
CREATE INDEX analytics_events_project_name_occurred_idx ON analytics_events (project_id, name, occurred_at) WHERE NOT is_bot;
CREATE INDEX analytics_events_project_received_idx ON analytics_events (project_id, created_at DESC) WHERE NOT is_bot;
CREATE INDEX analytics_events_session_idx ON analytics_events (session_id);
CREATE INDEX analytics_events_visitor_idx ON analytics_events (visitor_id);
