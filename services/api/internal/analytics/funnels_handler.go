package analytics

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/dag12y/devpulse/internal/auth"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

type FunnelHandler struct {
	repository *PostgresRepository
}

func NewFunnelHandler(pool *pgxpool.Pool) *FunnelHandler {
	return &FunnelHandler{repository: NewRepository(pool)}
}

func (handler *FunnelHandler) List(w http.ResponseWriter, r *http.Request) {
	project, ok := handler.project(w, r)
	if !ok {
		return
	}
	funnels, err := handler.repository.listFunnels(r.Context(), project.id)
	if err != nil {
		writeFunnelError(w, "list funnels", err)
		return
	}
	writeJSON(w, http.StatusOK, funnels)
}

func (handler *FunnelHandler) Create(w http.ResponseWriter, r *http.Request) {
	project, ok := handler.project(w, r)
	if !ok {
		return
	}
	definition, ok := readFunnelDefinition(w, r)
	if !ok {
		return
	}
	funnel, err := handler.repository.createFunnel(r.Context(), project.id, definition)
	if err != nil {
		writeFunnelError(w, "create funnel", err)
		return
	}
	writeJSON(w, http.StatusCreated, funnel)
}

func (handler *FunnelHandler) Update(w http.ResponseWriter, r *http.Request) {
	project, ok := handler.project(w, r)
	if !ok {
		return
	}
	id, ok := readFunnelID(w, r)
	if !ok {
		return
	}
	definition, ok := readFunnelDefinition(w, r)
	if !ok {
		return
	}
	funnel, err := handler.repository.updateFunnel(r.Context(), project.id, id, definition)
	if err != nil {
		writeFunnelError(w, "update funnel", err)
		return
	}
	writeJSON(w, http.StatusOK, funnel)
}

func (handler *FunnelHandler) Delete(w http.ResponseWriter, r *http.Request) {
	project, ok := handler.project(w, r)
	if !ok {
		return
	}
	id, ok := readFunnelID(w, r)
	if !ok {
		return
	}
	if err := handler.repository.deleteFunnel(r.Context(), project.id, id); err != nil {
		writeFunnelError(w, "delete funnel", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (handler *FunnelHandler) Report(w http.ResponseWriter, r *http.Request) {
	project, ok := handler.project(w, r)
	if !ok {
		return
	}
	id, ok := readFunnelID(w, r)
	if !ok {
		return
	}
	rg, ok := reportRange(w, r)
	if !ok {
		return
	}
	report, err := handler.repository.funnelReport(r.Context(), project, id, rg, time.Now().UTC())
	if err != nil {
		writeFunnelError(w, "load funnel report", err)
		return
	}
	writeJSON(w, http.StatusOK, report)
}

func (handler *FunnelHandler) project(w http.ResponseWriter, r *http.Request) (projectRef, bool) {
	project, _, ok := resolveReportProject(w, r, handler.repository)
	return project, ok
}

func resolveReportProject(w http.ResponseWriter, r *http.Request, repository *PostgresRepository) (projectRef, string, bool) {
	workspace, ok := auth.WorkspaceFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "authentication required")
		return projectRef{}, "", false
	}
	trackingID := strings.TrimSpace(r.URL.Query().Get("project_id"))
	if trackingID == "" {
		writeError(w, http.StatusBadRequest, "project_id is required")
		return projectRef{}, "", false
	}
	project, err := repository.resolveProject(r.Context(), workspace, trackingID)
	if err != nil {
		writeQueryError(w, "load report project", err)
		return projectRef{}, "", false
	}
	w.Header().Set("Cache-Control", "no-store")
	return project, trackingID, true
}

func readFunnelID(w http.ResponseWriter, r *http.Request) (string, bool) {
	id := r.PathValue("funnel_id")
	var uuid pgtype.UUID
	if err := uuid.Scan(id); err != nil || !uuid.Valid {
		writeError(w, http.StatusBadRequest, "funnel ID must be a UUID")
		return "", false
	}
	return id, true
}

func readFunnelDefinition(w http.ResponseWriter, r *http.Request) (FunnelDefinition, bool) {
	var definition FunnelDefinition
	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBodyBytes)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if decoder.Decode(&definition) != nil || decoder.Decode(&struct{}{}) != io.EOF {
		writeError(w, http.StatusBadRequest, "request body must contain one valid funnel definition")
		return definition, false
	}
	if err := definition.validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return definition, false
	}
	return definition, true
}

func writeFunnelError(w http.ResponseWriter, action string, err error) {
	if errors.Is(err, errFunnelNotFound) {
		writeError(w, http.StatusNotFound, "funnel not found")
		return
	}
	writeQueryError(w, action, err)
}
