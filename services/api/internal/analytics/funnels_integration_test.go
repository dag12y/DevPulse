package analytics

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/dag12y/devpulse/internal/auth"
)

func TestFunnelReportCountsOnlyOrderedSessions(t *testing.T) {
	ctx := context.Background()
	pool := testDatabase(t)
	repo := NewRepository(pool)
	project := seedProjectWithTimezone(t, ctx, pool, "UTC")
	now := time.Now().UTC()
	at := ResolveWindow(now, "UTC", 7).Start.Add(time.Hour)

	page := func(visitor, path string, timestamp time.Time, bot bool) {
		t.Helper()
		event := seedEvent(t, project.trackingID, visitor, timestamp, path)
		event.Enrichment.IsBot = bot
		if err := repo.Ingest(ctx, event, "example.com"); err != nil {
			t.Fatal(err)
		}
	}
	signup := func(visitor string, timestamp time.Time, bot bool) {
		t.Helper()
		event := seedEvent(t, project.trackingID, visitor, timestamp, "/welcome")
		event.Type = "custom_event"
		event.Name = "signup_completed"
		event.Enrichment.IsBot = bot
		if err := repo.Ingest(ctx, event, "example.com"); err != nil {
			t.Fatal(err)
		}
	}

	// One completed session, with a duplicate eligible pricing visit.
	page("in-order", "/landing", at, false)
	page("in-order", "/pricing", at.Add(time.Minute), false)
	page("in-order", "/pricing", at.Add(time.Minute), false)
	signup("in-order", at.Add(2*time.Minute), false)

	// The event occurred before pricing, so it cannot complete this session.
	page("out-of-order", "/landing", at, false)
	signup("out-of-order", at.Add(time.Minute), false)
	page("out-of-order", "/pricing", at.Add(2*time.Minute), false)

	// Same visitor, different sessions, despite sharing the tracker key.
	page("separate", "/landing", at, false)
	page("separate", "/pricing", at.Add(40*time.Minute), false)
	signup("separate", at.Add(41*time.Minute), false)

	page("bot", "/landing", at, true)
	page("bot", "/pricing", at.Add(time.Minute), true)
	signup("bot", at.Add(2*time.Minute), true)

	definition := FunnelDefinition{
		Name: "Website signups",
		Steps: []FunnelStep{
			{Type: funnelPageView, Value: "/landing"},
			{Type: funnelPageView, Value: "/pricing"},
			{Type: funnelCustomEvent, Value: "signup_completed"},
		},
	}
	funnel, err := repo.createFunnel(ctx, project.projectID, definition)
	if err != nil {
		t.Fatal(err)
	}
	projectRef := projectRef{id: project.projectID, timezone: "UTC"}
	report, err := repo.funnelReport(ctx, projectRef, funnel.ID, ReportRange{Days: 7}, now)
	if err != nil {
		t.Fatal(err)
	}
	if report.StartedSessions != 3 || report.CompletedSessions != 1 || len(report.Steps) != 3 ||
		report.Steps[1].Sessions != 2 || report.Steps[1].Dropoff != 1 ||
		report.Steps[2].Dropoff != 1 || report.Steps[2].DropoffRate != 50 {
		t.Fatalf("unexpected funnel report: %+v", report)
	}

	repeated, err := repo.createFunnel(ctx, project.projectID, FunnelDefinition{
		Name:  "Repeat pricing",
		Steps: []FunnelStep{{Type: funnelPageView, Value: "/pricing"}, {Type: funnelPageView, Value: "/pricing"}},
	})
	if err != nil {
		t.Fatal(err)
	}
	report, err = repo.funnelReport(ctx, projectRef, repeated.ID, ReportRange{Days: 7}, now)
	if err != nil || report.StartedSessions != 3 || report.CompletedSessions != 1 {
		t.Fatalf("repeated steps must consume separate activities: %+v, error: %v", report, err)
	}
}

func TestFunnelHandlerScopesDefinitionsToWorkspaceAndProject(t *testing.T) {
	ctx := context.Background()
	pool := testDatabase(t)
	project := seedProjectWithTimezone(t, ctx, pool, "UTC")
	other := seedProjectWithTimezone(t, ctx, pool, "UTC")
	handler := NewFunnelHandler(pool)
	const definition = `{"name":"Signups","steps":[{"type":"page_view","value":"/landing"},{"type":"custom_event","value":"signup_completed"}]}`

	run := func(handle http.HandlerFunc, method, workspace, trackingID, funnelID, body string, want int) *httptest.ResponseRecorder {
		t.Helper()
		request := httptest.NewRequest(method, "/?project_id="+trackingID, strings.NewReader(body))
		request = request.WithContext(auth.WithAuth(request.Context(), workspace, auth.RoleOwner))
		request.SetPathValue("funnel_id", funnelID)
		recorder := httptest.NewRecorder()
		handle.ServeHTTP(recorder, request)
		if recorder.Code != want {
			t.Fatalf("%s status=%d body=%s, want %d", method, recorder.Code, recorder.Body, want)
		}
		return recorder
	}

	run(handler.List, http.MethodGet, project.workspaceID, "", "", "", http.StatusBadRequest)
	run(handler.Create, http.MethodPost, project.workspaceID, project.trackingID, "", `{"name":"Missing steps","steps":[]}`, http.StatusBadRequest)
	created := run(handler.Create, http.MethodPost, project.workspaceID, project.trackingID, "", definition, http.StatusCreated)
	var funnel Funnel
	if err := json.Unmarshal(created.Body.Bytes(), &funnel); err != nil || funnel.ID == "" {
		t.Fatalf("invalid saved funnel: %+v, error: %v", funnel, err)
	}

	run(handler.List, http.MethodGet, other.workspaceID, project.trackingID, "", "", http.StatusNotFound)
	run(handler.Report, http.MethodGet, other.workspaceID, other.trackingID, funnel.ID, "", http.StatusNotFound)
	run(handler.Update, http.MethodPut, other.workspaceID, other.trackingID, funnel.ID, definition, http.StatusNotFound)
	run(handler.Delete, http.MethodDelete, other.workspaceID, other.trackingID, funnel.ID, "", http.StatusNotFound)
	run(handler.Report, http.MethodGet, project.workspaceID, project.trackingID, funnel.ID, "", http.StatusOK)
	run(handler.Update, http.MethodPut, project.workspaceID, project.trackingID, funnel.ID, definition, http.StatusOK)
	run(handler.Delete, http.MethodDelete, project.workspaceID, project.trackingID, funnel.ID, "", http.StatusNoContent)
	run(handler.Report, http.MethodGet, project.workspaceID, project.trackingID, funnel.ID, "", http.StatusNotFound)
}
