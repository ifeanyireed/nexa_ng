package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"

	"github.com/go-chi/chi/v5"
	chiMiddleware "github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/joho/godotenv"

	"nexa/user_subscription_service/internal/db"
	"nexa/user_subscription_service/internal/handlers"
	"nexa/user_subscription_service/internal/middleware"
	"nexa/user_subscription_service/internal/redis"
)

func main() {
	_ = godotenv.Load()

	port := os.Getenv("PORT")
	if port == "" {
		port = "8081"
	}

	database := db.InitDB()
	redisClient := redis.NewClient("users")
	defer redisClient.Close()

	authHandler := handlers.NewAuthHandler(database)
	orgHandler := handlers.NewOrgHandler(database)
	orgHandler.SetRedis(redisClient)

	subHandler := handlers.NewSubscriptionHandler(database)
	subHandler.SetRedis(redisClient)

	blogHandler := handlers.NewBlogHandler(database)
	adminSupportHandler := handlers.NewAdminSupportHandler(database)

	r := chi.NewRouter()

	// Middlewares
	r.Use(chiMiddleware.RequestID)
	r.Use(chiMiddleware.RealIP)
	r.Use(chiMiddleware.Logger)
	r.Use(chiMiddleware.Recoverer)

	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{"https://*", "http://*"},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-CSRF-Token"},
		ExposedHeaders:   []string{"Link"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	// Health & Root Probe Checks
	healthHandler := func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)

		redisHealth := redisClient.Health(r.Context())
		resp := map[string]interface{}{
			"service":  "user-subscription-service",
			"status":   "healthy",
			"port":     8081,
			"database": "neondb (postgres)",
			"redis":    redisHealth,
		}
		json.NewEncoder(w).Encode(resp)
	}
	r.Get("/", healthHandler)
	r.Head("/", healthHandler)
	r.Get("/health", healthHandler)
	r.Head("/health", healthHandler)

	// Public Routes
	r.Route("/api/v1", func(r chi.Router) {
		// Catalog of plans & CRUD Endpoints
		r.Get("/plans", subHandler.ListPlans)
		r.Route("/subscriptions", func(r chi.Router) {
			r.Get("/plans", subHandler.ListPlans)
			r.Post("/plans", subHandler.CreatePlan)
			r.Get("/plans/{id}", subHandler.GetPlan)
			r.Put("/plans/{id}", subHandler.UpdatePlan)
			r.Delete("/plans/{id}", subHandler.DeletePlan)
			r.Get("/tiers", subHandler.GetAllPlanTiers)
		})

		// Auth
		r.Route("/auth", func(r chi.Router) {
			r.Post("/register", authHandler.Register)
			r.Post("/login", authHandler.Login)
		})

		// Paystack / Stripe Billing Webhooks
		r.Post("/webhooks/paystack", subHandler.HandlePaystackWebhook)

		// Subdomain & Storefront Availability Check
		r.Get("/subdomains/check", orgHandler.CheckSubdomainAvailability)

		// Organization & Tenant Profiles (Public & Admin Discovery)
		r.Get("/organizations", orgHandler.ListAllAdminOrgs)
		r.Post("/organizations", orgHandler.CreateOrg)
		r.Get("/organizations/{orgId}", orgHandler.GetOrgDetails)
		r.Put("/organizations/{orgId}", orgHandler.UpdateOrgProfile)

		// Tenant RBAC Access Control Matrix & Subscription Direct
		r.Get("/organizations/{orgId}/rbac", orgHandler.GetTenantRBAC)
		r.Put("/organizations/{orgId}/rbac", orgHandler.SaveTenantRBAC)
		r.Get("/organizations/{orgId}/subscription", subHandler.GetSubscriptionDetails)
		r.Put("/organizations/{orgId}/subscription", subHandler.UpdateTenantSubscription)
		r.Post("/organizations/{orgId}/subscription/override", subHandler.OverrideTenantQuotas)
		r.Post("/organizations/{orgId}/subscription/usage", subHandler.CheckAndIncrementQuota)
		r.Post("/organizations/{orgId}/subscription/checkout", subHandler.InitializeCheckout)

		// CMS & Blog Engine
		r.Route("/cms/blog", func(r chi.Router) {
			r.Get("/posts", blogHandler.ListPosts)
			r.Post("/posts", blogHandler.CreateOrUpdatePost)
			r.Put("/posts", blogHandler.CreateOrUpdatePost)
			r.Get("/posts/{id}", blogHandler.GetPost)
			r.Put("/posts/{id}", blogHandler.CreateOrUpdatePost)
			r.Post("/posts/{id}/view", blogHandler.IncrementPostView)
			r.Post("/posts/view", blogHandler.IncrementPostView)
			r.Delete("/posts", blogHandler.DeletePost)
			r.Delete("/posts/{id}", blogHandler.DeletePost)

			r.Get("/categories", blogHandler.ListCategories)
			r.Post("/categories", blogHandler.CreateCategory)
			r.Delete("/categories", blogHandler.DeleteCategory)
			r.Delete("/categories/{id}", blogHandler.DeleteCategory)

			r.Get("/tags", blogHandler.ListTags)
			r.Post("/tags", blogHandler.CreateTag)
			r.Delete("/tags", blogHandler.DeleteTag)
			r.Delete("/tags/{id}", blogHandler.DeleteTag)

			r.Get("/comments", blogHandler.ListComments)
			r.Post("/comments", blogHandler.CreateComment)
			r.Put("/comments/status", blogHandler.UpdateCommentStatus)
			r.Delete("/comments/delete", blogHandler.DeleteComment)
			r.Delete("/comments/{id}", blogHandler.DeleteComment)

			r.Get("/subscribe", blogHandler.ListSubscribers)
			r.Post("/subscribe", blogHandler.CreateSubscriber)
			r.Delete("/subscribe/delete", blogHandler.DeleteSubscriber)
			r.Delete("/subscribe/{id}", blogHandler.DeleteSubscriber)
		})

		// Platform Administration & Settings
		r.Route("/admin", func(r chi.Router) {
			r.Get("/general-settings", adminSupportHandler.GetPlatformSettings)
			r.Post("/general-settings", adminSupportHandler.SavePlatformSettings)
			r.Get("/smtp-settings", adminSupportHandler.GetPlatformSmtp)
			r.Post("/smtp-settings", adminSupportHandler.SavePlatformSmtp)
		})

		// Contact Inquiries (CRM / Contact)
		r.Route("/crm/contact", func(r chi.Router) {
			r.Get("/", adminSupportHandler.ListContactInquiries)
			r.Post("/", adminSupportHandler.CreateContactInquiry)
			r.Patch("/{id}", adminSupportHandler.UpdateContactInquiry)
			r.Delete("/{id}", adminSupportHandler.DeleteContactInquiry)
		})
		r.Route("/contact", func(r chi.Router) {
			r.Get("/", adminSupportHandler.ListContactInquiries)
			r.Post("/", adminSupportHandler.CreateContactInquiry)
			r.Patch("/{id}", adminSupportHandler.UpdateContactInquiry)
			r.Delete("/{id}", adminSupportHandler.DeleteContactInquiry)
		})

		// Waitlist Leads (Landing / Compass / Admin)
		r.Route("/waitlist", func(r chi.Router) {
			r.Get("/", adminSupportHandler.ListWaitlistLeads)
			r.Post("/", adminSupportHandler.CreateWaitlistLead)
			r.Patch("/{id}", adminSupportHandler.UpdateWaitlistLead)
			r.Delete("/{id}", adminSupportHandler.DeleteWaitlistLead)
		})

		// Demo Call Bookings
		r.Route("/demo-bookings", func(r chi.Router) {
			r.Get("/", adminSupportHandler.ListDemoBookings)
			r.Post("/", adminSupportHandler.CreateDemoBooking)
			r.Get("/{id}", adminSupportHandler.GetDemoBooking)
			r.Patch("/{id}", adminSupportHandler.UpdateDemoBooking)
		})

		// Support Tickets, KB & Chat
		r.Route("/support", func(r chi.Router) {
			r.Get("/tickets", adminSupportHandler.ListSupportTickets)
			r.Post("/tickets", adminSupportHandler.CreateSupportTicket)
			r.Get("/tickets/{id}", adminSupportHandler.GetSupportTicket)
			r.Patch("/tickets/{id}", adminSupportHandler.UpdateSupportTicket)
			r.Get("/tickets/{id}/messages", adminSupportHandler.ListTicketMessages)
			r.Post("/tickets/{id}/messages", adminSupportHandler.CreateTicketMessage)

			r.Get("/kb/articles", adminSupportHandler.ListKbArticles)
			r.Post("/kb/articles", adminSupportHandler.CreateKbArticle)
			r.Get("/kb/articles/{id}", adminSupportHandler.GetKbArticle)
			r.Put("/kb/articles/{id}", adminSupportHandler.UpdateKbArticle)
			r.Delete("/kb/articles/{id}", adminSupportHandler.DeleteKbArticle)
			r.Get("/kb/categories", adminSupportHandler.ListKbCategories)
			r.Post("/kb/categories", adminSupportHandler.CreateKbCategory)

			r.Get("/chat/sessions", adminSupportHandler.ListChatSessions)
			r.Post("/chat/sessions", adminSupportHandler.CreateChatSession)
			r.Get("/chat/history", adminSupportHandler.ListChatHistory)
			r.Post("/chat/history", adminSupportHandler.CreateChatMessage)

			r.Get("/staff/status", adminSupportHandler.GetStaffStatus)
			r.Put("/staff/status", adminSupportHandler.UpdateStaffStatus)
		})

		// Protected Workspace & User Routes
		r.Group(func(r chi.Router) {
			r.Use(middleware.AuthMiddleware)

			r.Get("/auth/me", authHandler.GetMe)
			r.Get("/user/organizations", orgHandler.ListUserOrgs)
		})
	})

	addr := fmt.Sprintf(":%s", port)
	log.Printf("🚀 User & Subscription Microservice starting on port %s...", port)
	if err := http.ListenAndServe(addr, r); err != nil {
		log.Fatalf("Server failed to start: %v", err)
	}
}
