CREATE INDEX IF NOT EXISTS idx_analytics_page_views_project_received
    ON analytics_page_views (project_id, created_at DESC)
    WHERE NOT is_bot;
