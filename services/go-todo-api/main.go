// A JSON REST API for todo items, kept in memory.
package main

import (
	"context"
	"log"
	"net/http"
	"slices"
	"strings"
	"sync"

	"framework.encore.dev/v2/api"
	"framework.encore.dev/v2/errs"
	encore "sdk.encore.dev/v2"
)

// API declares the service's endpoints. Encore reads them from here.
var API = api.Service[*Service]{
	Routes: api.Routes[*Service]{
		"GET /{{name}}/todos":         {Handle: api.NoReq((*Service).List)},
		"POST /{{name}}/todos":        {Handle: api.Handler((*Service).Create)},
		"GET /{{name}}/todos/{id}":    {Handle: api.Handler((*Service).Get)},
		"PATCH /{{name}}/todos/{id}":  {Handle: api.Handler((*Service).Update)},
		"DELETE /{{name}}/todos/{id}": {Handle: api.NoResp((*Service).Delete)},
	},
}

func main() {
	if err := encore.Run(API.Bind(newService())); err != nil {
		log.Fatal(err)
	}
}

// Service keeps the todos in memory; they are lost when the service restarts.
type Service struct {
	mu     sync.Mutex
	nextID int
	todos  map[int]Todo
}

func newService() *Service {
	return &Service{nextID: 1, todos: map[int]Todo{}}
}

// Todo is one item on the list.
type Todo struct {
	ID    int    `json:"id"`
	Title string `json:"title"`
	Done  bool   `json:"done"`
}

// ListResponse holds every todo.
type ListResponse struct {
	Todos []Todo `json:"todos"`
}

// List lists every todo, oldest first.
func (s *Service) List(ctx context.Context) (*ListResponse, error) {
	s.mu.Lock()
	todos := make([]Todo, 0, len(s.todos))
	for _, t := range s.todos {
		todos = append(todos, t)
	}
	s.mu.Unlock()

	slices.SortFunc(todos, func(a, b Todo) int { return a.ID - b.ID })
	return &ListResponse{Todos: todos}, nil
}

// CreateParams is a new todo.
type CreateParams struct {
	Title string `json:"title"`
}

// Validate rejects a missing or blank title before Create runs.
func (p *CreateParams) Validate() error {
	if strings.TrimSpace(p.Title) == "" {
		return &errs.Error{Code: errs.InvalidArgument, Message: "title is required"}
	}
	return nil
}

// CreateResponse is the new todo, answered with 201 Created.
type CreateResponse struct {
	Todo
	Status int `encore:"httpstatus" json:"-"`
}

// Create adds a todo that is not done yet.
func (s *Service) Create(ctx context.Context, p *CreateParams) (*CreateResponse, error) {
	s.mu.Lock()
	t := Todo{ID: s.nextID, Title: p.Title}
	s.todos[t.ID] = t
	s.nextID++
	s.mu.Unlock()

	return &CreateResponse{Todo: t, Status: http.StatusCreated}, nil
}

// TodoParams names a todo by its id.
type TodoParams struct {
	ID int `path:"id"`
}

// Get returns a todo.
func (s *Service) Get(ctx context.Context, p *TodoParams) (*Todo, error) {
	s.mu.Lock()
	t, ok := s.todos[p.ID]
	s.mu.Unlock()

	if !ok {
		return nil, &errs.Error{Code: errs.NotFound, Message: "no such todo"}
	}
	return &t, nil
}

// UpdateParams changes a todo. A field left out stays as it is.
type UpdateParams struct {
	ID    int     `path:"id"`
	Title *string `json:"title"`
	Done  *bool   `json:"done"`
}

// Validate rejects a blank title before Update runs.
func (p *UpdateParams) Validate() error {
	if p.Title != nil && strings.TrimSpace(*p.Title) == "" {
		return &errs.Error{Code: errs.InvalidArgument, Message: "title must not be empty"}
	}
	return nil
}

// Update changes a todo's title, whether it is done, or both, and returns
// the todo.
func (s *Service) Update(ctx context.Context, p *UpdateParams) (*Todo, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	t, ok := s.todos[p.ID]
	if !ok {
		return nil, &errs.Error{Code: errs.NotFound, Message: "no such todo"}
	}
	if p.Title != nil {
		t.Title = *p.Title
	}
	if p.Done != nil {
		t.Done = *p.Done
	}
	s.todos[p.ID] = t
	return &t, nil
}

// Delete deletes a todo.
func (s *Service) Delete(ctx context.Context, p *TodoParams) error {
	s.mu.Lock()
	_, ok := s.todos[p.ID]
	delete(s.todos, p.ID)
	s.mu.Unlock()

	if !ok {
		return &errs.Error{Code: errs.NotFound, Message: "no such todo"}
	}
	return nil
}
