package analytics

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

// TrackingStatus exposes server receipt times and project state to the Install
// page. It omits visitor, event, and page details.
type TrackingStatus struct {
	HasPageViews      bool       `json:"has_page_views"`
	Enabled           bool       `json:"enabled"`
	LastPageViewAt    *time.Time `json:"last_page_view_at"`
	LastCustomEventAt *time.Time `json:"last_custom_event_at"`
}

func (repository *PostgresRepository) TrackingStatus(ctx context.Context, workspaceID, trackingID string) (TrackingStatus, error) {
	var status TrackingStatus
	err := repository.pool.QueryRow(ctx, `
		SELECT p.enabled,
			(SELECT pv.created_at
			 FROM analytics_page_views pv
			 WHERE pv.project_id = p.id AND NOT pv.is_bot
			 ORDER BY pv.created_at DESC LIMIT 1),
			(SELECT e.created_at
			 FROM analytics_events e
			 WHERE e.project_id = p.id AND NOT e.is_bot
			 ORDER BY e.created_at DESC LIMIT 1)
		FROM analytics_projects p
		WHERE p.tracking_id = $1 AND p.workspace_id = $2
	`, trackingID, workspaceID).Scan(&status.Enabled, &status.LastPageViewAt, &status.LastCustomEventAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return TrackingStatus{}, ErrUnknownProject
	}
	if err != nil {
		return TrackingStatus{}, fmt.Errorf("read project tracking status: %w", err)
	}
	status.HasPageViews = status.LastPageViewAt != nil
	return status, nil
}
