import { NextResponse } from "next/server";
import { subscribeScanProgress } from "@/lib/scanner";
import type { ScanProgressEvent } from "@/types";

export async function GET() {
  try {
    const stream = new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder();

        const unsubscribe = subscribeScanProgress((event: ScanProgressEvent) => {
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
          } catch {
            unsubscribe();
          }
        });

        // Clean up when the client disconnects
        const checkClosed = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(":\n\n")); // heartbeat comment
          } catch {
            clearInterval(checkClosed);
            unsubscribe();
          }
        }, 15000);
      },
      cancel() {
        // Stream cancelled by client — cleanup handled by error catches above
      },
    });

    return new NextResponse(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    console.error("Failed to create SSE stream:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
