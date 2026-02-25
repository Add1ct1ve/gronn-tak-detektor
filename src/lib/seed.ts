import { getDb } from "@/lib/db";

const OSLO_AREAS = [
  {
    name: "Oslo Sentrum",
    bbox_min_x: 261483,
    bbox_min_y: 6648417,
    bbox_max_x: 263657,
    bbox_max_y: 6650229,
  },
  {
    name: "Grünerløkka",
    bbox_min_x: 263566,
    bbox_min_y: 6649233,
    bbox_max_x: 265242,
    bbox_max_y: 6651090,
  },
  {
    name: "Majorstuen",
    bbox_min_x: 260124,
    bbox_min_y: 6650048,
    bbox_max_x: 261754,
    bbox_max_y: 6651407,
  },
  {
    name: "Bjørvika",
    bbox_min_x: 262932,
    bbox_min_y: 6647783,
    bbox_max_x: 264517,
    bbox_max_y: 6648644,
  },
  {
    name: "Nydalen",
    bbox_min_x: 262343,
    bbox_min_y: 6652358,
    bbox_max_x: 263974,
    bbox_max_y: 6653717,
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
