package analytics

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestCustomEventIngestMatchesActiveSessionAndDeduplicates(t *testing.T) {
	ctx := context.Background()
	pool := testDatabase(t)
	repo := NewRepository(pool)
	project := seedProjectWithTimezone(t, ctx, pool, "UTC")
	other := seedProjectWithTimezone(t, ctx, pool, "UTC")
	now := time.Now().UTC()
	page := seedEvent(t, project.trackingID, "visitor", now.Add(-time.Minute), "/landing")
	event := Event{
		EventID: randomUUID(t), Type: "custom_event", Name: "signup_completed",
		ProjectID: project.trackingID, VisitorID: page.VisitorID, SessionID: page.SessionID,
		Timestamp: now, Page: Page{Path: "/signup"},
	}

	handler := NewHandler(NewService(repo))
	post := func(value Event, want int) {
		t.Helper()
		payload, err := json.Marshal(value)
		if err != nil {
			t.Fatal(err)
		}
		recorder := httptest.NewRecorder()
		handler.Ingest(recorder, request(string(payload)))
		if recorder.Code != want {
			t.Fatalf("ingest status=%d body=%s, want %d", recorder.Code, recorder.Body.String(), want)
		}
	}

	post(event, http.StatusConflict)
	if err := repo.Ingest(ctx, page, "example.com"); err != nil {
		t.Fatal(err)
	}
	// Also exercise out-of-order arrival: the session may already have
	// processed a later page view than the event's client timestamp.
	later := seedEvent(t, project.trackingID, page.VisitorID, now.Add(time.Second), "/welcome")
	if err := repo.Ingest(ctx, later, "example.com"); err != nil {
		t.Fatal(err)
	}

	crossProject := event
	crossProject.ProjectID = other.trackingID
	post(crossProject, http.StatusConflict)

	expired := event
	expired.Timestamp = now.Add(31 * time.Minute)
	if err := repo.Ingest(ctx, expired, "example.com"); err != ErrNoActiveSession {
		t.Fatalf("server attributed event after session timeout: %v", err)
	}

	post(event, http.StatusAccepted)
	post(event, http.StatusAccepted)

	var events, pageViews int
	if err := pool.QueryRow(ctx, `SELECT count(*), max(s.page_views)
		FROM analytics_events e
		JOIN analytics_sessions s ON s.id = e.session_id
		JOIN analytics_page_views pv ON pv.event_id = $2 AND pv.session_id = s.id
		WHERE e.project_id = $1 AND e.name = 'signup_completed' AND e.path = '/signup'`,
		project.projectID, page.EventID).Scan(&events, &pageViews); err != nil {
		t.Fatal(err)
	}
	if events != 1 || pageViews != 2 {
		t.Fatalf("events=%d, session page views=%d, want 1 and 2", events, pageViews)
	}
}

func TestCustomEventRejectsUnsupportedPayload(t *testing.T) {
	now := time.Now().UTC()
	event := Event{
		EventID: "550e8400-e29b-41d4-a716-446655440000", Type: "custom_event", Name: "signup_completed",
		ProjectID: "dp_test", VisitorID: "visitor", SessionID: "session",
		Timestamp: now, Page: Page{Path: "/signup"},
	}
	payload, err := json.Marshal(event)
	if err != nil {
		t.Fatal(err)
	}
	for name, body := range map[string]string{
		"arbitrary fields": strings.TrimSuffix(string(payload), "}") + `,"properties":{"email":"someone@example.com"}}`,
		"invalid name":     strings.Replace(string(payload), "signup_completed", "Signup Completed", 1),
		"query in path":    strings.Replace(string(payload), "/signup", "/signup?email=someone@example.com", 1),
	} {
		t.Run(name, func(t *testing.T) {
			handler := testHandler(now, func(context.Context, Event, string) error { t.Fatal("repository called"); return nil })
			recorder := httptest.NewRecorder()
			handler.Ingest(recorder, request(body))
			if recorder.Code != http.StatusBadRequest {
				t.Fatalf("status=%d body=%s", recorder.Code, recorder.Body.String())
			}
		})
	}
}
