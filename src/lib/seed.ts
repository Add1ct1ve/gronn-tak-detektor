import { getDb } from "@/lib/db";

const OSLO_AREAS = [
  {
    name: "Oslo Sentrum",
    bbox_min_x: 597000,
    bbox_min_y: 6642000,
    bbox_max_x: 599000,
    bbox_max_y: 6644000,
  },
  {
    name: "Grünerløkka",
    bbox_min_x: 599000,
    bbox_min_y: 6643000,
    bbox_max_x: 600500,
    bbox_max_y: 6645000,
  },
  {
    name: "Majorstuen",
    bbox_min_x: 595500,
    bbox_min_y: 6643500,
    bbox_max_x: 597000,
    bbox_max_y: 6645000,
  },
  {
    name: "Bjørvika",
    bbox_min_x: 598500,
    bbox_min_y: 6641500,
    bbox_max_x: 600000,
    bbox_max_y: 6642500,
  },
  {
    name: "Nydalen",
    bbox_min_x: 597500,
    bbox_min_y: 6646000,
    bbox_max_x: 599000,
    bbox_max_y: 6647500,
  },
];

export function seedAreas(): number {
  const db = getDb();

  const { count } = db.prepare(
    "SELECT COUNT(*) as count FROM scan_areas"
  ).get() as { count: number };

  if (count > 0) {
    return 0;
  }

  const insertStmt = db.prepare(
    `INSERT INTO scan_areas (name, bbox_min_x, bbox_min_y, bbox_max_x, bbox_max_y)
     VALUES (?, ?, ?, ?, ?)`
  );

  const insertAll = db.transaction(() => {
    for (const area of OSLO_AREAS) {
      insertStmt.run(
        area.name,
        area.bbox_min_x,
        area.bbox_min_y,
        area.bbox_max_x,
        area.bbox_max_y
      );
    }
  });

  insertAll();

  return OSLO_AREAS.length;
}
