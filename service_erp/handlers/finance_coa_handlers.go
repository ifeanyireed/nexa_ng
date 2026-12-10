package handlers

import (
	"database/sql"
	"encoding/json"
	"math"
	"net/http"
	"strings"
	"time"
)

func ensureJournalGovernanceColumns(targetDB *sql.DB) {
	_, _ = targetDB.Exec(`ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS prepared_by VARCHAR(191) DEFAULT '';`)
	_, _ = targetDB.Exec(`ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS approved_by VARCHAR(191) DEFAULT '';`)
	_, _ = targetDB.Exec(`ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ NULL;`)
	_, _ = targetDB.Exec(`ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS reversed_journal_id VARCHAR(64) DEFAULT '';`)
}

// HandleAccounts handles GET, POST, and DELETE for Chart of Accounts (tenant-scoped)
func HandleAccounts(w http.ResponseWriter, r *http.Request) {
	targetDB, tenantSlug := requireTenantDB(w, r)
	if targetDB == nil {
		return
	}
	w.Header().Set("Content-Type", "application/json")

	switch r.Method {
	case http.MethodGet:
		rows, err := targetDB.Query(
			`SELECT id, code, name, category, normal_balance, opening_balance
			 FROM accounts
			 WHERE LOWER(tenant_slug) = $1
			 ORDER BY code ASC`,
			tenantSlug,
		)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
			return
		}
		defer rows.Close()

		accounts := []Account{}
		for rows.Next() {
			var a Account
			if err := rows.Scan(&a.ID, &a.Code, &a.Name, &a.Category, &a.NormalBalance, &a.OpeningBalance); err != nil {
				w.WriteHeader(http.StatusInternalServerError)
				_ = json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
				return
			}

			_ = targetDB.QueryRow(
				`SELECT COALESCE(SUM(ji.debit), 0), COALESCE(SUM(ji.credit), 0)
				 FROM journal_items ji
				 INNER JOIN journal_entries je ON je.id = ji.journal_entry_id
				 WHERE LOWER(ji.tenant_slug) = $1
				   AND LOWER(je.tenant_slug) = $1
				   AND je.status = 'Posted'
				   AND ji.account_id = $2`,
				tenantSlug, a.ID,
			).Scan(&a.Debits, &a.Credits)

			if a.NormalBalance == "Debit" {
				a.ClosingBalance = a.OpeningBalance + a.Debits - a.Credits
			} else {
				a.ClosingBalance = a.OpeningBalance - a.Debits + a.Credits
			}

			accounts = append(accounts, a)
		}
		_ = json.NewEncoder(w).Encode(accounts)

	case http.MethodPost:
		var a Account
		if err := json.NewDecoder(r.Body).Decode(&a); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": "Invalid request body"})
			return
		}
		if a.Code == "" || a.Name == "" || a.Category == "" || a.NormalBalance == "" {
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": "Missing required fields"})
			return
		}

		if a.ID == "" {
			a.ID = "acc-" + generateUUID()[:8]
		}

		_, err := targetDB.Exec(
			`INSERT INTO accounts (id, code, name, category, normal_balance, opening_balance, tenant_slug)
			 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
			a.ID, a.Code, a.Name, a.Category, a.NormalBalance, a.OpeningBalance, tenantSlug,
		)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
			return
		}

		_ = json.NewEncoder(w).Encode(map[string]string{"status": "success", "id": a.ID, "message": "Account created successfully"})

	case http.MethodDelete:
		id := strings.TrimSpace(r.URL.Query().Get("id"))
		if id == "" {
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": "id is required"})
			return
		}

		var usedCount int
		_ = targetDB.QueryRow(
			`SELECT COUNT(*)
			 FROM journal_items ji
			 INNER JOIN journal_entries je ON je.id = ji.journal_entry_id
			 WHERE LOWER(ji.tenant_slug) = $1
			   AND LOWER(je.tenant_slug) = $1
			   AND je.status = 'Posted'
			   AND ji.account_id = $2`,
			tenantSlug, id,
		).Scan(&usedCount)
		if usedCount > 0 {
			w.WriteHeader(http.StatusConflict)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": "Cannot delete an account referenced by posted journal entries"})
			return
		}

		_, err := targetDB.Exec(
			`DELETE FROM accounts WHERE LOWER(tenant_slug) = $1 AND id = $2`,
			tenantSlug, id,
		)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]string{"status": "success", "message": "Account deleted successfully"})

	default:
		w.WriteHeader(http.StatusMethodNotAllowed)
	}
}

// HandleJournalEntries handles GET, POST, PATCH/PUT (maker-checker & reversal), and DELETE for double-entry journals (tenant-scoped)
func HandleJournalEntries(w http.ResponseWriter, r *http.Request) {
	targetDB, tenantSlug := requireTenantDB(w, r)
	if targetDB == nil {
		return
	}
	ensureJournalGovernanceColumns(targetDB)
	w.Header().Set("Content-Type", "application/json")

	switch r.Method {
	case http.MethodGet:
		rows, err := targetDB.Query(
			`SELECT id, entry_date, reference_no, description, status, created_at
			 FROM journal_entries
			 WHERE LOWER(tenant_slug) = $1
			 ORDER BY created_at DESC`,
			tenantSlug,
		)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
			return
		}
		defer rows.Close()

		entries := []JournalEntry{}
		for rows.Next() {
			var je JournalEntry
			var ref, desc sql.NullString
			var createdAt time.Time
			if err := rows.Scan(&je.ID, &je.EntryDate, &ref, &desc, &je.Status, &createdAt); err != nil {
				w.WriteHeader(http.StatusInternalServerError)
				_ = json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
				return
			}
			if ref.Valid {
				rStr := ref.String
				je.ReferenceNo = &rStr
			}
			if desc.Valid {
				dStr := desc.String
				je.Description = &dStr
			}
			je.CreatedAt = createdAt

			itemRows, err := targetDB.Query(
				`SELECT ji.id, ji.journal_entry_id, ji.account_id, COALESCE(a.code, ''), COALESCE(a.name, ''), ji.description, ji.debit, ji.credit
				 FROM journal_items ji
				 LEFT JOIN accounts a ON ji.account_id = a.id AND LOWER(a.tenant_slug) = $1
				 WHERE LOWER(ji.tenant_slug) = $1 AND ji.journal_entry_id = $2`,
				tenantSlug, je.ID,
			)
			if err == nil {
				items := []JournalItem{}
				for itemRows.Next() {
					var ji JournalItem
					var itemDesc sql.NullString
					if err := itemRows.Scan(&ji.ID, &ji.JournalEntryID, &ji.AccountID, &ji.AccountCode, &ji.AccountName, &itemDesc, &ji.Debit, &ji.Credit); err == nil {
						if itemDesc.Valid {
							d := itemDesc.String
							ji.Description = &d
						}
						items = append(items, ji)
					}
				}
				itemRows.Close()
				je.Items = items
			}

			entries = append(entries, je)
		}
		_ = json.NewEncoder(w).Encode(entries)

	case http.MethodPost:
		var req struct {
			JournalEntry
			PreparedBy string `json:"preparedBy"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": "Invalid JSON body"})
			return
		}
		je := req.JournalEntry

		if je.EntryDate == "" || len(je.Items) < 2 {
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": "Missing entry date or transaction items (minimum 2 lines)"})
			return
		}

		var totalDebit, totalCredit float64
		for _, item := range je.Items {
			totalDebit += item.Debit
			totalCredit += item.Credit
		}
		if totalDebit <= 0 || math.Abs(totalDebit-totalCredit) >= 0.01 {
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": "Double-entry imbalance: total debits must equal total credits"})
			return
		}

		if je.ID == "" {
			je.ID = "ent-" + generateUUID()[:8]
		}
		je.Status = "Pending Approval"

		tx, err := targetDB.Begin()
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			return
		}

		var ref, desc string
		if je.ReferenceNo != nil {
			ref = *je.ReferenceNo
		}
		if je.Description != nil {
			desc = *je.Description
		}

		_, err = tx.Exec(
			`INSERT INTO journal_entries (id, entry_date, reference_no, description, status, prepared_by, tenant_slug)
			 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
			je.ID, je.EntryDate, ref, desc, je.Status, req.PreparedBy, tenantSlug,
		)
		if err != nil {
			_ = tx.Rollback()
			w.WriteHeader(http.StatusInternalServerError)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
			return
		}

		for _, item := range je.Items {
			itemID := "jline-" + generateUUID()[:8]
			var lineDesc string
			if item.Description != nil {
				lineDesc = *item.Description
			}
			_, err = tx.Exec(
				`INSERT INTO journal_items (id, journal_entry_id, account_id, description, debit, credit, tenant_slug)
				 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
				itemID, je.ID, item.AccountID, lineDesc, item.Debit, item.Credit, tenantSlug,
			)
			if err != nil {
				_ = tx.Rollback()
				w.WriteHeader(http.StatusInternalServerError)
				_ = json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
				return
			}
		}

		if err := tx.Commit(); err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]string{"status": "success", "id": je.ID, "journalStatus": je.Status})

	case http.MethodPatch, http.MethodPut:
		var body struct {
			Action    string `json:"action"`
			ID        string `json:"id"`
			ActorName string `json:"actorName"`
			Reason    string `json:"reason"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		var currentStatus, preparedBy string
		err := targetDB.QueryRow(
			`SELECT status, COALESCE(prepared_by, '') FROM journal_entries WHERE LOWER(tenant_slug) = $1 AND id = $2`,
			tenantSlug, body.ID,
		).Scan(&currentStatus, &preparedBy)
		if err != nil {
			w.WriteHeader(http.StatusNotFound)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": "Journal entry not found"})
			return
		}

		switch strings.ToLower(body.Action) {
		case "approve":
			if preparedBy != "" && body.ActorName != "" && strings.EqualFold(strings.TrimSpace(preparedBy), strings.TrimSpace(body.ActorName)) {
				w.WriteHeader(http.StatusForbidden)
				_ = json.NewEncoder(w).Encode(map[string]string{"error": "Maker-Checker Violation: preparer cannot approve own journal"})
				return
			}
			_, err = targetDB.Exec(
				`UPDATE journal_entries SET status = 'Posted', approved_by = $1, approved_at = NOW() WHERE LOWER(tenant_slug) = $2 AND id = $3`,
				body.ActorName, tenantSlug, body.ID,
			)
		case "reject":
			if currentStatus == "Posted" {
				w.WriteHeader(http.StatusConflict)
				_ = json.NewEncoder(w).Encode(map[string]string{"error": "Posted journals cannot be rejected"})
				return
			}
			_, err = targetDB.Exec(
				`UPDATE journal_entries SET status = 'Rejected' WHERE LOWER(tenant_slug) = $1 AND id = $2`,
				tenantSlug, body.ID,
			)
		default:
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": "Unsupported action"})
			return
		}
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]string{"status": "success"})

	case http.MethodDelete:
		id := strings.TrimSpace(r.URL.Query().Get("id"))
		if id == "" {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		var status string
		err := targetDB.QueryRow(
			`SELECT status FROM journal_entries WHERE LOWER(tenant_slug) = $1 AND id = $2`,
			tenantSlug, id,
		).Scan(&status)
		if err != nil {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		if status == "Posted" {
			w.WriteHeader(http.StatusConflict)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": "Posted journal entries are immutable and cannot be deleted"})
			return
		}
		_, _ = targetDB.Exec(`DELETE FROM journal_items WHERE LOWER(tenant_slug) = $1 AND journal_entry_id = $2`, tenantSlug, id)
		_, _ = targetDB.Exec(`DELETE FROM journal_entries WHERE LOWER(tenant_slug) = $1 AND id = $2`, tenantSlug, id)
		_ = json.NewEncoder(w).Encode(map[string]string{"status": "success"})

	default:
		w.WriteHeader(http.StatusMethodNotAllowed)
	}
}

// HandleRecurringJournals handles GET and POST for scheduled journals (tenant-scoped)
func HandleRecurringJournals(w http.ResponseWriter, r *http.Request) {
	targetDB, tenantSlug := requireTenantDB(w, r)
	if targetDB == nil {
		return
	}
	w.Header().Set("Content-Type", "application/json")

	switch r.Method {
	case http.MethodGet:
		rows, err := targetDB.Query(
			`SELECT id, profile_name, frequency, start_date, end_date, next_run_date, status, created_at
			 FROM recurring_journals
			 WHERE LOWER(tenant_slug) = $1
			 ORDER BY created_at DESC`,
			tenantSlug,
		)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		defer rows.Close()

		journals := []RecurringJournal{}
		for rows.Next() {
			var rj RecurringJournal
			var endDate sql.NullString
			var createdAt time.Time
			if err := rows.Scan(&rj.ID, &rj.ProfileName, &rj.Frequency, &rj.StartDate, &endDate, &rj.NextRunDate, &rj.Status, &createdAt); err != nil {
				w.WriteHeader(http.StatusInternalServerError)
				return
			}
			if endDate.Valid {
				ed := endDate.String
				rj.EndDate = &ed
			}
			rj.CreatedAt = createdAt
			journals = append(journals, rj)
		}
		_ = json.NewEncoder(w).Encode(journals)

	case http.MethodPost:
		var rj RecurringJournal
		if err := json.NewDecoder(r.Body).Decode(&rj); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		if rj.ProfileName == "" || rj.Frequency == "" || rj.StartDate == "" || rj.NextRunDate == "" {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		if rj.ID == "" {
			rj.ID = "recj-" + generateUUID()[:8]
		}
		if rj.Status == "" {
			rj.Status = "Active"
		}
		var endDate string
		if rj.EndDate != nil {
			endDate = *rj.EndDate
		}

		_, err := targetDB.Exec(
			`INSERT INTO recurring_journals (id, profile_name, frequency, start_date, end_date, next_run_date, status, tenant_slug)
			 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
			rj.ID, rj.ProfileName, rj.Frequency, rj.StartDate, endDate, rj.NextRunDate, rj.Status, tenantSlug,
		)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]string{"status": "success", "id": rj.ID})

	default:
		w.WriteHeader(http.StatusMethodNotAllowed)
	}
}
