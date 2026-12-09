package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"net/netip"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"

	"framework.encore.dev/v2/errs"
	"sdk.encore.dev/v2/cron"
	"sdk.encore.dev/v2/pubsub"
	"sdk.encore.dev/v2/services"
	"sdk.encore.dev/v2/storage/postgres"
)

// db holds the result of every check. Encore provisions it and applies
// ./migrations before the service starts.
var db = postgres.NewDatabase("monitor", postgres.DatabaseConfig{
	Migrations: "migrations",
})

// checkAllJob checks every site once an hour: when it is due, Encore sends a
// POST for its Path, which API in main.go routes to CheckAll. Locally it
// doesn't run on its schedule: run `encore cron trigger check-all`, or POST
// the path yourself.
var checkAllJob = cron.NewJob("check-all", cron.JobConfig{
	Title: "Check all sites",
	Path:  "/monitor/check-all",
	Every: 1 * cron.Hour,
})

// StatusChanges carries a StatusChange each time a check finds that a site
// went down or came back up. The notify service subscribes to it.
var StatusChanges = pubsub.NewTopic[*StatusChange]("status-changes", pubsub.TopicConfig{})

// StatusChange says a site went from up to down, or from down to up.
type StatusChange struct {
	Site Site `json:"site"`
	// Up is whether the site is up now.
	Up bool `json:"up"`
}

// Site is a monitored website, as the site service has it.
type Site struct {
	ID  int64  `json:"id"`
	URL string `json:"url"`
}

// siteService calls the site service, written in TypeScript.
var siteService = services.NewClient("site")

var errNoSuchSite = errors.New("no such site")

// getSites fetches the site service's path and decodes its JSON into v.
func getSites(ctx context.Context, path string, v any) error {
	resp, err := siteService.Get(ctx, path)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusNotFound {
		return errNoSuchSite
	}
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("site service: GET %s: %s", path, resp.Status)
	}
	return json.NewDecoder(resp.Body).Decode(v)
}

// pingClient gives up on a site that takes longer than this to answer, and
// connects only to public addresses: a site's URL comes from whoever calls the
// site service, so it must not reach this app's own network.
var pingClient = &http.Client{
	Timeout: 10 * time.Second,
	Transport: &http.Transport{
		DialContext: (&net.Dialer{Control: publicOnly}).DialContext,
	},
}

// cgnat is the shared address space (RFC 6598), private in practice.
var cgnat = netip.MustParsePrefix("100.64.0.0/10")

// publicOnly refuses a connection to a loopback, private, link-local or other
// non-public address. It runs after DNS resolution, for redirects too.
func publicOnly(_, address string, _ syscall.RawConn) error {
	ap, err := netip.ParseAddrPort(address)
	if err != nil {
		return err
	}
	ip := ap.Addr().Unmap()
	if !ip.IsGlobalUnicast() || ip.IsPrivate() || cgnat.Contains(ip) {
		return fmt.Errorf("%s is not a public address", ip)
	}
	return nil
}

// ping reports whether url answers a GET without an error status. A url
// without a scheme is requested over https.
func ping(ctx context.Context, url string) bool {
	if !strings.HasPrefix(url, "http:") && !strings.HasPrefix(url, "https:") {
		url = "https://" + url
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return false
	}
	resp, err := pingClient.Do(req)
	if err != nil {
		return false
	}
	resp.Body.Close()
	return resp.StatusCode < 400
}

// check pings site, records the check, and publishes a StatusChange if the
// site's status changed since its last check.
func (s *Service) check(ctx context.Context, site Site) (up bool, err error) {
	up = ping(ctx, site.URL)

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback()

	// Checks of the same site that run at once take turns from here, so each
	// sees the one before it and a change is published once.
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock($1)`, site.ID); err != nil {
		return false, err
	}

	// A site never checked before counts as having been up.
	wasUp := true
	err = tx.QueryRow(ctx, `
		SELECT up FROM checks
		WHERE site_id = $1
		ORDER BY checked_at DESC
		LIMIT 1
	`, site.ID).Scan(&wasUp)
	if err != nil && !errors.Is(err, postgres.ErrNoRows) {
		return false, err
	}

	if _, err := tx.Exec(ctx, `
		INSERT INTO checks (site_id, up, checked_at)
		VALUES ($1, $2, NOW())
	`, site.ID, up); err != nil {
		return false, err
	}
	if up != wasUp {
		if _, err := StatusChanges.Publish(ctx, &StatusChange{Site: site, Up: up}); err != nil {
			return false, err
		}
	}
	return up, tx.Commit()
}

// CheckParams names the site to check.
type CheckParams struct {
	ID int64 `path:"id"`
}

// Validate rejects a site id that can't exist before Check runs.
func (p *CheckParams) Validate() error {
	if p.ID <= 0 {
		return &errs.Error{Code: errs.InvalidArgument, Message: "the site id must be a positive number"}
	}
	return nil
}

// CheckResponse is the result of a check.
type CheckResponse struct {
	// Up is whether the site is up.
	Up bool `json:"up"`
}

// Check checks one site now.
func (s *Service) Check(ctx context.Context, p *CheckParams) (*CheckResponse, error) {
	var site Site
	err := getSites(ctx, "/site/sites/"+strconv.FormatInt(p.ID, 10), &site)
	if errors.Is(err, errNoSuchSite) {
		return nil, &errs.Error{Code: errs.NotFound, Message: "no such site"}
	}
	if err != nil {
		return nil, err
	}
	up, err := s.check(ctx, site)
	if err != nil {
		return nil, err
	}
	return &CheckResponse{Up: up}, nil
}

// CheckAllResponse says how many sites were checked.
type CheckAllResponse struct {
	// Checked is how many sites were checked.
	Checked int `json:"checked"`
}

// CheckAll checks every site, up to 8 at a time. The check-all cron job runs
// it hourly.
func (s *Service) CheckAll(ctx context.Context) (*CheckAllResponse, error) {
	var list struct {
		Sites []Site `json:"sites"`
	}
	if err := getSites(ctx, "/site/sites", &list); err != nil {
		return nil, err
	}

	var (
		wg     sync.WaitGroup
		mu     sync.Mutex
		failed []error
		limit  = make(chan struct{}, 8)
	)
	for _, site := range list.Sites {
		wg.Go(func() {
			limit <- struct{}{}
			defer func() { <-limit }()
			if _, err := s.check(ctx, site); err != nil {
				mu.Lock()
				failed = append(failed, err)
				mu.Unlock()
			}
		})
	}
	wg.Wait()
	if err := errors.Join(failed...); err != nil {
		return nil, err
	}
	slog.InfoContext(ctx, "checked all sites", "count", len(list.Sites))
	return &CheckAllResponse{Checked: len(list.Sites)}, nil
}

// SiteStatus is the result of a site's most recent check.
type SiteStatus struct {
	ID        int64     `json:"id"`
	Up        bool      `json:"up"`
	CheckedAt time.Time `json:"checked_at"`
}

// StatusResponse lists the sites' statuses.
type StatusResponse struct {
	Sites []SiteStatus `json:"sites"`
}

// Status lists the latest check of each site the site service still has.
func (s *Service) Status(ctx context.Context) (*StatusResponse, error) {
	var list struct {
		Sites []Site `json:"sites"`
	}
	if err := getSites(ctx, "/site/sites", &list); err != nil {
		return nil, err
	}
	current := make(map[int64]bool, len(list.Sites))
	for _, site := range list.Sites {
		current[site.ID] = true
	}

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
		if current[st.ID] {
			sites = append(sites, st)
		}
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return &StatusResponse{Sites: sites}, nil
}
