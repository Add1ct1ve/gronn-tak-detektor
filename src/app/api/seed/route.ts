import { NextResponse } from "next/server";
import { seedAreas } from "@/lib/seed";

export async function POST() {
  try {
    const areasInserted = seedAreas();
    return NextResponse.json({ success: true, areasInserted });
  } catch (error) {
    console.error("Seed failed:", error);
    return NextResponse.json(
      { success: false, error: "Seed failed" },
      { status: 500 }
    );
  }
}
