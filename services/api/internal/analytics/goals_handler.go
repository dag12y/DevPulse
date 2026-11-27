package analytics

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/dag12y/devpulse/internal/auth"
	"github.com/jackc/pgx/v5/pgtype"
)

type GoalHandler struct {
	repository *PostgresRepository
	now        func() time.Time
}

func NewGoalHandler(repository *PostgresRepository) *GoalHandler {
	return &GoalHandler{repository: repository, now: time.Now}
}

func (handler *GoalHandler) List(w http.ResponseWriter, r *http.Request) {
	workspace, project, ok := readGoalProject(w, r)
	if !ok {
		return
	}
	result, err := handler.repository.listGoals(r.Context(), workspace, project)
	if err != nil {
		writeGoalError(w, "list goals", err)
		return
	}
	writeJSON(w, http.StatusOK, result)
}

func (handler *GoalHandler) Create(w http.ResponseWriter, r *http.Request) {
	workspace, project, ok := readGoalProject(w, r)
	if !ok {
		return
	}
	var input struct {
		Name      string `json:"name"`
		EventName string `json:"event_name"`
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4<<10))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&input); err != nil || decoder.Decode(&struct{}{}) != io.EOF {
		writeError(w, http.StatusBadRequest, "request body must be a single JSON object with name and event_name")
		return
	}
	name := strings.TrimSpace(input.Name)
	if name == "" || utf8.RuneCountInString(name) > 100 || strings.ContainsFunc(name, unicode.IsControl) {
		writeError(w, http.StatusBadRequest, "name must be 1 to 100 characters without control characters")
		return
	}
	eventName := strings.TrimSpace(input.EventName)
	if !ValidEventName(eventName) {
		writeError(w, http.StatusBadRequest, "event_name must start with a lowercase letter and contain up to 64 lowercase letters, numbers, or underscores")
		return
	}
	goal, err := handler.repository.createGoal(r.Context(), workspace, project, name, eventName)
	if err != nil {
		writeGoalError(w, "create goal", err)
		return
	}
	writeJSON(w, http.StatusCreated, goal)
}

func (handler *GoalHandler) Delete(w http.ResponseWriter, r *http.Request) {
	workspace, project, ok := readGoalProject(w, r)
	if !ok {
		return
	}
	id, ok := readGoalID(w, r)
	if !ok {
		return
	}
	if err := handler.repository.deleteGoal(r.Context(), workspace, project, id); err != nil {
		writeGoalError(w, "delete goal", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (handler *GoalHandler) Report(w http.ResponseWriter, r *http.Request) {
	workspace, project, ok := readGoalProject(w, r)
	if !ok {
		return
	}
	id, ok := readGoalID(w, r)
	if !ok {
		return
	}
	rg, ok := reportRange(w, r)
	if !ok {
		return
	}
	result, err := handler.repository.goalReport(r.Context(), workspace, project, id, rg, handler.now())
	if err != nil {
		writeGoalError(w, "load goal report", err)
		return
	}
	writeJSON(w, http.StatusOK, result)
}

func readGoalProject(w http.ResponseWriter, r *http.Request) (string, string, bool) {
	w.Header().Set("Cache-Control", "no-store")
	workspace, ok := auth.WorkspaceFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "authentication required")
		return "", "", false
	}
	project := r.URL.Query().Get("project_id")
	if project == "" {
		writeError(w, http.StatusBadRequest, "project_id is required")
		return "", "", false
	}
	if err := validateTrackingFilter(project); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return "", "", false
	}
	return workspace, project, true
}

func readGoalID(w http.ResponseWriter, r *http.Request) (string, bool) {
	id := r.PathValue("id")
	var uuid pgtype.UUID
	if err := uuid.Scan(id); err != nil || !uuid.Valid {
		writeError(w, http.StatusBadRequest, "goal ID must be a UUID")
		return "", false
	}
	return id, true
}

func writeGoalError(w http.ResponseWriter, action string, err error) {
	switch {
	case errors.Is(err, errGoalNotFound):
		writeError(w, http.StatusNotFound, err.Error())
	case errors.Is(err, errDuplicateGoal):
		writeError(w, http.StatusConflict, err.Error())
	default:
		writeQueryError(w, action, err)
	}
}
