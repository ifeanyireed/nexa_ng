package main

import (
	"bufio"
	"encoding/json"
	"log"
	"net/http"
	"os"
	"service_erp/db"
	"service_erp/handlers"
	"service_erp/pkg/redis"
	"strings"
	"time"

	_ "github.com/go-sql-driver/mysql"
)

func loadEnv(filepath string) {
	file, err := os.Open(filepath)
	if err != nil {
		log.Printf("Note: .env file not found at %s, relying on environment variables", filepath)
		return
	}
	defer file.Close()

	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := scanner.Text()
		if strings.HasPrefix(line, "#") || strings.TrimSpace(line) == "" {
			continue
		}
		parts := strings.SplitN(line, "=", 2)
		if len(parts) == 2 {
			key := strings.TrimSpace(parts[0])
			value := strings.Trim(strings.TrimSpace(parts[1]), "\"")
			os.Setenv(key, value)
		}
	}
}

var redisClient *redis.Client

func main() {
	// Load environment variables
	loadEnv(".env")

	// Initialize Resilient Redis Client
	redisClient = redis.NewClient("erp")
	defer redisClient.Close()
	handlers.SetRedisClient(redisClient)

	// Initialize database connection
	database, err := db.InitDB()
	if err != nil {
		log.Printf("Warning: MySQL database initialization returned: %v (falling back to graceful handling)", err)
	} else {
		handlers.SetGormDB(database)
	}

	// Set up unified router & register all ERP routes (Finance, HR, Team Quests, CRM)
	registerRoutes()

	// Start background worker for scheduled CRM email blasts (persistent 60s ticker)
	go handlers.StartScheduledBlastWorker()

	port := os.Getenv("PORT")
	if port == "" {
		port = "8084" // Default port for service_erp
	}

	log.Printf("🚀 Unified Enterprise ERP Service listening on port %s", port)
	if err := http.ListenAndServe(":"+port, nil); err != nil {
		log.Fatalf("ERP service failed to start: %v", err)
	}
}

func registerRoute(path string, handler http.HandlerFunc) {
	http.HandleFunc(path, enableCORS(handler))
}

func registerRoutes() {
	// 1. Health check & Telemetry
	registerRoute("/healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		var redisHealth map[string]interface{}
		if redisClient != nil {
			redisHealth = redisClient.Health(r.Context())
		}
		json.NewEncoder(w).Encode(map[string]any{
			"status":    "HEALTHY",
			"service":   "service_erp",
			"modules":   []string{"finance", "hr", "quests"},
			"redis":     redisHealth,
			"timestamp": time.Now().UTC().Format(time.RFC3339),
		})
	})

	// 2. HR & Performance Appraisal Endpoints
	registerRoute("/users", handlers.HandleUsers)
	registerRoute("/users/avatar", handlers.HandleUserAvatar)
	registerRoute("/departments", handlers.HandleDepartments)
	registerRoute("/objectives", handlers.HandleObjectives)
	registerRoute("/cycles", handlers.HandleCycles)
	registerRoute("/reviews", handlers.HandleReviews)
	registerRoute("/seed", handlers.HandleSeed)
	registerRoute("/send-reset-email", handlers.HandleSendResetEmail)
	registerRoute("/send-bulk-notification", handlers.HandleSendBulkNotification)
	registerRoute("/update-password", handlers.HandleUpdatePassword)

	// Prefix aliases for /api/v1/erp/*
	registerRoute("/api/v1/erp/users", handlers.HandleUsers)
	registerRoute("/api/v1/erp/users/avatar", handlers.HandleUserAvatar)
	registerRoute("/api/v1/erp/departments", handlers.HandleDepartments)
	registerRoute("/api/v1/erp/objectives", handlers.HandleObjectives)
	registerRoute("/api/v1/erp/cycles", handlers.HandleCycles)
	registerRoute("/api/v1/erp/reviews", handlers.HandleReviews)
	registerRoute("/api/v1/erp/rbac", handlers.HandleRBAC)
	registerRoute("/rbac", handlers.HandleRBAC)

	// 3. Finance & General Ledger Endpoints
	registerRoute("/stats", handlers.HandleStats)
	registerRoute("/expenses", handlers.HandleExpenses)
	registerRoute("/invoices", handlers.HandleInvoices)
	registerRoute("/reconciliations", handlers.HandleReconciliations)
	registerRoute("/transactions", handlers.HandleTransactions)
	registerRoute("/clients", handlers.HandleClients)
	registerRoute("/accounts", handlers.HandleAccounts)
	registerRoute("/journal-entries", handlers.HandleJournalEntries)
	registerRoute("/recurring-journals", handlers.HandleRecurringJournals)
	registerRoute("/proposals", handlers.HandleProposals)
	registerRoute("/estimates", handlers.HandleEstimates)
	registerRoute("/retainers", handlers.HandleRetainers)
	registerRoute("/credit-notes", handlers.HandleCreditNotes)
	registerRoute("/orders", handlers.HandleOrders)
	registerRoute("/vendors", handlers.HandleVendors)
	registerRoute("/bills", handlers.HandleBills)
	registerRoute("/debit-notes", handlers.HandleDebitNotes)
	registerRoute("/bank-accounts", handlers.HandleBankAccounts)
	registerRoute("/bank-reconciliations", handlers.HandleBankReconciliations)
	registerRoute("/products", handlers.HandleProducts)
	registerRoute("/inventory-transactions", handlers.HandleInventoryTransactions)
	registerRoute("/payrolls", handlers.HandlePayrolls)
	registerRoute("/employee-salaries", handlers.HandleEmployeeSalaries)
	registerRoute("/statutory-remittances", handlers.HandleStatutoryRemittances)
	registerRoute("/send-email", handlers.HandleSendEmail)

	// Prefix aliases for /api/v1/finance/*
	registerRoute("/api/v1/finance/coa", handlers.HandleAccounts)
	registerRoute("/api/v1/finance/ledger", handlers.HandleJournalEntries)
	registerRoute("/api/v1/finance/invoices", handlers.HandleInvoices)
	registerRoute("/api/v1/finance/bills", handlers.HandleBills)

	// 4. Team Quests & Engagement Competition Engine
	registerRoute("/quests", handlers.HandleQuests)
	registerRoute("/quests/detail", handlers.HandleQuestDetail)
	registerRoute("/quests/teams", handlers.HandleQuestTeams)
	registerRoute("/quests/participants", handlers.HandleQuestParticipants)
	registerRoute("/quests/participants/auto-assign", handlers.HandleQuestAutoAssign)
	registerRoute("/quests/challenges", handlers.HandleQuestChallenges)
	registerRoute("/quests/concepts", handlers.HandleQuestConcepts)
	registerRoute("/quests/scoreboard", handlers.HandleQuestScoreboard)
	registerRoute("/quests/scores", handlers.HandleQuestScores)
	registerRoute("/quests/scores/audit", handlers.HandleQuestScoreAudit)
	registerRoute("/quests/announcements", handlers.HandleQuestAnnouncements)
	registerRoute("/quests/schedule", handlers.HandleQuestSchedule)
	registerRoute("/quests/prizes", handlers.HandleQuestPrizes)
	registerRoute("/quests/ws", handlers.HandleQuestWS)

	// Prefix aliases for /api/v1/quests/*
	registerRoute("/api/v1/quests", handlers.HandleQuests)
	registerRoute("/api/v1/quests/detail", handlers.HandleQuestDetail)
	registerRoute("/api/v1/quests/teams", handlers.HandleQuestTeams)
	registerRoute("/api/v1/quests/participants", handlers.HandleQuestParticipants)
	registerRoute("/api/v1/quests/ws", handlers.HandleQuestWS)
	registerRoute("/api/v1/quests/participants/auto-assign", handlers.HandleQuestAutoAssign)
	registerRoute("/api/v1/quests/challenges", handlers.HandleQuestChallenges)
	registerRoute("/api/v1/quests/concepts", handlers.HandleQuestConcepts)
	registerRoute("/api/v1/quests/scoreboard", handlers.HandleQuestScoreboard)
	registerRoute("/api/v1/quests/scores", handlers.HandleQuestScores)
	registerRoute("/api/v1/quests/scores/audit", handlers.HandleQuestScoreAudit)
	registerRoute("/api/v1/quests/announcements", handlers.HandleQuestAnnouncements)
	registerRoute("/api/v1/quests/schedule", handlers.HandleQuestSchedule)
	registerRoute("/api/v1/quests/prizes", handlers.HandleQuestPrizes)

	// 5. CRM Engine (Accounts, Leads, Deals, Activities, Lists, Subscribers, Blasts, SMTP)
	registerRoute("/crm/accounts", handlers.HandleCrmAccounts)
	registerRoute("/crm/leads", handlers.HandleCrmLeads)
	registerRoute("/crm/leads/extract", handlers.HandleCrmLeadsExtract)
	registerRoute("/crm/deals", handlers.HandleCrmDeals)
	registerRoute("/crm/activities", handlers.HandleCrmActivities)
	registerRoute("/crm/lists", handlers.HandleCrmLists)
	registerRoute("/crm/lists/subscribers", handlers.HandleCrmSubscribers)
	registerRoute("/crm/blasts", handlers.HandleCrmBlasts)
	registerRoute("/crm/cron/blasts", handlers.HandleCrmCronBlasts)
	registerRoute("/crm/unsubscribe", handlers.HandleCrmUnsubscribe)
	registerRoute("/crm/track/open", handlers.HandleCrmTrackOpen)
	registerRoute("/crm/track/click", handlers.HandleCrmTrackClick)
	registerRoute("/crm/smtp-settings", handlers.HandleCrmSmtpSettings)
	registerRoute("/crm/sender-profiles", handlers.HandleCrmSenderProfiles)
	registerRoute("/crm/calls", handlers.HandleCrmCalls)

	// Prefix aliases for /api/v1/erp/crm/*
	registerRoute("/api/v1/erp/crm/accounts", handlers.HandleCrmAccounts)
	registerRoute("/api/v1/erp/crm/leads", handlers.HandleCrmLeads)
	registerRoute("/api/v1/erp/crm/leads/extract", handlers.HandleCrmLeadsExtract)
	registerRoute("/api/v1/erp/crm/deals", handlers.HandleCrmDeals)
	registerRoute("/api/v1/erp/crm/activities", handlers.HandleCrmActivities)
	registerRoute("/api/v1/erp/crm/calls", handlers.HandleCrmCalls)
	registerRoute("/api/v1/erp/calls", handlers.HandleCrmCalls)
	registerRoute("/api/v1/erp/crm/lists", handlers.HandleCrmLists)
	registerRoute("/api/v1/erp/crm/lists/subscribers", handlers.HandleCrmSubscribers)
	registerRoute("/api/v1/erp/crm/blasts", handlers.HandleCrmBlasts)
	registerRoute("/api/v1/erp/crm/cron/blasts", handlers.HandleCrmCronBlasts)
	registerRoute("/api/v1/erp/crm/unsubscribe", handlers.HandleCrmUnsubscribe)
	registerRoute("/api/v1/erp/crm/track/open", handlers.HandleCrmTrackOpen)
	registerRoute("/api/v1/erp/crm/track/click", handlers.HandleCrmTrackClick)
	registerRoute("/api/v1/erp/crm/smtp-settings", handlers.HandleCrmSmtpSettings)
	registerRoute("/api/v1/erp/smtp-settings", handlers.HandleCrmSmtpSettings)
	registerRoute("/api/v1/erp/crm/sender-profiles", handlers.HandleCrmSenderProfiles)
	registerRoute("/api/v1/erp/sender-profiles", handlers.HandleCrmSenderProfiles)

	// 6. Omnichannel Shop Commerce Endpoints (Orders & Appointments Desk)
	registerRoute("/shop/orders", handlers.HandleShopOrders)
	registerRoute("/shop/bookings", handlers.HandleShopBookings)
	registerRoute("/api/v1/erp/shop/orders", handlers.HandleShopOrders)
	registerRoute("/api/v1/erp/shop/bookings", handlers.HandleShopBookings)

	// 7. Employee Awards & Recognition Voting Engine
	registerRoute("/awards/events", handlers.HandleAwardEvents)
	registerRoute("/awards/categories", handlers.HandleAwardCategories)
	registerRoute("/awards/nominees", handlers.HandleAwardNominees)
	registerRoute("/awards/candidates", handlers.HandleAwardStaffCandidates)
	registerRoute("/awards/vote", handlers.HandleAwardVote)
	registerRoute("/awards/turnout", handlers.HandleAwardTurnout)
	registerRoute("/awards/finalize", handlers.HandleAwardFinalize)
	registerRoute("/awards/publish", handlers.HandleAwardPublish)
	registerRoute("/awards/hall-of-fame", handlers.HandleAwardHallOfFame)

	// Prefix aliases for /api/v1/erp/awards/*
	registerRoute("/api/v1/erp/awards/events", handlers.HandleAwardEvents)
	registerRoute("/api/v1/erp/awards/categories", handlers.HandleAwardCategories)
	registerRoute("/api/v1/erp/awards/nominees", handlers.HandleAwardNominees)
	registerRoute("/api/v1/erp/awards/candidates", handlers.HandleAwardStaffCandidates)
	registerRoute("/api/v1/erp/awards/vote", handlers.HandleAwardVote)
	registerRoute("/api/v1/erp/awards/turnout", handlers.HandleAwardTurnout)
	registerRoute("/api/v1/erp/awards/finalize", handlers.HandleAwardFinalize)
	registerRoute("/api/v1/erp/awards/publish", handlers.HandleAwardPublish)
	registerRoute("/api/v1/erp/awards/hall-of-fame", handlers.HandleAwardHallOfFame)
}

func enableCORS(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Access-Control-Allow-Headers, Authorization, X-Requested-With, x-tenant-slug")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		next(w, r)
	}
}
