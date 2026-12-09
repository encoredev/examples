// A URL shortener: it gives each URL a random short id and stores both in a
// Postgres database.
package main

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
	"log"
	"net/http"
	"net/url"

	"framework.encore.dev/v2/api"
	"framework.encore.dev/v2/errs"
	encore "sdk.encore.dev/v2"
	"sdk.encore.dev/v2/storage/postgres"
)

// db stores the shortened URLs. Encore provisions it and applies the
// migrations in ./migrations before the service starts.
var db = postgres.NewDatabase("{{ident}}", postgres.DatabaseConfig{
	Migrations: "migrations",
})

// API declares the service's endpoints. Encore reads them from here.
var API = api.Service[*Service]{
	Routes: api.Routes[*Service]{
		"POST /{{name}}/url":     {Handle: api.Handler((*Service).Shorten)},
		"GET /{{name}}/url/{id}": {Handle: api.Handler((*Service).Get)},
		"GET /{{name}}/url":      {Handle: api.NoReq((*Service).List)},
	},
}

func main() {
	// Serve until Encore shuts the service down, tracing each request. On
	// shutdown, the requests in flight finish before Encore closes the database.
	if err := encore.Run(API.Bind(newService())); err != nil {
		log.Fatal(err)
	}
}

// Service shortens URLs and looks them up again.
type Service struct {
	db postgres.DatabaseRef
}

func newService() *Service {
	return &Service{db: db.Write()}
}

// URL is a shortened URL.
type URL struct {
	ID  string `json:"id"`  // the short id
	URL string `json:"url"` // the complete URL, in long form
}

// ShortenParams is the URL to shorten.
type ShortenParams struct {
	URL string `json:"url"`
}

// Validate accepts only an absolute http or https URL.
func (p *ShortenParams) Validate() error {
	u, err := url.ParseRequestURI(p.URL)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return &errs.Error{Code: errs.InvalidArgument, Message: "url must be an absolute http or https URL"}
	}
	return nil
}

// ShortenResponse is the shortened URL, answered with 201 Created.
type ShortenResponse struct {
	URL
	Status int `encore:"httpstatus" json:"-"`
}

// Shorten stores a URL under a new random short id.
func (s *Service) Shorten(ctx context.Context, p *ShortenParams) (*ShortenResponse, error) {
	id, err := generateID()
	if err != nil {
		return nil, fmt.Errorf("generating an id: %w", err)
	}
	if _, err := s.db.Exec(ctx, `
		INSERT INTO url (id, original_url)
		VALUES ($1, $2)
	`, id, p.URL); err != nil {
		return nil, fmt.Errorf("storing the url: %w", err)
	}
	return &ShortenResponse{URL: URL{ID: id, URL: p.URL}, Status: http.StatusCreated}, nil
}

// generateID generates a random short id: 6 random bytes, base64url-encoded
// into 8 characters.
func generateID() (string, error) {
	var data [6]byte
	if _, err := rand.Read(data[:]); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(data[:]), nil
}

// GetParams names a shortened URL by its short id.
type GetParams struct {
	ID string `path:"id"`
}

// Get returns the URL a short id stands for.
func (s *Service) Get(ctx context.Context, p *GetParams) (*URL, error) {
	u := &URL{ID: p.ID}
	err := s.db.QueryRow(ctx, `
		SELECT original_url FROM url
		WHERE id = $1
	`, u.ID).Scan(&u.URL)
	if errors.Is(err, postgres.ErrNoRows) {
		return nil, &errs.Error{Code: errs.NotFound, Message: "no url with that id"}
	} else if err != nil {
		return nil, fmt.Errorf("reading the url: %w", err)
	}
	return u, nil
}

// ListResponse holds every shortened URL.
type ListResponse struct {
	URLs []URL `json:"urls"`
}

// List returns every shortened URL, ordered by id.
func (s *Service) List(ctx context.Context) (*ListResponse, error) {
	rows, err := s.db.Query(ctx, `
		SELECT id, original_url FROM url
		ORDER BY id
	`)
	if err != nil {
		return nil, fmt.Errorf("listing the urls: %w", err)
	}
	defer rows.Close()

	urls := []URL{}
	for rows.Next() {
		var u URL
		if err := rows.Scan(&u.ID, &u.URL); err != nil {
			return nil, fmt.Errorf("listing the urls: %w", err)
		}
		urls = append(urls, u)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("listing the urls: %w", err)
	}
	return &ListResponse{URLs: urls}, nil
}
