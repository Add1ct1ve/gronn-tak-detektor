import Database from "better-sqlite3";
import path from "path";
import { mkdirSync } from "fs";

declare global {
  var __db: Database.Database | undefined;
}

const DB_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DB_DIR, "gronn-tak.db");

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS scan_areas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    bbox_min_x REAL NOT NULL,
    bbox_min_y REAL NOT NULL,
    bbox_max_x REAL NOT NULL,
    bbox_max_y REAL NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS buildings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    area_id INTEGER NOT NULL REFERENCES scan_areas(id),
    inspire_id TEXT NOT NULL,
    geometry_json TEXT NOT NULL,
    centroid_lat REAL NOT NULL,
    centroid_lng REAL NOT NULL,
    current_use TEXT,
    floors INTEGER,
    external_ref TEXT
  );

  CREATE TABLE IF NOT EXISTS scan_jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    area_id INTEGER NOT NULL REFERENCES scan_areas(id),
    status TEXT NOT NULL DEFAULT 'pending',
    threshold REAL NOT NULL DEFAULT 0.3,
    tile_size INTEGER NOT NULL DEFAULT 256,
    buildings_total INTEGER NOT NULL DEFAULT 0,
    buildings_scanned INTEGER NOT NULL DEFAULT 0,
    candidates_found INTEGER NOT NULL DEFAULT 0,
    started_at TEXT,
    finished_at TEXT
  );

  CREATE TABLE IF NOT EXISTS candidates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    building_id INTEGER NOT NULL REFERENCES buildings(id),
    scan_job_id INTEGER NOT NULL REFERENCES scan_jobs(id),
    ndvi_mean REAL NOT NULL,
    ndvi_max REAL NOT NULL,
    ndvi_median REAL NOT NULL,
    vegetation_coverage REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    verified_at TEXT,
    notes TEXT,
    rgb_path TEXT,
    nir_path TEXT,
    ndvi_path TEXT,
    overlay_path TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_candidates_status ON candidates(status);
  CREATE INDEX IF NOT EXISTS idx_candidates_building_id ON candidates(building_id);
  CREATE INDEX IF NOT EXISTS idx_candidates_scan_job_id ON candidates(scan_job_id);
  CREATE INDEX IF NOT EXISTS idx_buildings_area_id ON buildings(area_id);
`;

export function getDb(): Database.Database {
  if (globalThis.__db) {
    return globalThis.__db;
  }

  mkdirSync(DB_DIR, { recursive: true });

  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);

  globalThis.__db = db;
  return db;
}
