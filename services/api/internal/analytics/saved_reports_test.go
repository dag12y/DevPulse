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
	"github.com/dag12y/devpulse/internal/workspaces"
)

func TestSavedReportLinkNormalization(t *testing.T) {
	tests := []struct {
		name string
		href string
		want string
	}{
		{name: "canonical", href: "/countries?days=7&country=ET&campaign=launch+week&unused=yes", want: "/countries?campaign=launch+week&country=ET&days=7&project=dp_current"},
		{name: "funnel selection", href: "/funnels?project=dp_current&funnel=id&start=2026-11-01&end=2026-11-27", want: "/funnels?end=2026-11-27&funnel=id&project=dp_current&start=2026-11-01"},
		{name: "goal selection", href: "/goals?goal=id", want: "/goals?goal=id&project=dp_current"},
		{name: "external", href: "https://example.com/countries"},
		{name: "protocol relative", href: "//example.com/countries"},
		{name: "backslash", href: "/\\example.com/countries"},
		{name: "encoded", href: "/%2fexample.com/countries"},
		{name: "non-report route", href: "/settings"},
		{name: "malformed query", href: "/countries?campaign=%x"},
		{name: "different project", href: "/countries?project=dp_other"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			definition := savedReportDefinition{Name: "  Weekly report  ", Href: tt.href}
			err := definition.normalize("dp_current")
			if tt.want == "" {
				if err == nil {
					t.Fatal("expected invalid link")
				}
				return
			}
			if err != nil || definition.Href != tt.want || definition.Name != "Weekly report" {
				t.Fatalf("normalized definition = %+v, error = %v, want href %q", definition, err, tt.want)
			}
		})
	}
}

func TestSavedReportsPersistWithProjectAndRoleIsolation(t *testing.T) {
	ctx := context.Background()
	pool := testDatabase(t)
	project := seedProjectWithTimezone(t, ctx, pool, "UTC")
	otherWorkspace := seedProjectWithTimezone(t, ctx, pool, "UTC")
	anotherTrackingID := "dp_test_" + randomHex(t, 4)
	if _, err := pool.Exec(ctx, `
		INSERT INTO analytics_projects (workspace_id, name, tracking_id)
		VALUES ($1, 'Another project', $2)
	`, project.workspaceID, anotherTrackingID); err != nil {
		t.Fatal(err)
	}

	keys := workspaces.NewRepository(pool)
	addKey := func(workspaceID, role string) string {
		t.Helper()
		key, err := auth.Generate()
		if err != nil {
			t.Fatal(err)
		}
		if _, err := keys.CreateKey(ctx, workspaceID, role, role, key); err != nil {
			t.Fatal(err)
		}
		return key.Raw
	}
	admin := addKey(project.workspaceID, auth.RoleAdmin)
	viewer := addKey(project.workspaceID, auth.RoleViewer)
	outsider := addKey(otherWorkspace.workspaceID, auth.RoleAdmin)

	handler := NewSavedReportHandler(pool)
	mux := http.NewServeMux()
	const base = "/v1/analytics/saved-reports"
	mux.Handle("GET "+base, auth.RequireAccess(keys, nil, nil, time.Now, false, http.HandlerFunc(handler.List)))
	mux.Handle("POST "+base, auth.RequireAccess(keys, nil, nil, time.Now, true, http.HandlerFunc(handler.Create)))
	mux.Handle("PUT "+base+"/{report_id}", auth.RequireAccess(keys, nil, nil, time.Now, true, http.HandlerFunc(handler.Update)))
	mux.Handle("DELETE "+base+"/{report_id}", auth.RequireAccess(keys, nil, nil, time.Now, true, http.HandlerFunc(handler.Delete)))

	run := func(method, key, projectID, reportID, body string, status int) *httptest.ResponseRecorder {
		t.Helper()
		path := base
		if reportID != "" {
			path += "/" + reportID
		}
		request := httptest.NewRequest(method, path+"?project_id="+projectID, strings.NewReader(body))
		if key != "" {
			request.Header.Set("Authorization", "Bearer "+key)
		}
		response := httptest.NewRecorder()
		mux.ServeHTTP(response, request)
		if response.Code != status {
			t.Fatalf("%s status = %d, want %d; body = %s", method, response.Code, status, response.Body)
		}
		return response
	}
	const draft = `{"name":"Weekly","href":"/traffic?days=7"}`
	const renamed = `{"name":"Team traffic","href":"/traffic?days=7"}`
	run(http.MethodGet, "", project.trackingID, "", "", http.StatusUnauthorized)
	run(http.MethodPost, viewer, project.trackingID, "", draft, http.StatusForbidden)
	run(http.MethodPost, admin, project.trackingID, "", `{"name":"External","href":"//example.com"}`, http.StatusBadRequest)
	response := run(http.MethodPost, admin, project.trackingID, "", draft, http.StatusCreated)
	var created savedReport
	if err := json.Unmarshal(response.Body.Bytes(), &created); err != nil || created.ID == "" || created.Href != "/traffic?days=7&project="+project.trackingID {
		t.Fatalf("unexpected saved report: %+v (%v)", created, err)
	}
	list := run(http.MethodGet, viewer, project.trackingID, "", "", http.StatusOK)
	if !strings.Contains(list.Body.String(), created.ID) || list.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("viewer list missing saved report or no-store: %s", list.Body)
	}
	isolated := run(http.MethodGet, admin, anotherTrackingID, "", "", http.StatusOK)
	if strings.TrimSpace(isolated.Body.String()) != "[]" {
		t.Fatalf("another project's list = %s, want []", isolated.Body)
	}
	run(http.MethodGet, outsider, project.trackingID, "", "", http.StatusNotFound)
	run(http.MethodPut, admin, anotherTrackingID, created.ID, renamed, http.StatusNotFound)
	run(http.MethodDelete, admin, anotherTrackingID, created.ID, "", http.StatusNotFound)
	run(http.MethodPut, viewer, project.trackingID, created.ID, renamed, http.StatusForbidden)
	run(http.MethodDelete, viewer, project.trackingID, created.ID, "", http.StatusForbidden)
	run(http.MethodPut, admin, project.trackingID, created.ID, renamed, http.StatusOK)
	list = run(http.MethodGet, viewer, project.trackingID, "", "", http.StatusOK)
	if !strings.Contains(list.Body.String(), "Team traffic") {
		t.Fatalf("viewer list missing renamed report: %s", list.Body)
	}
	run(http.MethodDelete, admin, project.trackingID, created.ID, "", http.StatusNoContent)
	list = run(http.MethodGet, viewer, project.trackingID, "", "", http.StatusOK)
	if strings.TrimSpace(list.Body.String()) != "[]" {
		t.Fatalf("list after deleting report = %s, want []", list.Body)
	}
}
