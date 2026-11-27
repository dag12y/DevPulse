package analytics

import (
	"fmt"
	"net/http"
	"regexp"
	"strings"
	"unicode/utf8"
)

type ReportFilters struct {
	Campaign string
	Country  string
	Device   string
}

var countryCodePattern = regexp.MustCompile(`^[A-Z]{2}$`)

func filteredReportRange(w http.ResponseWriter, r *http.Request) (ReportRange, bool) {
	rg, ok := reportRange(w, r)
	if !ok {
		return rg, false
	}

	query := r.URL.Query()
	filters := ReportFilters{
		Campaign: strings.TrimSpace(query.Get("campaign")),
		Country:  strings.ToUpper(strings.TrimSpace(query.Get("country"))),
		Device:   query.Get("device"),
	}
	if !utf8.ValidString(filters.Campaign) || utf8.RuneCountInString(filters.Campaign) > 256 || strings.ContainsRune(filters.Campaign, 0) {
		writeError(w, http.StatusBadRequest, "campaign must be valid UTF-8 with at most 256 characters and no NUL bytes")
		return rg, false
	}
	if filters.Country != "" && !countryCodePattern.MatchString(filters.Country) {
		writeError(w, http.StatusBadRequest, "country must be a two-letter country code")
		return rg, false
	}
	switch filters.Device {
	case "", "desktop", "tablet", "mobile", "unknown":
	default:
		writeError(w, http.StatusBadRequest, "device must be desktop, tablet, mobile, or unknown")
		return rg, false
	}
	if filters != (ReportFilters{}) && strings.TrimSpace(query.Get("project_id")) == "" {
		writeError(w, http.StatusBadRequest, "project_id is required when applying report filters")
		return rg, false
	}
	rg.Filters = filters
	return rg, true
}

// apply filters geography and device on the measured row. Campaign is the
// UTM campaign on the earliest non-bot page view of that row's session.
func (filters ReportFilters) apply(query string, args []any, table, sessionColumn string) (string, []any) {
	if filters.Country != "" {
		args = append(args, filters.Country)
		query += fmt.Sprintf(" AND %s.country = $%d", table, len(args))
	}
	if filters.Device != "" {
		args = append(args, filters.Device)
		query += fmt.Sprintf(" AND COALESCE(NULLIF(%s.device_type, ''), 'unknown') = $%d", table, len(args))
	}
	if filters.Campaign != "" {
		args = append(args, filters.Campaign)
		query += fmt.Sprintf(` AND (SELECT entry.utm_campaign FROM analytics_page_views entry
			WHERE entry.session_id = %s.%s AND NOT entry.is_bot
			ORDER BY entry.occurred_at, entry.id LIMIT 1) = $%d`, table, sessionColumn, len(args))
	}
	return query, args
}
