package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"framework.encore.dev/v2/errs"
	"sdk.encore.dev/v2/storage/postgres"
	"sdk.encore.dev/v2/storage/postgres/sqlerr"
)

// db holds the monitored sites and the result of every check. Encore
// provisions it and applies ./migrations before the service starts.
var db = postgres.NewDatabase("{{ident}}", postgres.DatabaseConfig{
	Migrations: "migrations",
})

// maxSites caps how many sites can be monitored, to limit abuse.
const maxSites = 20

// Site is a monitored website.
type Site struct {
	ID int64 `json:"id"`
	// URL is the site's address. Without a scheme, it is checked over https.
	URL string `json:"url"`
}

// SitesResponse lists the monitored sites.
type SitesResponse struct {
	Sites []Site `json:"sites"`
}

// AddSiteParams is the site to monitor.
type AddSiteParams struct {
	// URL is the site's address, such as "encore.dev". Without a scheme, it
	// is checked over https.
	URL string `json:"url"`
}

// SiteParams names a site by its id.
type SiteParams struct {
	ID int64 `path:"id"`
}

// ListSites lists the monitored sites.
func (s *Service) ListSites(ctx context.Context) (*SitesResponse, error) {
	sites, err := s.allSites(ctx)
	if err != nil {
		return nil, err
	}
	return &SitesResponse{Sites: sites}, nil
}

// AddSite starts monitoring a site, and checks it right away.
func (s *Service) AddSite(ctx context.Context, p *AddSiteParams) (*AddSiteResponse, error) {
	site := Site{URL: strings.TrimSpace(p.URL)}
	if site.URL == "" {
		return nil, &errs.Error{Code: errs.InvalidArgument, Message: `the body must be JSON like {"url": "example.com"}`}
	}

	var count int
	if err := s.db.QueryRow(ctx, "SELECT count(*) FROM sites").Scan(&count); err != nil {
		return nil, err
	}
	if count >= maxSites {
		return nil, &errs.Error{Code: errs.ResourceExhausted, Message: "too many sites: at most 20 can be monitored"}
	}

	err := s.db.QueryRow(ctx, "INSERT INTO sites (url) VALUES ($1) RETURNING id", site.URL).Scan(&site.ID)
	if postgres.ErrCode(err) == sqlerr.UniqueViolation {
		return nil, &errs.Error{Code: errs.AlreadyExists, Message: "the site is already being monitored"}
	} else if err != nil {
		return nil, err
	}

	// Check the new site right away, without making the caller wait for it.
	go func() {
		ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), time.Minute)
		defer cancel()
		if _, err := s.check(ctx, site); err != nil {
			slog.ErrorContext(ctx, "checking a new site", "site", site.URL, "err", err)
		}
	}()

	return &AddSiteResponse{Site: site, Status: http.StatusCreated}, nil
}

// AddSiteResponse is the added site, answered with 201 Created.
type AddSiteResponse struct {
	Site
	Status int `encore:"httpstatus" json:"-"`
}

// GetSite returns a monitored site.
func (s *Service) GetSite(ctx context.Context, p *SiteParams) (*Site, error) {
	site, err := s.site(ctx, p.ID)
	if err != nil {
		return nil, err
	}
	return &site, nil
}

// DeleteSite stops monitoring a site, and deletes its checks.
func (s *Service) DeleteSite(ctx context.Context, p *SiteParams) error {
	// Its checks are deleted with it (ON DELETE CASCADE).
	res, err := s.db.Exec(ctx, "DELETE FROM sites WHERE id = $1", p.ID)
	if err != nil {
		return err
	}
	if res.RowsAffected() == 0 {
		return &errs.Error{Code: errs.NotFound, Message: "no such site"}
	}
	return nil
}

// site loads the site with the given id.
func (s *Service) site(ctx context.Context, id int64) (Site, error) {
	site := Site{ID: id}
	err := s.db.QueryRow(ctx, "SELECT url FROM sites WHERE id = $1", id).Scan(&site.URL)
	if errors.Is(err, postgres.ErrNoRows) {
		return site, &errs.Error{Code: errs.NotFound, Message: "no such site"}
	}
	return site, err
}

func (s *Service) allSites(ctx context.Context) ([]Site, error) {
	rows, err := s.db.Query(ctx, "SELECT id, url FROM sites ORDER BY id")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	sites := []Site{}
	for rows.Next() {
		var site Site
		if err := rows.Scan(&site.ID, &site.URL); err != nil {
			return nil, err
		}
		sites = append(sites, site)
	}
	return sites, rows.Err()
}
