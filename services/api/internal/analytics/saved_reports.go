package analytics

import (
	"context"
	"errors"
	"net/url"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
)

var errSavedReportNotFound = errors.New("saved report not found")

type savedReportDefinition struct {
	Name string `json:"name"`
	Href string `json:"href"`
}

type savedReport struct {
	ID string `json:"id"`
	savedReportDefinition
}

// normalize validates the destination and attaches it to its owning project.
// Persist only parameters used by report pages.
func (definition *savedReportDefinition) normalize(trackingID string) error {
	definition.Name = strings.TrimSpace(definition.Name)
	if definition.Name == "" || utf8.RuneCountInString(definition.Name) > 100 ||
		strings.ContainsRune(definition.Name, 0) {
		return errors.New("report name must contain 1 to 100 characters")
	}

	raw := strings.TrimSpace(definition.Href)
	if len(raw) > 2048 || !strings.HasPrefix(raw, "/") || strings.HasPrefix(raw, "//") {
		return errors.New("report link must be an internal analytics report path")
	}
	destination, err := url.ParseRequestURI(raw)
	if err != nil || destination.Scheme != "" || destination.Host != "" ||
		destination.RawPath != "" || strings.ContainsAny(raw, "\\#") {
		return errors.New("report link must be an internal analytics report path")
	}
	switch destination.Path {
	case "/", "/traffic", "/pages", "/sources", "/countries", "/devices", "/goals", "/funnels", "/realtime":
	default:
		return errors.New("report link must be an internal analytics report path")
	}

	query, err := url.ParseQuery(destination.RawQuery)
	if err != nil {
		return errors.New("report link contains invalid query parameters")
	}
	if project := query.Get("project"); project != "" && project != trackingID {
		return errors.New("report link must belong to the selected project")
	}
	canonical := url.Values{"project": {trackingID}}
	for _, key := range []string{"days", "start", "end", "campaign", "country", "device", "funnel", "goal"} {
		if value := query.Get(key); value != "" {
			canonical.Set(key, value)
		}
	}
	destination.RawQuery = canonical.Encode()
	definition.Href = destination.String()
	if len(definition.Href) > 2048 {
		return errors.New("report link must be 2048 characters or fewer")
	}
	return nil
}

func (repository *PostgresRepository) listSavedReports(ctx context.Context, projectID string) ([]savedReport, error) {
	rows, err := repository.pool.Query(ctx, `
		SELECT id, name, href
		FROM analytics_saved_reports
		WHERE project_id = $1
		ORDER BY created_at, id
	`, projectID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	reports := make([]savedReport, 0)
	for rows.Next() {
		var report savedReport
		if err := rows.Scan(&report.ID, &report.Name, &report.Href); err != nil {
			return nil, err
		}
		reports = append(reports, report)
	}
	return reports, rows.Err()
}

func (repository *PostgresRepository) createSavedReport(ctx context.Context, projectID string, definition savedReportDefinition) (savedReport, error) {
	report := savedReport{savedReportDefinition: definition}
	err := repository.pool.QueryRow(ctx, `
		INSERT INTO analytics_saved_reports (project_id, name, href)
		VALUES ($1, $2, $3)
		RETURNING id
	`, projectID, definition.Name, definition.Href).Scan(&report.ID)
	return report, err
}

func (repository *PostgresRepository) updateSavedReport(ctx context.Context, projectID, reportID string, definition savedReportDefinition) (savedReport, error) {
	report := savedReport{ID: reportID, savedReportDefinition: definition}
	err := repository.pool.QueryRow(ctx, `
		UPDATE analytics_saved_reports
		SET name = $3, href = $4
		WHERE project_id = $1 AND id = $2
		RETURNING id
	`, projectID, reportID, definition.Name, definition.Href).Scan(&report.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		err = errSavedReportNotFound
	}
	return report, err
}

func (repository *PostgresRepository) deleteSavedReport(ctx context.Context, projectID, reportID string) error {
	result, err := repository.pool.Exec(ctx, `
		DELETE FROM analytics_saved_reports WHERE project_id = $1 AND id = $2
	`, projectID, reportID)
	if err == nil && result.RowsAffected() == 0 {
		return errSavedReportNotFound
	}
	return err
}
