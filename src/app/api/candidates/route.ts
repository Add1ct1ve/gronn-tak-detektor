import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const jobId = searchParams.get("jobId");
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, Math.min(100, parseInt(searchParams.get("limit") || "20", 10)));
    const offset = (page - 1) * limit;

    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (status) {
      conditions.push("c.status = ?");
      params.push(status);
    }
    if (jobId) {
      conditions.push("c.scan_job_id = ?");
      params.push(parseInt(jobId, 10));
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const db = getDb();

    const countRow = db
      .prepare(`SELECT COUNT(*) as total FROM candidates c ${whereClause}`)
      .get(...params) as { total: number };

    const candidates = db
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
        ${whereClause}
        ORDER BY c.id DESC
        LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset);

    return NextResponse.json({
      candidates,
      total: countRow.total,
      page,
      limit,
    });
  } catch (error) {
    console.error("Failed to fetch candidates:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
