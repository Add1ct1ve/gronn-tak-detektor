import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { getDb } from "@/lib/db";
import { fetchRgbAndNir } from "@/lib/wms";
import { fetchBuildings } from "@/lib/wfs";
import { calculateNdvi } from "@/lib/ndvi";
import {
  extractRedChannel,
  extractNirChannel,
  createPolygonMask,
  generateNdviHeatmap,
  createOverlayImage,
} from "@/lib/image-processing";
import {
  padBbox,
  polygonCentroid,
  toWgs84,
  polygonBbox,
} from "@/lib/geo-utils";
import type { ScanProgressEvent } from "@/types";

interface ScannerState {
  isRunning: boolean;
  currentJobId: number | null;
  abortController: AbortController | null;
  listeners: Set<(event: ScanProgressEvent) => void>;
}

declare global {
  var __scanner: ScannerState | undefined;
}

function getState(): ScannerState {
  if (!globalThis.__scanner) {
    globalThis.__scanner = {
      isRunning: false,
      currentJobId: null,
      abortController: null,
      listeners: new Set(),
    };
  }
  return globalThis.__scanner;
}

function emitEvent(event: ScanProgressEvent): void {
  const state = getState();
  for (const listener of state.listeners) {
    listener(event);
  }
}

export function startScan(
  areaId: number,
  threshold: number = 0.3,
  tileSize: number = 256
): { jobId: number } {
  const state = getState();

  if (state.isRunning) {
    throw new Error("A scan is already running");
  }

  const db = getDb();

  const area = db
    .prepare(
      "SELECT id, name, bbox_min_x as bboxMinX, bbox_min_y as bboxMinY, bbox_max_x as bboxMaxX, bbox_max_y as bboxMaxY FROM scan_areas WHERE id = ?"
    )
    .get(areaId) as {
    id: number;
    name: string;
    bboxMinX: number;
    bboxMinY: number;
    bboxMaxX: number;
    bboxMaxY: number;
  } | null;

  if (!area) {
    throw new Error(`Scan area with id ${areaId} not found`);
  }

  const result = db
    .prepare(
      "INSERT INTO scan_jobs (area_id, status, threshold, tile_size, started_at) VALUES (?, 'running', ?, ?, datetime('now'))"
    )
    .run(areaId, threshold, tileSize);

  const jobId = Number(result.lastInsertRowid);

  state.isRunning = true;
  state.currentJobId = jobId;
  state.abortController = new AbortController();

  // Fire-and-forget — do NOT await
  scanLoop(jobId, area, threshold, tileSize);

  return { jobId };
}

async function scanLoop(
  jobId: number,
  area: {
    id: number;
    bboxMinX: number;
    bboxMinY: number;
    bboxMaxX: number;
    bboxMaxY: number;
  },
  threshold: number,
  tileSize: number
): Promise<void> {
  const state = getState();
  const db = getDb();
  let buildingsScanned = 0;
  let candidatesFound = 0;

  try {
    // Fetch buildings from WFS
    const buildings = await fetchBuildings({
      minX: area.bboxMinX,
      minY: area.bboxMinY,
      maxX: area.bboxMaxX,
      maxY: area.bboxMaxY,
    });

    // Store buildings in DB
    const insertBuilding = db.prepare(
      "INSERT INTO buildings (area_id, inspire_id, geometry_json, centroid_lat, centroid_lng, current_use, floors, external_ref) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    );

    const buildingDbIds: number[] = [];
    for (const building of buildings) {
      const centroidUtm = polygonCentroid(building.polygon);
      const [lng, lat] = toWgs84(centroidUtm[0], centroidUtm[1]);

      const row = insertBuilding.run(
        area.id,
        building.inspireId,
        JSON.stringify(building.polygon),
        lat,
        lng,
        building.currentUse ?? null,
        building.floors ?? null,
        building.externalRef ?? null
      );

      buildingDbIds.push(Number(row.lastInsertRowid));
    }

    // Update scan_job buildings_total
    db.prepare("UPDATE scan_jobs SET buildings_total = ? WHERE id = ?").run(
      buildings.length,
      jobId
    );

    emitEvent({
      type: "progress",
      jobId,
      buildingsScanned: 0,
      buildingsTotal: buildings.length,
      candidatesFound: 0,
    });

    // Process each building
    for (let i = 0; i < buildings.length; i++) {
      // Check for abort
      if (state.abortController?.signal.aborted) {
        break;
      }

      const building = buildings[i];
      const buildingDbId = buildingDbIds[i];

      try {
        // Compute padded bbox
        const buildingBbox = polygonBbox(building.polygon);
        const paddedBbox = padBbox(buildingBbox, 2);

        // Fetch RGB + NIR tiles
        const { rgb, nir } = await fetchRgbAndNir(paddedBbox, tileSize);

        // Extract channels
        const red = await extractRedChannel(rgb);
        const nirChannel = await extractNirChannel(nir);

        // Create polygon mask
        const mask = createPolygonMask(
          building.polygon,
          paddedBbox,
          tileSize,
          tileSize
        );

        // Calculate NDVI
        const ndviResult = calculateNdvi(
          red.data,
          nirChannel.data,
          mask,
          tileSize,
          tileSize,
          threshold
        );

        // Check if this is a green roof candidate
        if (ndviResult.mean > threshold) {
          // Generate visualization images
          const heatmapPng = await generateNdviHeatmap(
            ndviResult.values,
            mask,
            tileSize,
            tileSize
          );
          const overlayPng = await createOverlayImage(rgb, heatmapPng);

          // Save images to disk
          const imageDir = path.join(
            process.cwd(),
            "data",
            String(jobId),
            String(buildingDbId)
          );
          await mkdir(imageDir, { recursive: true });

          const rgbPath = path.join(imageDir, "rgb.png");
          const nirPath = path.join(imageDir, "nir.png");
          const ndviPath = path.join(imageDir, "ndvi.png");
          const overlayPath = path.join(imageDir, "overlay.png");

          await Promise.all([
            writeFile(rgbPath, rgb),
            writeFile(nirPath, nir),
            writeFile(ndviPath, heatmapPng),
            writeFile(overlayPath, overlayPng),
          ]);

          // Store relative paths in DB
          const relRgbPath = `data/${jobId}/${buildingDbId}/rgb.png`;
          const relNirPath = `data/${jobId}/${buildingDbId}/nir.png`;
          const relNdviPath = `data/${jobId}/${buildingDbId}/ndvi.png`;
          const relOverlayPath = `data/${jobId}/${buildingDbId}/overlay.png`;

          db.prepare(
            `INSERT INTO candidates (building_id, scan_job_id, ndvi_mean, ndvi_max, ndvi_median, vegetation_coverage, status, rgb_path, nir_path, ndvi_path, overlay_path)
             VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`
          ).run(
            buildingDbId,
            jobId,
            ndviResult.mean,
            ndviResult.max,
            ndviResult.median,
            ndviResult.vegetationCoverage,
            relRgbPath,
            relNirPath,
            relNdviPath,
            relOverlayPath
          );

          candidatesFound++;

          emitEvent({
            type: "candidate",
            jobId,
            buildingsScanned: buildingsScanned + 1,
            buildingsTotal: buildings.length,
            candidatesFound,
          });
        }
      } catch (err) {
        // Log per-building errors but continue scanning
        console.error(
          `Error processing building ${building.inspireId}:`,
          err
        );
      }

      buildingsScanned++;

      // Update DB and emit progress every 10 buildings
      if (buildingsScanned % 10 === 0) {
        db.prepare(
          "UPDATE scan_jobs SET buildings_scanned = ?, candidates_found = ? WHERE id = ?"
        ).run(buildingsScanned, candidatesFound, jobId);

        emitEvent({
          type: "progress",
          jobId,
          buildingsScanned,
          buildingsTotal: buildings.length,
          candidatesFound,
        });
      }
    }

    // Check if we were aborted
    if (state.abortController?.signal.aborted) {
      db.prepare(
        "UPDATE scan_jobs SET status = 'cancelled', buildings_scanned = ?, candidates_found = ?, finished_at = datetime('now') WHERE id = ?"
      ).run(buildingsScanned, candidatesFound, jobId);

      emitEvent({
        type: "cancelled",
        jobId,
        buildingsScanned,
        buildingsTotal: buildingsScanned,
        candidatesFound,
        message: "Scan was cancelled",
      });
      return;
    }

    // Completed successfully
    db.prepare(
      "UPDATE scan_jobs SET status = 'completed', buildings_scanned = ?, candidates_found = ?, finished_at = datetime('now') WHERE id = ?"
    ).run(buildingsScanned, candidatesFound, jobId);

    emitEvent({
      type: "done",
      jobId,
      buildingsScanned,
      buildingsTotal: buildingsScanned,
      candidatesFound,
    });
  } catch (err) {
    // Distinguish abort from real errors
    if (state.abortController?.signal.aborted) {
      db.prepare(
        "UPDATE scan_jobs SET status = 'cancelled', buildings_scanned = ?, candidates_found = ?, finished_at = datetime('now') WHERE id = ?"
      ).run(buildingsScanned, candidatesFound, jobId);

      emitEvent({
        type: "cancelled",
        jobId,
        buildingsScanned,
        candidatesFound,
        message: "Scan was cancelled",
      });
    } else {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`Scan job ${jobId} failed:`, err);

      db.prepare(
        "UPDATE scan_jobs SET status = 'failed', buildings_scanned = ?, candidates_found = ?, finished_at = datetime('now') WHERE id = ?"
      ).run(buildingsScanned, candidatesFound, jobId);

      emitEvent({
        type: "error",
        jobId,
        buildingsScanned,
        candidatesFound,
        message,
      });
    }
  } finally {
    const s = getState();
    s.isRunning = false;
    s.currentJobId = null;
    s.abortController = null;
  }
}

export function cancelScan(): void {
  const state = getState();
  state.abortController?.abort();
}

export function subscribeScanProgress(
  listener: (event: ScanProgressEvent) => void
): () => void {
  const state = getState();
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
  };
}

export function getScanStatus(): {
  isRunning: boolean;
  currentJobId: number | null;
} {
  const state = getState();
  return {
    isRunning: state.isRunning,
    currentJobId: state.currentJobId,
  };
}
