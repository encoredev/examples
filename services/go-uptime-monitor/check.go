package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"time"

	"sdk.encore.dev/v2/cron"
	"sdk.encore.dev/v2/pubsub"
	"sdk.encore.dev/v2/storage/postgres"
)

// checkAllJob checks every site once an hour: when it is due, Encore sends a
// POST for its Path, the CheckAll endpoint in main.go's API. Locally it
// doesn't run on its schedule: run `encore cron trigger {{kebab}}-check-all`,
// or POST the path yourself.
var checkAllJob = cron.NewJob("{{kebab}}-check-all", cron.JobConfig{
	Title: "Check all sites",
	Path:  "/{{name}}/check-all",
	Every: 1 * cron.Hour,
})

// TransitionEvent says a site went from up to down, or from down to up.
type TransitionEvent struct {
	Site Site `json:"site"`
	// Up is whether the site is up now.
	Up bool `json:"up"`
}

// transitions carries a TransitionEvent each time a check finds a site's
// status changed. The Slack notification subscribes to it.
var transitions = pubsub.NewTopic[*TransitionEvent]("{{kebab}}-transition", pubsub.TopicConfig{})

// UpResponse says whether a site is up.
type UpResponse struct {
	Up bool `json:"up"`
}

// CheckAllResponse says how many sites were checked.
type CheckAllResponse struct {
	Checked int `json:"checked"`
}

// SiteStatus is the result of a site's most recent check.
type SiteStatus struct {
	ID        int64     `json:"id"`
	Up        bool      `json:"up"`
	CheckedAt time.Time `json:"checked_at"`
}

// StatusResponse lists each site's most recent check.
type StatusResponse struct {
	Sites []SiteStatus `json:"sites"`
}

// PingParams is the URL to check: the rest of the path.
type PingParams struct {
	URL string `path:"url"`
}

// CheckSite checks a monitored site now, and records the check.
func (s *Service) CheckSite(ctx context.Context, p *SiteParams) (*UpResponse, error) {
	site, err := s.site(ctx, p.ID)
	if err != nil {
		return nil, err
	}
	up, err := s.check(ctx, site)
	if err != nil {
		return nil, err
	}
	return &UpResponse{Up: up}, nil
}

// CheckAll checks every site, up to 8 at a time. The cron job calls it
// hourly.
func (s *Service) CheckAll(ctx context.Context) (*CheckAllResponse, error) {
	sites, err := s.allSites(ctx)
	if err != nil {
		return nil, err
	}

	var (
		wg    sync.WaitGroup
		mu    sync.Mutex
		errs  []error
		limit = make(chan struct{}, 8)
	)
	for _, site := range sites {
		wg.Go(func() {
			limit <- struct{}{}
			defer func() { <-limit }()
			if _, err := s.check(ctx, site); err != nil {
				mu.Lock()
				errs = append(errs, err)
				mu.Unlock()
			}
		})
	}
	wg.Wait()
	if err := errors.Join(errs...); err != nil {
		return nil, err
	}
	slog.InfoContext(ctx, "checked all sites", "count", len(sites))
	return &CheckAllResponse{Checked: len(sites)}, nil
}

// Status returns each site's most recent check.
func (s *Service) Status(ctx context.Context) (*StatusResponse, error) {
	rows, err := s.db.Query(ctx, `
		SELECT DISTINCT ON (site_id) site_id, up, checked_at
		FROM checks
		ORDER BY site_id, checked_at DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	sites := []SiteStatus{}
	for rows.Next() {
		var st SiteStatus
		if err := rows.Scan(&st.ID, &st.Up, &st.CheckedAt); err != nil {
			return nil, err
		}
		sites = append(sites, st)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return &StatusResponse{Sites: sites}, nil
}

// Ping checks once whether any URL is up, without recording it. Without a
// scheme, it is checked over https.
func (s *Service) Ping(ctx context.Context, p *PingParams) (*UpResponse, error) {
	return &UpResponse{Up: s.ping(ctx, p.URL)}, nil
}

// ping reports whether url answers a GET without an error status. A url
// without a scheme is requested over https.
func (s *Service) ping(ctx context.Context, url string) bool {
	if !strings.HasPrefix(url, "http:") && !strings.HasPrefix(url, "https:") {
		url = "https://" + url
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return false
	}
	resp, err := s.httpClient.Do(req)
	if err != nil {
		return false
	}
	resp.Body.Close()
	return resp.StatusCode < 400
}

// check pings site, publishes a TransitionEvent if its status changed since
// the last check, and records the check.
func (s *Service) check(ctx context.Context, site Site) (up bool, err error) {
	up = s.ping(ctx, site.URL)

	// A site never checked before counts as having been up.
	wasUp := true
	err = s.db.QueryRow(ctx, `
		SELECT up FROM checks
		WHERE site_id = $1
		ORDER BY checked_at DESC
		LIMIT 1
	`, site.ID).Scan(&wasUp)
	if err != nil && !errors.Is(err, postgres.ErrNoRows) {
		return false, err
	}
	if up != wasUp {
		if _, err := transitions.Publish(ctx, &TransitionEvent{Site: site, Up: up}); err != nil {
			return false, err
		}
	}

	_, err = s.db.Exec(ctx, `
		INSERT INTO checks (site_id, up, checked_at)
		VALUES ($1, $2, NOW())
	`, site.ID, up)
	return up, err
}
