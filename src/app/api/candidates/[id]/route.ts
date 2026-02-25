import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const db = getDb();

    const candidate = db
      .prepare(
        `SELECT
          c.id, c.building_id, c.scan_job_id,
          c.ndvi_mean, c.ndvi_max, c.ndvi_median, c.vegetation_coverage,
          c.status, c.verified_at, c.notes,
          c.rgb_path, c.nir_path, c.ndvi_path, c.overlay_path,
          b.inspire_id, b.centroid_lat, b.centroid_lng,
          b.current_use, b.floors, b.geometry_json
        FROM candidates c
        JOIN buildings b ON c.building_id = b.id
        WHERE c.id = ?`
      )
      .get(parseInt(id, 10));

    if (!candidate) {
      return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
    }

    return NextResponse.json(candidate);
  } catch (error) {
    console.error("Failed to fetch candidate:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { status, notes } = body;

    if (!status && notes === undefined) {
      return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
    }

    const db = getDb();

    const fields: string[] = [];
    const values: (string | number)[] = [];

    if (status) {
      fields.push("status = ?");
      values.push(status);
    }
    if (notes !== undefined) {
      fields.push("notes = ?");
      values.push(notes);
    }

    fields.push("verified_at = datetime('now')");
    values.push(parseInt(id, 10));

    db.prepare(`UPDATE candidates SET ${fields.join(", ")} WHERE id = ?`).run(...values);

    const updated = db
      .prepare(
        `SELECT
          c.id, c.building_id, c.scan_job_id,
          c.ndvi_mean, c.ndvi_max, c.ndvi_median, c.vegetation_coverage,
          c.status, c.verified_at, c.notes,
          c.rgb_path, c.nir_path, c.ndvi_path, c.overlay_path,
          b.inspire_id, b.centroid_lat, b.centroid_lng,
          b.current_use, b.floors, b.geometry_json
        FROM candidates c
        JOIN buildings b ON c.building_id = b.id
        WHERE c.id = ?`
      )
      .get(parseInt(id, 10));

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Failed to update candidate:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
