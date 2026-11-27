CREATE TABLE analytics_funnels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES analytics_projects(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL CHECK (char_length(name) > 0),
    steps JSONB NOT NULL CHECK (
        jsonb_typeof(steps) = 'array'
        AND jsonb_array_length(steps) BETWEEN 2 AND 5
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX analytics_funnels_project_idx ON analytics_funnels (project_id, created_at, id);
