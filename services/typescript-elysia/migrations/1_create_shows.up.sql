CREATE TABLE shows (
    id TEXT PRIMARY KEY,
    remaining INTEGER NOT NULL CHECK (remaining >= 0)
);

INSERT INTO shows (id, remaining) VALUES ('matinee', 5);
