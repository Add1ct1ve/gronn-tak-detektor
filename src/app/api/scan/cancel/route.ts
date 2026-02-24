import { NextResponse } from "next/server";
import { cancelScan } from "@/lib/scanner";

export async function POST() {
  try {
    await cancelScan();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to cancel scan:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
