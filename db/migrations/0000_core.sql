CREATE TABLE records (id TEXT PRIMARY KEY, kind TEXT NOT NULL, region TEXT NOT NULL, title TEXT NOT NULL, owner TEXT NOT NULL, status TEXT NOT NULL, payload TEXT NOT NULL DEFAULT '{}', version INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX records_kind_region ON records(kind,region);
--> statement-breakpoint
CREATE TABLE audit (id TEXT PRIMARY KEY, record_id TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE UNIQUE INDEX certified_rd_unique ON records(json_extract(payload, '$.rd')) WHERE kind='training' AND status='Certified';
