import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function GET() {
  try {
    const db = getDb();

    const totalBuildingsScanned = (
      db.prepare("SELECT COALESCE(SUM(buildings_scanned), 0) as val FROM scan_jobs").get() as {
        val: number;
      }
    ).val;

    const totalCandidates = (
      db.prepare("SELECT COUNT(*) as val FROM candidates").get() as { val: number }
    ).val;

    const verified = (
      db.prepare("SELECT COUNT(*) as val FROM candidates WHERE status = 'verified'").get() as {
        val: number;
      }
    ).val;

    const rejected = (
      db.prepare("SELECT COUNT(*) as val FROM candidates WHERE status = 'rejected'").get() as {
        val: number;
      }
    ).val;

    const pending = (
      db.prepare("SELECT COUNT(*) as val FROM candidates WHERE status = 'pending'").get() as {
        val: number;
      }
    ).val;

    const areasScanned = (
      db
        .prepare(
          "SELECT COUNT(DISTINCT area_id) as val FROM scan_jobs WHERE status = 'completed'"
        )
        .get() as { val: number }
    ).val;

    const avgNdvi = (
      db
        .prepare(
          "SELECT AVG(ndvi_mean) as val FROM candidates WHERE status = 'verified'"
        )
        .get() as { val: number | null }
    ).val;

    return NextResponse.json({
      totalBuildingsScanned,
      totalCandidates,
      verified,
      rejected,
      pending,
      areasScanned,
      avgNdvi: avgNdvi ?? 0,
    });
  } catch (error) {
    console.error("Failed to fetch stats:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
