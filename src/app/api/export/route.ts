import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

interface ExportRow {
  inspire_id: string;
  centroid_lat: number;
  centroid_lng: number;
  ndvi_mean: number;
  ndvi_max: number;
  vegetation_coverage: number;
  verified_at: string | null;
  notes: string | null;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") || "json";

    const db = getDb();
    const rows = db
      .prepare(
        `SELECT
          b.inspire_id, b.centroid_lat, b.centroid_lng,
          c.ndvi_mean, c.ndvi_max, c.vegetation_coverage,
          c.verified_at, c.notes
        FROM candidates c
        JOIN buildings b ON c.building_id = b.id
        WHERE c.status = 'verified'
        ORDER BY c.id`
      )
      .all() as ExportRow[];

    if (format === "csv") {
      const headers = [
        "inspireId",
        "lat",
        "lng",
        "ndviMean",
        "ndviMax",
        "vegetationCoverage",
        "verifiedAt",
        "notes",
      ];

      const csvLines = [headers.join(",")];
      for (const row of rows) {
        const notes = row.notes ? `"${row.notes.replace(/"/g, '""')}"` : "";
        csvLines.push(
          [
            row.inspire_id,
            row.centroid_lat,
            row.centroid_lng,
            row.ndvi_mean,
            row.ndvi_max,
            row.vegetation_coverage,
            row.verified_at || "",
            notes,
          ].join(",")
        );
      }

      return new NextResponse(csvLines.join("\n"), {
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": "attachment; filename=green-roof-candidates.csv",
        },
      });
    }

    return NextResponse.json(rows, {
      headers: {
        "Content-Disposition": "attachment; filename=green-roof-candidates.json",
      },
    });
  } catch (error) {
    console.error("Failed to export data:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
