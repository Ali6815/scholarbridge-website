PRAGMA foreign_keys=ON;
CREATE TABLE enquiries(id TEXT PRIMARY KEY, name TEXT NOT NULL,email TEXT NOT NULL,service TEXT NOT NULL, payload TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'received' CHECK(status IN ('received','reviewed','closed')),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE publications(id TEXT PRIMARY KEY,title TEXT NOT NULL,doi TEXT UNIQUE,status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published')));
CREATE TABLE projects(id TEXT PRIMARY KEY,title TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft');
CREATE TABLE social_accounts(platform TEXT PRIMARY KEY CHECK(platform IN ('Facebook','Instagram','TikTok','X','LinkedIn')),url TEXT,verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0,1)));
INSERT INTO social_accounts(platform) VALUES ('Facebook'),('Instagram'),('TikTok'),('X'),('LinkedIn');
CREATE TABLE social_drafts(id TEXT PRIMARY KEY,platform TEXT NOT NULL REFERENCES social_accounts(platform),body TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','approved','published','failed')),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE rate_limits(key TEXT PRIMARY KEY,hits INTEGER NOT NULL,expires INTEGER NOT NULL);
