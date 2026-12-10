package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"time"
)

// HandleBankAccounts handles GET and POST for bank accounts (tenant-scoped)
func HandleBankAccounts(w http.ResponseWriter, r *http.Request) {
	targetDB, tenantSlug := requireTenantDB(w, r)
	if targetDB == nil {
		return
	}
	w.Header().Set("Content-Type", "application/json")

	switch r.Method {
	case http.MethodGet:
		rows, err := targetDB.Query(
			`SELECT id, name, account_no, bank_name, currency, status, balance, created_at
			 FROM bank_accounts
			 WHERE LOWER(tenant_slug) = $1
			 ORDER BY name ASC`,
			tenantSlug,
		)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		defer rows.Close()

		accounts := []BankAccount{}
		for rows.Next() {
			var ba BankAccount
			var createdAt time.Time
			if err := rows.Scan(&ba.ID, &ba.Name, &ba.AccountNo, &ba.BankName, &ba.Currency, &ba.Status, &ba.Balance, &createdAt); err != nil {
				w.WriteHeader(http.StatusInternalServerError)
				return
			}
			ba.CreatedAt = createdAt
			accounts = append(accounts, ba)
		}
		_ = json.NewEncoder(w).Encode(accounts)

	case http.MethodPost:
		var ba BankAccount
		if err := json.NewDecoder(r.Body).Decode(&ba); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		if ba.Name == "" || ba.AccountNo == "" || ba.BankName == "" {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		if ba.ID == "" {
			ba.ID = "bank-" + generateUUID()[:8]
		}
		if ba.Status == "" {
			ba.Status = "Active"
		}
		if ba.Currency == "" {
			ba.Currency = "NGN"
		}

		_, err := targetDB.Exec(
			`INSERT INTO bank_accounts (id, name, account_no, bank_name, currency, status, balance, tenant_slug)
			 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
			ba.ID, ba.Name, ba.AccountNo, ba.BankName, ba.Currency, ba.Status, ba.Balance, tenantSlug,
		)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]string{"status": "success", "id": ba.ID})

	default:
		w.WriteHeader(http.StatusMethodNotAllowed)
	}
}

// HandleBankReconciliations handles bank reconciliation sessions (tenant-scoped)
func HandleBankReconciliations(w http.ResponseWriter, r *http.Request) {
	targetDB, tenantSlug := requireTenantDB(w, r)
	if targetDB == nil {
		return
	}
	w.Header().Set("Content-Type", "application/json")

	switch r.Method {
	case http.MethodGet:
		rows, err := targetDB.Query(
			`SELECT br.id, br.bank_account_id, ba.name, br.statement_date, br.ending_balance, br.reconciled_balance, br.difference, br.status, br.prepared_by, br.notes, br.created_at
			 FROM bank_reconciliations br
			 LEFT JOIN bank_accounts ba ON br.bank_account_id = ba.id AND LOWER(ba.tenant_slug) = $1
			 WHERE LOWER(br.tenant_slug) = $1
			 ORDER BY br.created_at DESC`,
			tenantSlug,
		)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		defer rows.Close()

		reconciles := []BankReconciliation{}
		for rows.Next() {
			var br BankReconciliation
			var bankAccountName sql.NullString
			var notes sql.NullString
			var createdAt time.Time
			if err := rows.Scan(&br.ID, &br.BankAccountID, &bankAccountName, &br.StatementDate, &br.EndingBalance, &br.ReconciledBalance, &br.Difference, &br.Status, &br.PreparedBy, &notes, &createdAt); err != nil {
				w.WriteHeader(http.StatusInternalServerError)
				return
			}
			br.BankAccountName = "Unknown Account"
			if bankAccountName.Valid {
				br.BankAccountName = bankAccountName.String
			}
			if notes.Valid {
				br.Notes = &notes.String
			}
			br.CreatedAt = createdAt
			reconciles = append(reconciles, br)
		}
		_ = json.NewEncoder(w).Encode(reconciles)

	case http.MethodPost:
		var br BankReconciliation
		if err := json.NewDecoder(r.Body).Decode(&br); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		if br.BankAccountID == "" || br.StatementDate == "" || br.PreparedBy == "" {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		if br.ID == "" {
			br.ID = "brec-" + generateUUID()[:8]
		}
		if br.Status == "" {
			br.Status = "In Progress"
		}
		br.Difference = br.EndingBalance - br.ReconciledBalance

		var notes string
		if br.Notes != nil {
			notes = *br.Notes
		}

		_, err := targetDB.Exec(
			`INSERT INTO bank_reconciliations (id, bank_account_id, statement_date, ending_balance, reconciled_balance, difference, status, prepared_by, notes, tenant_slug)
			 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
			br.ID, br.BankAccountID, br.StatementDate, br.EndingBalance, br.ReconciledBalance, br.Difference, br.Status, br.PreparedBy, notes, tenantSlug,
		)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]string{"status": "success", "id": br.ID})

	default:
		w.WriteHeader(http.StatusMethodNotAllowed)
	}
}
