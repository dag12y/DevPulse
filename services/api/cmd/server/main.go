package main

import (
	"context"
	"crypto/hmac"
	"log/slog"
	"net/http"
	"os"
	"time"

	"github.com/dag12y/devpulse/internal/analytics"
	"github.com/dag12y/devpulse/internal/auth"
	"github.com/dag12y/devpulse/internal/config"
	"github.com/dag12y/devpulse/internal/database"
	"github.com/dag12y/devpulse/internal/email"
	internalhttp "github.com/dag12y/devpulse/internal/http"
	"github.com/dag12y/devpulse/internal/metrics"
	"github.com/dag12y/devpulse/internal/oauth"
	"github.com/dag12y/devpulse/internal/projects"
	"github.com/dag12y/devpulse/internal/retention"
	"github.com/dag12y/devpulse/internal/tracker"
	"github.com/dag12y/devpulse/internal/users"
	"github.com/dag12y/devpulse/internal/workspaces"
	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	cfg := config.Load()
	setupLogging(cfg.AppEnv)

	if err := cfg.Validate(); err != nil {
		slog.Error("invalid configuration", "error", err)
		os.Exit(1)
	}

	ctx := context.Background()

	db, err := database.New(ctx, cfg.DatabaseURL, cfg.Vercel)
	if err != nil {
		slog.Error("database connection failed", "error", err)
		os.Exit(1)
	}
	defer db.Close()

	if err := database.Migrate(ctx, db.Pool); err != nil {
		slog.Error("database migration failed", "error", err)
		os.Exit(1)
	}

	mux := http.NewServeMux()
	if cfg.Vercel {
		mux.HandleFunc("GET /internal/retention", retentionEndpoint(db.Pool, cfg.CronSecret))
	} else {
		go runRetentionLoop(db.Pool, cfg.RetentionIntervalMinutes)
	}
	workspaceRepository := workspaces.NewRepository(db.Pool)
	workspaceHandler := workspaces.NewHandler(workspaceRepository)
	projectHandler := projects.NewHandler(projects.NewRepository(db.Pool))
	usersRepository := users.NewRepository(db.Pool)

	// Auth email: Resend in production (Validate already refused to boot
	// without a key there), the log sender in development — verification
	// and reset links land in `docker logs` instead of a provider.
	var mailSender email.Sender = email.NewLog()
	if cfg.ResendAPIKey != "" {
		mailSender = email.NewResend(cfg.ResendAPIKey, cfg.EmailFrom)
	}

	// OAuth: each provider needs both halves of its credential pair;
	// anything less means the operator only half-configured it, so the
	// provider stays off (the list endpoint hides the button).
	oauthProviders := map[string]oauth.Provider{}
	if cfg.GitHubClientID != "" && cfg.GitHubClientSecret != "" {
		oauthProviders["github"] = &oauth.GitHub{
			ClientID:     cfg.GitHubClientID,
			ClientSecret: cfg.GitHubClientSecret,
		}
	} else {
		slog.Info("GITHUB_CLIENT_ID/GITHUB_CLIENT_SECRET unset: GitHub login disabled")
	}
	if cfg.GoogleClientID != "" && cfg.GoogleClientSecret != "" {
		oauthProviders["google"] = &oauth.Google{
			ClientID:     cfg.GoogleClientID,
			ClientSecret: cfg.GoogleClientSecret,
		}
	} else {
		slog.Info("GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET unset: Google login disabled")
	}

	usersHandler := users.NewHandler(usersRepository,
		users.WithSecureCookies(cfg.SessionCookieSecure),
		users.WithEmailSender(mailSender),
		users.WithAppURL(cfg.AppURL),
		users.WithOAuthProviders(oauthProviders),
		users.WithRequestBoundEmail(cfg.Vercel),
	)

	var geo analytics.GeoResolver = analytics.NullGeoResolver{}
	if cfg.GeoIPDBPath != "" {
		maxMind, err := analytics.OpenMaxMind(cfg.GeoIPDBPath)
		if err != nil {
			slog.Error("GeoIP database failed", "error", err)
			os.Exit(1)
		}
		defer maxMind.Close()
		geo = maxMind
		slog.Info("GeoIP enrichment enabled", "path", cfg.GeoIPDBPath)
	} else {
		slog.Info("GEOIP_DB_PATH unset: geography will be reported as Unknown")
	}
	analyticsRepository := analytics.NewRepository(db.Pool)
	analyticsHandler := analytics.NewHandler(analytics.NewServiceWithGeo(analyticsRepository, geo))
	goalHandler := analytics.NewGoalHandler(analyticsRepository)
	if cfg.Vercel && cfg.GeoIPDBPath == "" {
		analyticsHandler.UseVercelGeolocation()
	}

	readAuth := func(next http.HandlerFunc) http.HandlerFunc {
		return auth.RequireAccess(workspaceRepository, usersRepository, usersRepository, time.Now, false, next).ServeHTTP
	}
	writeAuth := func(next http.HandlerFunc) http.HandlerFunc {
		return auth.RequireAccess(workspaceRepository, usersRepository, usersRepository, time.Now, true, next).ServeHTTP
	}
	requireSession := func(next http.HandlerFunc) http.HandlerFunc {
		return auth.RequireSession(usersRepository, time.Now, next).ServeHTTP
	}

	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"status":"ok"}`))
	})

	// pingDB reports database reachability with a tight timeout.
	// /ready gates load-balancer traffic; /health stays a pure
	// liveness check that never touches dependencies.
	pingDB := func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()

		if err := db.Health(ctx); err != nil {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusServiceUnavailable)
			w.Write([]byte(`{"status":"error","database":"unavailable"}`))
			return
		}

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"status":"ok","database":"connected"}`))
	}
	mux.HandleFunc("/ready", pingDB)
	mux.HandleFunc("/health/db", pingDB)

	// Operational counters in Prometheus text format. Served
	// unauthenticated for scrapers; values contain only aggregate
	// counts, never project IDs or visitor data.
	mux.HandleFunc("GET /metrics", metrics.Expose)

	mux.HandleFunc("POST /v1/analytics/projects", writeAuth(projectHandler.Create))
	mux.HandleFunc("GET /v1/analytics/projects", readAuth(projectHandler.List))
	mux.HandleFunc("GET /v1/analytics/projects/{id}", readAuth(projectHandler.Get))
	mux.HandleFunc("PATCH /v1/analytics/projects/{id}", writeAuth(projectHandler.Update))
	mux.HandleFunc("DELETE /v1/analytics/projects/{id}", writeAuth(projectHandler.Delete))
	mux.HandleFunc("POST /v1/analytics/events", analyticsHandler.Ingest)
	mux.HandleFunc("GET /v1/analytics/goals", readAuth(goalHandler.List))
	mux.HandleFunc("POST /v1/analytics/goals", writeAuth(goalHandler.Create))
	mux.HandleFunc("DELETE /v1/analytics/goals/{id}", writeAuth(goalHandler.Delete))
	mux.HandleFunc("GET /v1/analytics/goals/{id}/report", readAuth(goalHandler.Report))
	mux.HandleFunc("GET /v1/analytics/summary", readAuth(requireReportProject(analyticsHandler.Summary)))
	mux.HandleFunc("GET /v1/analytics/tracking-status", readAuth(analyticsHandler.TrackingStatus))
	mux.HandleFunc("GET /v1/analytics/traffic", readAuth(requireReportProject(analyticsHandler.Traffic)))
	mux.HandleFunc("GET /v1/analytics/pages", readAuth(requireReportProject(analyticsHandler.TopPages)))
	mux.HandleFunc("GET /v1/analytics/landing-pages", readAuth(requireReportProject(analyticsHandler.LandingPages)))
	mux.HandleFunc("GET /v1/analytics/utm", readAuth(requireReportProject(analyticsHandler.UTM)))
	mux.HandleFunc("GET /v1/analytics/sources", readAuth(requireReportProject(analyticsHandler.Sources)))
	mux.HandleFunc("GET /v1/analytics/countries", readAuth(requireReportProject(analyticsHandler.Countries)))
	mux.HandleFunc("GET /v1/analytics/devices", readAuth(requireReportProject(analyticsHandler.Devices)))
	mux.HandleFunc("GET /v1/analytics/realtime", readAuth(requireReportProject(analyticsHandler.Realtime)))
	funnelHandler := analytics.NewFunnelHandler(db.Pool)
	mux.HandleFunc("GET /v1/analytics/funnels", readAuth(funnelHandler.List))
	mux.HandleFunc("POST /v1/analytics/funnels", writeAuth(funnelHandler.Create))
	mux.HandleFunc("PUT /v1/analytics/funnels/{funnel_id}", writeAuth(funnelHandler.Update))
	mux.HandleFunc("DELETE /v1/analytics/funnels/{funnel_id}", writeAuth(funnelHandler.Delete))
	mux.HandleFunc("GET /v1/analytics/funnels/{funnel_id}/report", readAuth(funnelHandler.Report))
	savedReportHandler := analytics.NewSavedReportHandler(db.Pool)
	mux.HandleFunc("GET /v1/analytics/saved-reports", readAuth(savedReportHandler.List))
	mux.HandleFunc("POST /v1/analytics/saved-reports", writeAuth(savedReportHandler.Create))
	mux.HandleFunc("PUT /v1/analytics/saved-reports/{report_id}", writeAuth(savedReportHandler.Update))
	mux.HandleFunc("DELETE /v1/analytics/saved-reports/{report_id}", writeAuth(savedReportHandler.Delete))
	mux.HandleFunc("POST /v1/workspaces/bootstrap", workspaceHandler.Bootstrap)
	mux.HandleFunc("POST /v1/workspaces/keys", writeAuth(workspaceHandler.CreateKey))

	mux.HandleFunc("POST /v1/auth/register", usersHandler.Register)
	mux.HandleFunc("POST /v1/auth/login", usersHandler.Login)
	mux.HandleFunc("POST /v1/auth/logout", usersHandler.Logout)
	mux.HandleFunc("POST /v1/auth/verify-email", usersHandler.VerifyEmail)
	mux.HandleFunc("POST /v1/auth/resend-verification", usersHandler.ResendVerification)
	mux.HandleFunc("POST /v1/auth/forgot-password", usersHandler.ForgotPassword)
	mux.HandleFunc("POST /v1/auth/reset-password", usersHandler.ResetPassword)
	mux.HandleFunc("GET /v1/auth/oauth/providers", usersHandler.OAuthProviderList)
	mux.HandleFunc("POST /v1/auth/oauth/two-factor", usersHandler.OAuthTwoFactor)
	mux.HandleFunc("GET /v1/auth/oauth/{provider}/start", usersHandler.OAuthStart)
	mux.HandleFunc("GET /v1/auth/oauth/{provider}/callback", usersHandler.OAuthCallback)
	mux.HandleFunc("POST /v1/auth/2fa/setup", requireSession(usersHandler.TwoFactorSetup))
	mux.HandleFunc("POST /v1/auth/2fa/enable", requireSession(usersHandler.TwoFactorEnable))
	mux.HandleFunc("POST /v1/auth/2fa/disable", requireSession(usersHandler.TwoFactorDisable))
	mux.HandleFunc("GET /v1/auth/sessions", requireSession(usersHandler.ListSessions))
	mux.HandleFunc("DELETE /v1/auth/sessions/{id}", requireSession(usersHandler.RevokeSession))
	mux.HandleFunc("POST /v1/auth/sessions/revoke-others", requireSession(usersHandler.RevokeOtherSessions))
	mux.HandleFunc("GET /v1/auth/me", requireSession(usersHandler.Me))
	mux.HandleFunc("POST /v1/workspaces", requireSession(usersHandler.CreateWorkspace))
	mux.HandleFunc("GET /v1/workspaces", requireSession(usersHandler.ListWorkspaces))
	mux.HandleFunc("PATCH /v1/workspaces/{id}", requireSession(usersHandler.RenameWorkspace))
	mux.HandleFunc("DELETE /v1/workspaces/{id}", requireSession(usersHandler.DeleteWorkspace))
	mux.HandleFunc("GET /v1/workspaces/{id}/members", requireSession(usersHandler.ListMembers))
	mux.HandleFunc("POST /v1/workspaces/{id}/members", requireSession(usersHandler.AddMember))
	mux.HandleFunc("PATCH /v1/workspaces/{id}/members/{userId}", requireSession(usersHandler.UpdateMember))
	mux.HandleFunc("DELETE /v1/workspaces/{id}/members/{userId}", requireSession(usersHandler.RemoveMember))

	addr := ":" + cfg.APIPort

	if len(cfg.AllowedOrigins) == 0 {
		slog.Warn("CORS open to all origins: set CORS_ALLOWED_ORIGINS in production")
	}

	// Middleware order: recovery outermost, then identity, observability,
	// hardening, and finally the timeout backstop around the mux.
	// The tracker bundle is public and served before API routing so a
	// stable HTTPS URL exists for the <script> tag (long immutable cache
	// for versioned files, short cache for /analytics.js).
	trackerHandler := tracker.New(cfg.TrackerDir)
	if cfg.Vercel && cfg.TrackerDir == "" {
		trackerHandler = tracker.NewEmbedded()
	}
	if cfg.TrackerDir == "" && !cfg.Vercel {
		slog.Info("TRACKER_DIR unset: /analytics.js will 404 until the tracker bundle is configured")
	} else if !trackerHandler.HasBundle() {
		slog.Warn("tracker bundle is missing", "tracker_dir", cfg.TrackerDir)
	}
	trackedMux := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if trackerHandler.TryServe(w, r) {
			return
		}
		mux.ServeHTTP(w, r)
	})
	handler := internalhttp.Recover(
		internalhttp.RequestID(
			internalhttp.TrustedProxyIP(cfg.ProxySecret)(
				internalhttp.RequestLogger(
					internalhttp.SecurityHeaders(
						internalhttp.CORS(cfg.AllowedOrigins)(
							internalhttp.Timeout(trackedMux)))))))

	server := &http.Server{
		Addr:              addr,
		Handler:           handler,
		ReadTimeout:       10 * time.Second,
		ReadHeaderTimeout: 5 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	slog.Info("DevPulse API listening", "addr", addr)

	if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		slog.Error("server failed", "error", err)
		os.Exit(1)
	}
}

// setupLogging emits JSON in production for log aggregation and human
// readable text elsewhere.
func setupLogging(appEnv string) {
	if appEnv == "production" {
		slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, nil)))
	} else {
		slog.SetDefault(slog.New(slog.NewTextHandler(os.Stdout, nil)))
	}
}

// runRetentionLoop purges expired analytics rows on a schedule. The first
// pass runs at startup so fresh deployments enforce retention promptly.
func runRetentionLoop(pool *pgxpool.Pool, intervalMinutes int) {
	_ = runRetention(context.Background(), pool)
	ticker := time.NewTicker(time.Duration(intervalMinutes) * time.Minute)
	defer ticker.Stop()
	for range ticker.C {
		_ = runRetention(context.Background(), pool)
	}
}

// requireReportProject keeps authenticated reports scoped to a selected project.
func requireReportProject(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("project_id") == "" {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusBadRequest)
			w.Write([]byte(`{"error":"project_id is required"}`))
			return
		}
		next(w, r)
	}
}

func retentionEndpoint(pool *pgxpool.Pool, secret string) http.HandlerFunc {
	authHeader := []byte("Bearer " + secret)
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		if secret == "" || !hmac.Equal([]byte(r.Header.Get("Authorization")), authHeader) {
			http.Error(w, "authentication required", http.StatusUnauthorized)
			return
		}
		if err := runRetention(r.Context(), pool); err != nil {
			http.Error(w, "retention cleanup failed", http.StatusInternalServerError)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}
}

func runRetention(ctx context.Context, pool *pgxpool.Pool) error {
	result, err := retention.RunOnce(ctx, pool, time.Now().UTC())
	if err != nil {
		metrics.AddRetentionRun(true, 0, 0, 0, 0)
		slog.Error("retention cleanup failed", "error", err)
		return err
	}
	metrics.AddRetentionRun(false, result.PageViewsDeleted, result.SessionsDeleted, result.VisitorsDeleted, result.AuthSessionsDeleted)
	slog.Info("retention cleanup",
		"projects", result.ProjectsProcessed,
		"page_views", result.PageViewsDeleted,
		"sessions", result.SessionsDeleted,
		"visitors", result.VisitorsDeleted,
		"auth_sessions", result.AuthSessionsDeleted)
	return nil
}
