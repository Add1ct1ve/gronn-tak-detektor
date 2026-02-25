export type { ScanArea, Building, Candidate, CandidateStatus, ScanJob, ScanJobStatus } from "./database";

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export type Coordinate = [number, number];

export interface BuildingFeature {
  id: string;
  inspireId: string;
  polygon: number[][];
  currentUse?: string;
  floors?: number;
  externalRef?: string;
  bbox: BBox;
}

export interface VegetationResult {
  values: Float32Array;
  mean: number;
  max: number;
  median: number;
  vegetationCoverage: number;
  pixelCount: number;
  vegetationPixelCount: number;
}

export interface ScanProgressEvent {
  type: "progress" | "candidate" | "done" | "error" | "cancelled";
  jobId: number;
  buildingsScanned?: number;
  buildingsTotal?: number;
  candidatesFound?: number;
  message?: string;
}

export interface CandidateWithBuilding {
  id: number;
  buildingId: number;
  scanJobId: number;
  ndviMean: number;
  ndviMax: number;
  ndviMedian: number;
  vegetationCoverage: number;
  status: "pending" | "verified" | "rejected" | "skipped";
  verifiedAt: string | null;
  notes: string | null;
  rgbPath: string | null;
  nirPath: string | null;
  ndviPath: string | null;
  overlayPath: string | null;
  inspireId: string;
  centroidLat: number;
  centroidLng: number;
  currentUse: string | null;
  floors: number | null;
  geometryJson: string;
}
