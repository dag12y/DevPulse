package analytics

import (
	"context"
	"testing"
	"time"
)

func TestReportFiltersScopeCurrentAndPreviousTraffic(t *testing.T) {
	pool := testDatabase(t)
	ctx := context.Background()
	repo := NewRepository(pool)
	project := seedProjectWithTimezone(t, ctx, pool, "UTC")
	now := time.Now().UTC()
	window := ResolveWindow(now, "UTC", 7)
	campaign := "newsletter"

	store := func(visitor, path, country, device string, campaign *string, at time.Time) {
		t.Helper()
		event := seedEvent(t, project.trackingID, visitor, at, path)
		event.Campaign.Campaign = campaign
		event.Enrichment.Country = country
		event.Enrichment.DeviceType = device
		if err := repo.Ingest(ctx, event, ""); err != nil {
			t.Fatal(err)
		}
	}

	at := window.Start.Add(time.Hour)
	store("previous", "/start", "ET", "mobile", &campaign, window.PrevStart.Add(time.Hour))
	store("matching", "/start", "ET", "mobile", &campaign, at)
	store("matching", "/continue", "ET", "mobile", nil, at.Add(time.Minute))
	store("wrong-country", "/ignore", "US", "mobile", &campaign, at)
	store("wrong-device", "/ignore", "ET", "desktop", &campaign, at)
	store("wrong-campaign", "/ignore", "ET", "mobile", nil, at)
	store("wrong-campaign", "/ignore", "ET", "mobile", &campaign, at.Add(time.Minute))

	rg := ReportRange{Days: 7, Filters: ReportFilters{Campaign: campaign, Country: "ET", Device: "mobile"}}
	summary, err := repo.Summary(ctx, project.workspaceID, project.trackingID, rg, now)
	if err != nil {
		t.Fatal(err)
	}
	if summary.TotalPageViews != 2 || summary.UniqueVisitors != 1 || summary.Sessions != 1 ||
		summary.PrevPageViews != 1 || summary.PrevVisitors != 1 || summary.PageViewsChange == nil ||
		*summary.PageViewsChange != 100 {
		t.Fatalf("unexpected filtered summary: %+v", summary)
	}

	pages, err := repo.TopPages(ctx, project.workspaceID, project.trackingID, 50, rg, now)
	if err != nil || len(pages) != 2 {
		t.Fatalf("filtered pages: %+v, error: %v", pages, err)
	}
	landing, err := repo.LandingPages(ctx, project.workspaceID, project.trackingID, 50, rg, now)
	if err != nil || len(landing) != 1 || landing[0].Path != "/start" {
		t.Fatalf("filtered landing pages: %+v, error: %v", landing, err)
	}
	countries, err := repo.Countries(ctx, project.workspaceID, project.trackingID, rg, now)
	if err != nil || len(countries) != 1 || countries[0].Country != "ET" || countries[0].PageViews != 2 {
		t.Fatalf("filtered countries: %+v, error: %v", countries, err)
	}
	sources, err := repo.Sources(ctx, project.workspaceID, project.trackingID, rg, now)
	if err != nil || len(sources) != 1 || sources[0].PageViews != 2 {
		t.Fatalf("filtered sources: %+v, error: %v", sources, err)
	}
	utm, err := repo.UTMReport(ctx, project.workspaceID, project.trackingID, rg, now)
	if err != nil || len(utm.Campaigns) != 2 {
		t.Fatalf("filtered campaign breakdown: %+v, error: %v", utm.Campaigns, err)
	}

	daily, err := repo.Traffic(ctx, project.workspaceID, project.trackingID, rg, now)
	if err != nil || len(daily) != 7 || daily[0].PageViews != 2 {
		t.Fatalf("filtered daily traffic: %+v, error: %v", daily, err)
	}
}
