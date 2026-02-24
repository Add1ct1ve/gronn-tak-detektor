import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function GET() {
  try {
    const db = getDb();
    const areas = db.prepare("SELECT * FROM scan_areas ORDER BY created_at DESC").all();
    return NextResponse.json(areas);
  } catch (error) {
    console.error("Failed to fetch areas:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, bboxMinX, bboxMinY, bboxMaxX, bboxMaxY } = body;

    if (!name || bboxMinX == null || bboxMinY == null || bboxMaxX == null || bboxMaxY == null) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const db = getDb();
    const stmt = db.prepare(
      "INSERT INTO scan_areas (name, bbox_min_x, bbox_min_y, bbox_max_x, bbox_max_y) VALUES (?, ?, ?, ?, ?)"
    );
    const result = stmt.run(name, bboxMinX, bboxMinY, bboxMaxX, bboxMaxY);

    const area = db
      .prepare("SELECT * FROM scan_areas WHERE id = ?")
      .get(result.lastInsertRowid);

    return NextResponse.json(area, { status: 201 });
  } catch (error) {
    console.error("Failed to create area:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
