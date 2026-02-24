import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readFile } from "fs/promises";
import path from "path";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") || "rgb";

    const columnMap: Record<string, string> = {
      rgb: "rgb_path",
      nir: "nir_path",
      ndvi: "ndvi_path",
      overlay: "overlay_path",
    };

    const column = columnMap[type];
    if (!column) {
      return NextResponse.json(
        { error: "Invalid type. Must be one of: rgb, nir, ndvi, overlay" },
        { status: 400 }
      );
    }

    const db = getDb();
    const candidate = db
      .prepare(`SELECT ${column} FROM candidates WHERE id = ?`)
      .get(parseInt(id, 10)) as Record<string, string | null> | null;

    if (!candidate) {
      return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
    }

    const imagePath = candidate[column];
    if (!imagePath) {
      return NextResponse.json({ error: "Image not found" }, { status: 404 });
    }

    const fullPath = path.isAbsolute(imagePath)
      ? imagePath
      : path.join(process.cwd(), imagePath);

    try {
      const buffer = await readFile(fullPath);
      return new NextResponse(buffer, {
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "public, max-age=86400",
        },
      });
    } catch {
      return NextResponse.json({ error: "Image file not found" }, { status: 404 });
    }
  } catch (error) {
    console.error("Failed to serve image:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
