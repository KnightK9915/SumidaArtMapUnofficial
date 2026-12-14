CREATE TABLE profiles (id TEXT PRIMARY KEY, code_hash TEXT NOT NULL UNIQUE, name TEXT NOT NULL, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE groups (id TEXT PRIMARY KEY, code_hash TEXT NOT NULL UNIQUE, name TEXT NOT NULL, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE memberships (group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE, profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE, joined_at INTEGER NOT NULL, PRIMARY KEY (group_id, profile_id));
--> statement-breakpoint
CREATE TABLE favorites (profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE, work_id TEXT NOT NULL, PRIMARY KEY (profile_id, work_id));
--> statement-breakpoint
CREATE TABLE rate_limits (bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX sessions_expiry ON sessions(expires_at);
