CREATE TABLE paid_orders (
    id INTEGER PRIMARY KEY,
    total_cents INTEGER NOT NULL CHECK (total_cents >= 0)
);

CREATE TABLE receipts (
    order_id INTEGER PRIMARY KEY REFERENCES paid_orders (id),
    paid_cents INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sample data for the first request.
INSERT INTO paid_orders (id, total_cents) VALUES (1001, 2499);
