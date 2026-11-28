package analytics

import (
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

type SavedReportHandler struct {
	repository *PostgresRepository
}

func NewSavedReportHandler(pool *pgxpool.Pool) *SavedReportHandler {
	return &SavedReportHandler{repository: NewRepository(pool)}
}

func (handler *SavedReportHandler) List(w http.ResponseWriter, r *http.Request) {
	project, _, ok := resolveReportProject(w, r, handler.repository)
	if !ok {
		return
	}
	reports, err := handler.repository.listSavedReports(r.Context(), project.id)
	if err != nil {
		writeQueryError(w, "list saved reports", err)
		return
	}
	writeJSON(w, http.StatusOK, reports)
}

func (handler *SavedReportHandler) Create(w http.ResponseWriter, r *http.Request) {
	project, trackingID, ok := resolveReportProject(w, r, handler.repository)
	if !ok {
		return
	}
	definition, ok := readSavedReport(w, r, trackingID)
	if !ok {
		return
	}
	report, err := handler.repository.createSavedReport(r.Context(), project.id, definition)
	if err != nil {
		writeQueryError(w, "create saved report", err)
		return
	}
	writeJSON(w, http.StatusCreated, report)
}

func (handler *SavedReportHandler) Update(w http.ResponseWriter, r *http.Request) {
	project, trackingID, ok := resolveReportProject(w, r, handler.repository)
	if !ok {
		return
	}
	id, ok := readSavedReportID(w, r)
	if !ok {
		return
	}
	definition, ok := readSavedReport(w, r, trackingID)
	if !ok {
		return
	}
	report, err := handler.repository.updateSavedReport(r.Context(), project.id, id, definition)
	if err != nil {
		writeSavedReportError(w, "update saved report", err)
		return
	}
	writeJSON(w, http.StatusOK, report)
}

func (handler *SavedReportHandler) Delete(w http.ResponseWriter, r *http.Request) {
	project, _, ok := resolveReportProject(w, r, handler.repository)
	if !ok {
		return
	}
	id, ok := readSavedReportID(w, r)
	if !ok {
		return
	}
	if err := handler.repository.deleteSavedReport(r.Context(), project.id, id); err != nil {
		writeSavedReportError(w, "delete saved report", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func readSavedReport(w http.ResponseWriter, r *http.Request, trackingID string) (savedReportDefinition, bool) {
	var definition savedReportDefinition
	if err := decodeAnalyticsBody(w, r, &definition); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return definition, false
	}
	if err := definition.normalize(trackingID); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return definition, false
	}
	return definition, true
}

func readSavedReportID(w http.ResponseWriter, r *http.Request) (string, bool) {
	id := r.PathValue("report_id")
	var uuid pgtype.UUID
	if err := uuid.Scan(id); err != nil || !uuid.Valid {
		writeError(w, http.StatusBadRequest, "saved report ID must be a UUID")
		return "", false
	}
	return id, true
}

func writeSavedReportError(w http.ResponseWriter, action string, err error) {
	if errors.Is(err, errSavedReportNotFound) {
		writeError(w, http.StatusNotFound, err.Error())
		return
	}
	writeQueryError(w, action, err)
}
