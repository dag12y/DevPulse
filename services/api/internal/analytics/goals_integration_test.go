package analytics

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/dag12y/devpulse/internal/auth"
)

func TestGoalReportScopesProjectsAndCountsConvertedSessionsOnce(t *testing.T) {
	ctx := context.Background()
	pool := testDatabase(t)
	repo := NewRepository(pool)
	first := seedProjectWithTimezone(t, ctx, pool, "UTC")
	other := seedProjectWithTimezone(t, ctx, pool, "UTC")
	now := time.Date(2026, 10, 2, 12, 0, 0, 0, time.UTC)
	handler := NewGoalHandler(repo)
	handler.now = func() time.Time { return now }
	mux := http.NewServeMux()
	mux.HandleFunc("GET /v1/analytics/goals", handler.List)
	mux.HandleFunc("POST /v1/analytics/goals", handler.Create)
	mux.HandleFunc("DELETE /v1/analytics/goals/{id}", handler.Delete)
	mux.HandleFunc("GET /v1/analytics/goals/{id}/report", handler.Report)
	call := func(method, path, body, workspace, trackingID string, want int) *httptest.ResponseRecorder {
		t.Helper()
		request := httptest.NewRequest(method, path+"?project_id="+trackingID+"&days=1", strings.NewReader(body))
		if workspace != "" {
			request = request.WithContext(auth.WithAuth(request.Context(), workspace, auth.RoleOwner))
		}
		response := httptest.NewRecorder()
		mux.ServeHTTP(response, request)
		if response.Code != want {
			t.Fatalf("%s %s: got %d, want %d: %s", method, path, response.Code, want, response.Body.String())
		}
		return response
	}
	const goalsPath = "/v1/analytics/goals"
	const body = `{"name":"Successful signup","event_name":"signup_completed"}`
	call(http.MethodGet, goalsPath, "", "", first.trackingID, http.StatusUnauthorized)
	call(http.MethodGet, goalsPath, "", other.workspaceID, first.trackingID, http.StatusNotFound)
	call(http.MethodPost, goalsPath, body, other.workspaceID, first.trackingID, http.StatusNotFound)
	response := call(http.MethodPost, goalsPath, body, first.workspaceID, first.trackingID, http.StatusCreated)
	var goal Goal
	if err := json.Unmarshal(response.Body.Bytes(), &goal); err != nil || goal.ID == "" {
		t.Fatalf("couldn’t read created goal: %v", err)
	}
	call(http.MethodPost, goalsPath, body, first.workspaceID, first.trackingID, http.StatusConflict)
	path := goalsPath + "/" + goal.ID
	call(http.MethodGet, path+"/report", "", other.workspaceID, other.trackingID, http.StatusNotFound)
	call(http.MethodDelete, path, "", other.workspaceID, other.trackingID, http.StatusNotFound)

	ingest := func(value Event) {
		t.Helper()
		if err := repo.Ingest(ctx, value, "example.com"); err != nil {
			t.Fatal(err)
		}
	}
	track := func(page Event, name string, occurredAt time.Time, bot bool) {
		t.Helper()
		ingest(Event{
			EventID: randomUUID(t), Type: "custom_event", Name: name,
			ProjectID: page.ProjectID, VisitorID: page.VisitorID, SessionID: page.SessionID,
			Timestamp: occurredAt, Page: Page{Path: "/signup"},
			Enrichment: Enrichment{IsBot: bot},
		})
	}
	page := seedEvent(t, first.trackingID, "signup-visitor", now.Add(-3*time.Minute), "/pricing")
	ingest(page)
	track(page, goal.EventName, now.Add(-2*time.Minute), false)
	track(page, goal.EventName, now.Add(-time.Minute), false)
	track(page, goal.EventName, now, true)
	track(page, "pricing_visited", now, false)

	direct := seedEvent(t, first.trackingID, "direct-visitor", now, "/home")
	direct.Page.Referrer = ""
	direct.Campaign = Campaign{}
	ingest(direct)

	bot := seedEvent(t, first.trackingID, "bot", now.Add(-time.Minute), "/pricing")
	bot.Enrichment.IsBot = true
	ingest(bot)
	track(bot, goal.EventName, now, false)

	previousDay := time.Date(2026, 10, 1, 23, 50, 0, 0, time.UTC)
	previousPage := seedEvent(t, first.trackingID, "started-yesterday", previousDay, "/pricing")
	ingest(previousPage)
	track(previousPage, goal.EventName, previousDay.Add(time.Minute), false)
	track(previousPage, goal.EventName, previousDay.Add(20*time.Minute), false)

	otherPage := seedEvent(t, other.trackingID, "other-visitor", now, "/pricing")
	ingest(otherPage)
	track(otherPage, goal.EventName, now, false)

	response = call(http.MethodGet, path+"/report", "", first.workspaceID, first.trackingID, http.StatusOK)
	var result GoalReport
	if err := json.Unmarshal(response.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	want := GoalMetrics{EventCount: 2, ConvertedSessions: 1, EligibleSessions: 2, ConversionRate: 50}
	if result.GoalMetrics != want {
		t.Fatalf("total = %+v, want %+v", result.GoalMetrics, want)
	}
	wantPrevious := GoalMetrics{EventCount: 1, ConvertedSessions: 1, EligibleSessions: 1, ConversionRate: 100}
	if result.Previous != wantPrevious {
		t.Fatalf("previous = %+v, want %+v", result.Previous, wantPrevious)
	}
	if len(result.LandingPages) != 2 || result.LandingPages[0].Label != "/pricing" || result.LandingPages[0].ConversionRate != 100 {
		t.Fatalf("unexpected landing pages: %+v", result.LandingPages)
	}
	if len(result.Sources) != 2 || result.Sources[0].ConvertedSessions != 1 || result.Sources[1].ConvertedSessions != 0 {
		t.Fatalf("unexpected sources: %+v", result.Sources)
	}
	call(http.MethodDelete, path, "", first.workspaceID, first.trackingID, http.StatusNoContent)
	call(http.MethodGet, path+"/report", "", first.workspaceID, first.trackingID, http.StatusNotFound)
	if err := repo.deleteGoal(ctx, first.workspaceID, first.trackingID, goal.ID); !errors.Is(err, errGoalNotFound) {
		t.Fatalf("delete missing goal error = %v", err)
	}
	var remaining int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM analytics_events WHERE project_id = $1`, first.projectID).Scan(&remaining); err != nil || remaining != 7 {
		t.Fatalf("deleting a goal affected events, remaining=%d err=%v", remaining, err)
	}
}
