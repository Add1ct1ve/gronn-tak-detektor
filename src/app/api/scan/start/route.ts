import { NextRequest, NextResponse } from "next/server";
import { startScan } from "@/lib/scanner";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { areaId, threshold, tileSize } = body;

    if (!areaId) {
      return NextResponse.json({ error: "areaId is required" }, { status: 400 });
    }

    const result = startScan(areaId, threshold, tileSize);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    if (message.toLowerCase().includes("already running")) {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    console.error("Failed to start scan:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
