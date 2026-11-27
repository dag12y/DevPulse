package analytics

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
)

const (
	funnelPageView    = "page_view"
	funnelCustomEvent = "custom_event"
)

var errFunnelNotFound = errors.New("funnel not found")

type FunnelStep struct {
	Type  string `json:"type"`
	Value string `json:"value"`
}

type FunnelDefinition struct {
	Name  string       `json:"name"`
	Steps []FunnelStep `json:"steps"`
}

type Funnel struct {
	ID string `json:"id"`
	FunnelDefinition
}

type FunnelStepResult struct {
	FunnelStep
	Sessions         int64   `json:"sessions"`
	PercentOfStarted float64 `json:"percent_of_started"`
	Dropoff          int64   `json:"dropoff"`
	DropoffRate      float64 `json:"dropoff_rate"`
}

type FunnelReport struct {
	Funnel            Funnel             `json:"funnel"`
	StartedSessions   int64              `json:"started_sessions"`
	CompletedSessions int64              `json:"completed_sessions"`
	ConversionRate    float64            `json:"conversion_rate"`
	Steps             []FunnelStepResult `json:"steps"`
}

func (definition *FunnelDefinition) validate() error {
	definition.Name = strings.TrimSpace(definition.Name)
	if definition.Name == "" || utf8.RuneCountInString(definition.Name) > 100 || strings.ContainsRune(definition.Name, 0) {
		return errors.New("funnel name must contain between 1 and 100 characters")
	}
	if len(definition.Steps) < 2 || len(definition.Steps) > 5 {
		return errors.New("a funnel requires 2 to 5 steps")
	}
	for i, step := range definition.Steps {
		switch step.Type {
		case funnelPageView:
			parsed, err := url.ParseRequestURI(step.Value)
			if err != nil || !strings.HasPrefix(step.Value, "/") || strings.HasPrefix(step.Value, "//") ||
				strings.ContainsAny(step.Value, "?#\x00") || parsed.IsAbs() || utf8.RuneCountInString(step.Value) > 1024 {
				return fmt.Errorf("step %d requires an exact path, without a hostname, query, or fragment", i+1)
			}
		case funnelCustomEvent:
			if !ValidEventName(step.Value) {
				return fmt.Errorf("step %d requires a valid custom event name", i+1)
			}
		default:
			return fmt.Errorf("step %d must be a page view or a custom event", i+1)
		}
	}
	return nil
}

func (repository *PostgresRepository) listFunnels(ctx context.Context, projectID string) ([]Funnel, error) {
	rows, err := repository.pool.Query(ctx, `SELECT id::text, name, steps FROM analytics_funnels
		WHERE project_id = $1 ORDER BY created_at, id`, projectID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	funnels := make([]Funnel, 0)
	for rows.Next() {
		funnel, err := scanFunnel(rows)
		if err != nil {
			return nil, err
		}
		funnels = append(funnels, funnel)
	}
	return funnels, rows.Err()
}

func (repository *PostgresRepository) createFunnel(ctx context.Context, projectID string, definition FunnelDefinition) (Funnel, error) {
	return scanFunnel(repository.pool.QueryRow(ctx, `
		INSERT INTO analytics_funnels (project_id, name, steps)
		VALUES ($1, $2, $3)
		RETURNING id::text, name, steps`, projectID, definition.Name, definition.Steps))
}

func (repository *PostgresRepository) updateFunnel(ctx context.Context, projectID, funnelID string, definition FunnelDefinition) (Funnel, error) {
	return scanFunnel(repository.pool.QueryRow(ctx, `
		UPDATE analytics_funnels SET name = $3, steps = $4
		WHERE project_id = $1 AND id = $2
		RETURNING id::text, name, steps`, projectID, funnelID, definition.Name, definition.Steps))
}

func (repository *PostgresRepository) deleteFunnel(ctx context.Context, projectID, funnelID string) error {
	result, err := repository.pool.Exec(ctx, `
		DELETE FROM analytics_funnels WHERE project_id = $1 AND id = $2`, projectID, funnelID)
	if err == nil && result.RowsAffected() == 0 {
		return errFunnelNotFound
	}
	return err
}

func scanFunnel(row pgx.Row) (Funnel, error) {
	var funnel Funnel
	err := row.Scan(&funnel.ID, &funnel.Name, &funnel.Steps)
	if errors.Is(err, pgx.ErrNoRows) {
		err = errFunnelNotFound
	}
	return funnel, err
}

func (repository *PostgresRepository) funnelReport(ctx context.Context, project projectRef, funnelID string, rg ReportRange, now time.Time) (FunnelReport, error) {
	funnel, err := scanFunnel(repository.pool.QueryRow(ctx, `
		SELECT id::text, name, steps FROM analytics_funnels WHERE project_id = $1 AND id = $2`, project.id, funnelID))
	if err != nil {
		return FunnelReport{}, err
	}

	stepTypes := make([]string, len(funnel.Steps))
	stepValues := make([]string, len(funnel.Steps))
	for i, step := range funnel.Steps {
		stepTypes[i], stepValues[i] = step.Type, step.Value
	}
	window := ResolveWindowRange(now, project.timezone, rg)
	rows, err := repository.pool.Query(ctx, funnelCountsSQL, project.id, window.Start, window.End, stepTypes, stepValues)
	if err != nil {
		return FunnelReport{}, err
	}
	defer rows.Close()

	report := FunnelReport{Funnel: funnel, Steps: make([]FunnelStepResult, len(funnel.Steps))}
	for i, step := range funnel.Steps {
		report.Steps[i].FunnelStep = step
	}
	for rows.Next() {
		var position int
		var count int64
		if err := rows.Scan(&position, &count); err != nil {
			return FunnelReport{}, err
		}
		report.Steps[position-1].Sessions = count
	}
	if err := rows.Err(); err != nil {
		return FunnelReport{}, err
	}

	report.StartedSessions = report.Steps[0].Sessions
	report.CompletedSessions = report.Steps[len(report.Steps)-1].Sessions
	report.ConversionRate = funnelPercent(report.CompletedSessions, report.StartedSessions)
	for i := range report.Steps {
		step := &report.Steps[i]
		step.PercentOfStarted = funnelPercent(step.Sessions, report.StartedSessions)
		if i > 0 {
			previous := report.Steps[i-1].Sessions
			step.Dropoff = previous - step.Sessions
			step.DropoffRate = funnelPercent(step.Dropoff, previous)
		}
	}
	return report, nil
}

func funnelPercent(count, total int64) float64 {
	if total == 0 {
		return 0
	}
	return 100 * float64(count) / float64(total)
}

// Choosing the earliest eligible activity at every position gives each
// session the longest possible prefix. Activity identities break timestamp
// ties and prevent one activity from matching two consecutive steps.
const funnelCountsSQL = `
WITH RECURSIVE steps AS (
	SELECT kind, value, position
	FROM unnest($4::text[], $5::text[]) WITH ORDINALITY AS step(kind, value, position)
),
first_candidates AS (
	SELECT pv.session_id, pv.occurred_at, pv.created_at, 0 AS kind_order, pv.id
	FROM analytics_page_views pv JOIN steps
		ON steps.position = 1 AND steps.kind = 'page_view' AND steps.value = pv.path
	WHERE pv.project_id = $1 AND NOT pv.is_bot AND pv.occurred_at >= $2 AND pv.occurred_at < $3
	UNION ALL
	SELECT event.session_id, event.occurred_at, event.created_at, 1, event.id
	FROM analytics_events event JOIN steps
		ON steps.position = 1 AND steps.kind = 'custom_event' AND steps.value = event.name
	WHERE event.project_id = $1 AND NOT event.is_bot AND event.occurred_at >= $2 AND event.occurred_at < $3
),
first_match AS (
	SELECT DISTINCT ON (candidate.session_id) candidate.*
	FROM first_candidates candidate
	JOIN analytics_sessions session ON session.id = candidate.session_id AND session.project_id = $1 AND NOT session.is_bot
	ORDER BY candidate.session_id, candidate.occurred_at, candidate.created_at, candidate.kind_order, candidate.id
),
matched (session_id, occurred_at, created_at, kind_order, id, position) AS (
	SELECT first_match.*, 1::bigint FROM first_match
	UNION ALL
	SELECT prior.session_id, next.occurred_at, next.created_at, next.kind_order, next.id, step.position
	FROM matched prior JOIN steps step ON step.position = prior.position + 1
	CROSS JOIN LATERAL (
		SELECT candidate.* FROM (
			SELECT pv.occurred_at, pv.created_at, 0 AS kind_order, pv.id
			FROM analytics_page_views pv
			WHERE step.kind = 'page_view' AND pv.session_id = prior.session_id
				AND pv.project_id = $1 AND NOT pv.is_bot AND pv.path = step.value
				AND pv.occurred_at >= prior.occurred_at AND pv.occurred_at < $3
			UNION ALL
			SELECT event.occurred_at, event.created_at, 1, event.id
			FROM analytics_events event
			WHERE step.kind = 'custom_event' AND event.session_id = prior.session_id
				AND event.project_id = $1 AND NOT event.is_bot AND event.name = step.value
				AND event.occurred_at >= prior.occurred_at AND event.occurred_at < $3
		) candidate
		WHERE (candidate.occurred_at, candidate.created_at, candidate.kind_order, candidate.id)
			> (prior.occurred_at, prior.created_at, prior.kind_order, prior.id)
		ORDER BY candidate.occurred_at, candidate.created_at, candidate.kind_order, candidate.id
		LIMIT 1
	) next
)
SELECT position, COUNT(*) FROM matched GROUP BY position ORDER BY position
`
