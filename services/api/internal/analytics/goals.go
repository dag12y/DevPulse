package analytics

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"time"

	"github.com/jackc/pgx/v5"
)

var (
	errGoalNotFound  = errors.New("goal not found")
	errDuplicateGoal = errors.New("a goal already tracks this event")
)

type Goal struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	EventName string `json:"event_name"`
}

type GoalMetrics struct {
	EventCount        int64   `json:"event_count"`
	ConvertedSessions int64   `json:"converted_sessions"`
	EligibleSessions  int64   `json:"eligible_sessions"`
	ConversionRate    float64 `json:"conversion_rate"`
}

type GoalBreakdown struct {
	Label string `json:"label"`
	GoalMetrics
}

type GoalReport struct {
	GoalMetrics
	Previous     GoalMetrics     `json:"previous"`
	LandingPages []GoalBreakdown `json:"landing_pages"`
	Sources      []GoalBreakdown `json:"sources"`
}

func (repository *PostgresRepository) listGoals(ctx context.Context, workspaceID, trackingID string) ([]Goal, error) {
	project, err := repository.resolveProject(ctx, workspaceID, trackingID)
	if err != nil {
		return nil, err
	}
	rows, err := repository.pool.Query(ctx, `SELECT id, name, event_name FROM analytics_goals
		WHERE project_id = $1 ORDER BY lower(name), id`, project.id)
	if err != nil {
		return nil, fmt.Errorf("query goals: %w", err)
	}
	defer rows.Close()

	goals := []Goal{}
	for rows.Next() {
		var goal Goal
		if err := rows.Scan(&goal.ID, &goal.Name, &goal.EventName); err != nil {
			return nil, fmt.Errorf("scan goal: %w", err)
		}
		goals = append(goals, goal)
	}
	return goals, rows.Err()
}

func (repository *PostgresRepository) createGoal(ctx context.Context, workspaceID, trackingID, name, eventName string) (Goal, error) {
	project, err := repository.resolveProject(ctx, workspaceID, trackingID)
	if err != nil {
		return Goal{}, err
	}
	goal := Goal{Name: name, EventName: eventName}
	err = repository.pool.QueryRow(ctx, `INSERT INTO analytics_goals (project_id, name, event_name)
		VALUES ($1, $2, $3) ON CONFLICT (project_id, event_name) DO NOTHING RETURNING id`,
		project.id, name, eventName).Scan(&goal.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		return Goal{}, errDuplicateGoal
	}
	if err != nil {
		return Goal{}, fmt.Errorf("insert goal: %w", err)
	}
	return goal, nil
}

func (repository *PostgresRepository) deleteGoal(ctx context.Context, workspaceID, trackingID, goalID string) error {
	project, err := repository.resolveProject(ctx, workspaceID, trackingID)
	if err != nil {
		return err
	}
	tag, err := repository.pool.Exec(ctx, `DELETE FROM analytics_goals WHERE id = $1 AND project_id = $2`, goalID, project.id)
	if err != nil {
		return fmt.Errorf("delete goal: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return errGoalNotFound
	}
	return nil
}

func (repository *PostgresRepository) goalReport(ctx context.Context, workspaceID, trackingID, goalID string, rg ReportRange, now time.Time) (GoalReport, error) {
	project, err := repository.resolveProject(ctx, workspaceID, trackingID)
	if err != nil {
		return GoalReport{}, err
	}

	var eventName string
	err = repository.pool.QueryRow(ctx, `SELECT event_name FROM analytics_goals WHERE id = $1 AND project_id = $2`,
		goalID, project.id).Scan(&eventName)
	if errors.Is(err, pgx.ErrNoRows) {
		return GoalReport{}, errGoalNotFound
	}
	if err != nil {
		return GoalReport{}, fmt.Errorf("find goal: %w", err)
	}

	window := ResolveWindowRange(now, project.timezone, rg)
	rows, err := repository.pool.Query(ctx, `
		WITH matches AS (
			SELECT session_id, COUNT(*) AS events
			FROM analytics_events
			WHERE project_id = $1 AND name = $2 AND NOT is_bot
			  AND occurred_at >= $3 AND occurred_at < $4
			GROUP BY session_id
		)
		SELECT COALESCE(NULLIF(s.landing_page, ''), '(Unknown)'),
		       COALESCE(s.referrer, ''), COALESCE(first_view.utm_source, ''),
		       COALESCE(SUM(matches.events), 0)::bigint, COUNT(matches.session_id), COUNT(*)
		FROM analytics_sessions s
		LEFT JOIN matches ON matches.session_id = s.id
		LEFT JOIN LATERAL (
			SELECT pv.utm_source
			FROM analytics_page_views pv
			WHERE pv.session_id = s.id AND pv.project_id = $1 AND NOT pv.is_bot
			ORDER BY pv.occurred_at, pv.id LIMIT 1
		) first_view ON TRUE
		WHERE s.project_id = $1 AND NOT s.is_bot AND s.started_at >= $3 AND s.started_at < $4
		GROUP BY 1, 2, 3`, project.id, eventName, window.Start, window.End)
	if err != nil {
		return GoalReport{}, fmt.Errorf("query goal report: %w", err)
	}
	defer rows.Close()

	var result GoalReport
	landingPages := map[string]GoalMetrics{}
	sources := map[string]GoalMetrics{}
	for rows.Next() {
		var landingPage, referrer, utmSource string
		var counts GoalMetrics
		if err := rows.Scan(&landingPage, &referrer, &utmSource, &counts.EventCount, &counts.ConvertedSessions, &counts.EligibleSessions); err != nil {
			return GoalReport{}, fmt.Errorf("scan goal report: %w", err)
		}
		source, _ := ClassifySource(referrer, utmSource)
		result.GoalMetrics = result.GoalMetrics.add(counts)
		landingPages[landingPage] = landingPages[landingPage].add(counts)
		sources[source] = sources[source].add(counts)
	}
	if err := rows.Err(); err != nil {
		return GoalReport{}, fmt.Errorf("iterate goal report: %w", err)
	}

	// Count the prior period with the same half-open event and session bounds.
	err = repository.pool.QueryRow(ctx, `
		WITH matches AS (
			SELECT session_id, COUNT(*) AS events
			FROM analytics_events
			WHERE project_id = $1 AND name = $2 AND NOT is_bot
			  AND occurred_at >= $3 AND occurred_at < $4
			GROUP BY session_id
		)
		SELECT COALESCE(SUM(matches.events), 0)::bigint, COUNT(matches.session_id), COUNT(*)
		FROM analytics_sessions s
		LEFT JOIN matches ON matches.session_id = s.id
		WHERE s.project_id = $1 AND NOT s.is_bot AND s.started_at >= $3 AND s.started_at < $4
	`, project.id, eventName, window.PrevStart, window.PrevEnd).Scan(
		&result.Previous.EventCount, &result.Previous.ConvertedSessions, &result.Previous.EligibleSessions,
	)
	if err != nil {
		return GoalReport{}, fmt.Errorf("query previous goal period: %w", err)
	}
	result.Previous = result.Previous.withRate()
	result.GoalMetrics = result.GoalMetrics.withRate()
	result.LandingPages = summarizeGoalBreakdown(landingPages)
	result.Sources = summarizeGoalBreakdown(sources)
	return result, nil
}

func (metrics GoalMetrics) add(other GoalMetrics) GoalMetrics {
	return GoalMetrics{
		EventCount:        metrics.EventCount + other.EventCount,
		ConvertedSessions: metrics.ConvertedSessions + other.ConvertedSessions,
		EligibleSessions:  metrics.EligibleSessions + other.EligibleSessions,
	}
}

func (metrics GoalMetrics) withRate() GoalMetrics {
	if metrics.EligibleSessions > 0 {
		metrics.ConversionRate = 100 * float64(metrics.ConvertedSessions) / float64(metrics.EligibleSessions)
	}
	return metrics
}

func summarizeGoalBreakdown(groups map[string]GoalMetrics) []GoalBreakdown {
	rows := make([]GoalBreakdown, 0, len(groups))
	for label, metrics := range groups {
		rows = append(rows, GoalBreakdown{Label: label, GoalMetrics: metrics.withRate()})
	}
	sort.Slice(rows, func(i, j int) bool {
		if rows[i].ConvertedSessions != rows[j].ConvertedSessions {
			return rows[i].ConvertedSessions > rows[j].ConvertedSessions
		}
		if rows[i].EligibleSessions != rows[j].EligibleSessions {
			return rows[i].EligibleSessions > rows[j].EligibleSessions
		}
		return rows[i].Label < rows[j].Label
	})
	const breakdownLimit = 100
	if len(rows) > breakdownLimit {
		return rows[:breakdownLimit]
	}
	return rows
}
