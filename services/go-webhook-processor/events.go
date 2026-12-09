package main

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"time"

	"framework.encore.dev/v2/errs"
	"sdk.encore.dev/v2/pubsub"
	"sdk.encore.dev/v2/storage/postgres"
)

// db holds the events and notifications. Encore provisions it and applies
// ./migrations before the service starts.
var db = postgres.NewDatabase("{{ident}}", postgres.DatabaseConfig{
	Migrations: "./migrations",
})

// WebhookEvent is a webhook received, as it is published.
type WebhookEvent struct {
	Source     string          `json:"source"`
	EventType  string          `json:"event_type"`
	Payload    json.RawMessage `json:"payload"`
	ReceivedAt time.Time       `json:"received_at"`
}

// webhooks carries each webhook received. Each of its subscriptions gets
// every message, and handles it independently of the others.
var webhooks = pubsub.NewTopic[*WebhookEvent]("{{kebab}}-webhook-received", pubsub.TopicConfig{})

// Store every event.
var _ = pubsub.NewSubscription(webhooks, "{{kebab}}-process-events", pubsub.SubscriptionConfig[*WebhookEvent]{
	Handler: func(ctx context.Context, msg pubsub.Message[*WebhookEvent]) error {
		return svc.storeEvent(ctx, msg.Data)
	},
})

// Keep the important events as notifications.
var _ = pubsub.NewSubscription(webhooks, "{{kebab}}-notify-important", pubsub.SubscriptionConfig[*WebhookEvent]{
	Handler: func(ctx context.Context, msg pubsub.Message[*WebhookEvent]) error {
		return svc.notifyImportant(ctx, msg.Data)
	},
})

// importantEvents are the event types kept as notifications.
var importantEvents = map[string]bool{
	"payment_intent.succeeded":      true,
	"payment_intent.payment_failed": true,
	"customer.subscription.deleted": true,
	"invoice.payment_failed":        true,
	"push":                          true,
	"pull_request":                  true,
	"release":                       true,
}

// storeEvent stores a webhook event.
func (s *Service) storeEvent(ctx context.Context, e *WebhookEvent) error {
	slog.InfoContext(ctx, "processing webhook", "source", e.Source, "type", e.EventType)
	_, err := s.db.Exec(ctx, `
		INSERT INTO webhook_events (source, event_type, payload, received_at)
		VALUES ($1, $2, $3, $4)
	`, e.Source, e.EventType, []byte(e.Payload), e.ReceivedAt)
	return err
}

// notifyImportant stores a webhook event as a notification, if its type is
// one of importantEvents.
func (s *Service) notifyImportant(ctx context.Context, e *WebhookEvent) error {
	if !importantEvents[e.EventType] {
		return nil
	}
	slog.InfoContext(ctx, "important webhook event", "source", e.Source, "type", e.EventType)
	_, err := s.db.Exec(ctx, `
		INSERT INTO notifications (source, event_type, payload)
		VALUES ($1, $2, $3)
	`, e.Source, e.EventType, []byte(e.Payload))
	return err
}

// StoredEvent is a webhook event as it is stored.
type StoredEvent struct {
	ID          int64           `json:"id"`
	Source      string          `json:"source"`
	EventType   string          `json:"event_type"`
	Payload     json.RawMessage `json:"payload"`
	Status      string          `json:"status"`
	ReceivedAt  time.Time       `json:"received_at"`
	ProcessedAt time.Time       `json:"processed_at"`
}

// EventsResponse lists stored events, the most recent first.
type EventsResponse struct {
	Events []StoredEvent `json:"events"`
}

// EventParams names a stored event by its id.
type EventParams struct {
	ID int64 `path:"id"`
}

// ListEvents returns the 50 most recent events.
func (s *Service) ListEvents(ctx context.Context) (*EventsResponse, error) {
	rows, err := s.db.Query(ctx, `
		SELECT id, source, event_type, payload, status, received_at, processed_at
		FROM webhook_events
		ORDER BY received_at DESC
		LIMIT 50
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	events := []StoredEvent{}
	for rows.Next() {
		var e StoredEvent
		if err := rows.Scan(&e.ID, &e.Source, &e.EventType, &e.Payload, &e.Status, &e.ReceivedAt, &e.ProcessedAt); err != nil {
			return nil, err
		}
		events = append(events, e)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return &EventsResponse{Events: events}, nil
}

// GetEvent returns a stored event.
func (s *Service) GetEvent(ctx context.Context, p *EventParams) (*StoredEvent, error) {
	var e StoredEvent
	err := s.db.QueryRow(ctx, `
		SELECT id, source, event_type, payload, status, received_at, processed_at
		FROM webhook_events
		WHERE id = $1
	`, p.ID).Scan(&e.ID, &e.Source, &e.EventType, &e.Payload, &e.Status, &e.ReceivedAt, &e.ProcessedAt)
	if errors.Is(err, postgres.ErrNoRows) {
		return nil, &errs.Error{Code: errs.NotFound, Message: "event not found"}
	} else if err != nil {
		return nil, err
	}
	return &e, nil
}

// Notification is an important event.
type Notification struct {
	ID        int64           `json:"id"`
	Source    string          `json:"source"`
	EventType string          `json:"event_type"`
	Payload   json.RawMessage `json:"payload"`
	CreatedAt time.Time       `json:"created_at"`
}

// NotificationsResponse lists notifications, the most recent first.
type NotificationsResponse struct {
	Notifications []Notification `json:"notifications"`
}

// ListNotifications returns the 50 most recent notifications.
func (s *Service) ListNotifications(ctx context.Context) (*NotificationsResponse, error) {
	rows, err := s.db.Query(ctx, `
		SELECT id, source, event_type, payload, created_at
		FROM notifications
		ORDER BY created_at DESC
		LIMIT 50
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	notifications := []Notification{}
	for rows.Next() {
		var n Notification
		if err := rows.Scan(&n.ID, &n.Source, &n.EventType, &n.Payload, &n.CreatedAt); err != nil {
			return nil, err
		}
		notifications = append(notifications, n)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return &NotificationsResponse{Notifications: notifications}, nil
}

// StatEntry is how many notifications there are of an event type.
type StatEntry struct {
	EventType string `json:"event_type"`
	Count     int64  `json:"count"`
}

// StatsResponse counts the notifications of each event type, the most
// common first.
type StatsResponse struct {
	Stats []StatEntry `json:"stats"`
}

// NotificationStats returns how many notifications there are of each event
// type.
func (s *Service) NotificationStats(ctx context.Context) (*StatsResponse, error) {
	rows, err := s.db.Query(ctx, `
		SELECT event_type, COUNT(*) AS count
		FROM notifications
		GROUP BY event_type
		ORDER BY count DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	stats := []StatEntry{}
	for rows.Next() {
		var st StatEntry
		if err := rows.Scan(&st.EventType, &st.Count); err != nil {
			return nil, err
		}
		stats = append(stats, st)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return &StatsResponse{Stats: stats}, nil
}
