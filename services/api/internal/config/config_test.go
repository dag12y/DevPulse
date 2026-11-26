package config

import (
	"testing"
)

func TestValidateRequiresDatabaseURL(t *testing.T) {
	config := Load()
	config.DatabaseURL = ""
	if err := config.Validate(); err == nil {
		t.Fatal("expected DATABASE_URL to be required")
	}
}

func TestVercelConfig(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("VERCEL", "1")
	t.Setenv("PORT", "3000")
	t.Setenv("API_PORT", "8080")
	t.Setenv("DATABASE_URL", "postgres://example/devpulse")
	t.Setenv("DATABASE_URL_UNPOOLED", "postgres://direct.example/devpulse")
	t.Setenv("CRON_SECRET", "")
	config := Load()
	if !config.Vercel || config.APIPort != "3000" || config.DatabaseURL != "postgres://direct.example/devpulse" {
		t.Fatalf("expected Vercel mode and PORT precedence, got %t and %q", config.Vercel, config.APIPort)
	}
	if err := config.Validate(); err == nil {
		t.Fatal("expected missing CRON_SECRET to fail")
	}
	config.CronSecret = "test-cron-secret"
	if err := config.Validate(); err != nil {
		t.Fatal(err)
	}
}

func TestValidateRequiresCORSAllowlistInProduction(t *testing.T) {
	production := Config{AppEnv: "production", DatabaseURL: "postgres://example/devpulse"}
	if err := production.Validate(); err == nil {
		t.Fatal("expected CORS_ALLOWED_ORIGINS to be required in production")
	}

	production.AllowedOrigins = []string{"https://app.example.com"}
	if err := production.Validate(); err == nil {
		t.Fatal("expected RESEND_API_KEY to be required in production")
	}

	production.ResendAPIKey = "re_test_key"
	if err := production.Validate(); err == nil {
		t.Fatal("expected APP_URL to be required in production")
	}

	production.AppURL = "https://app.example.com"
	if err := production.Validate(); err != nil {
		t.Fatalf("expected valid production config, got %v", err)
	}

	development := Config{AppEnv: "development", DatabaseURL: "postgres://example/devpulse"}
	if err := development.Validate(); err != nil {
		t.Fatalf("expected open CORS in development, got %v", err)
	}
}
