export interface ScanArea {
  id: number;
  name: string;
  bboxMinX: number;
  bboxMinY: number;
  bboxMaxX: number;
  bboxMaxY: number;
  createdAt: string;
}

export interface Building {
  id: number;
  areaId: number;
  inspireId: string;
  geometryJson: string;
  centroidLat: number;
  centroidLng: number;
  currentUse: string | null;
  floors: number | null;
  externalRef: string | null;
}

export type CandidateStatus = "pending" | "verified" | "rejected" | "skipped";

export interface Candidate {
  id: number;
  buildingId: number;
  scanJobId: number;
  ndviMean: number;
  ndviMax: number;
  ndviMedian: number;
  vegetationCoverage: number;
  status: CandidateStatus;
  verifiedAt: string | null;
  notes: string | null;
  rgbPath: string | null;
  nirPath: string | null;
  ndviPath: string | null;
  overlayPath: string | null;
}

export type ScanJobStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export interface ScanJob {
  id: number;
  areaId: number;
  status: ScanJobStatus;
  threshold: number;
  tileSize: number;
  buildingsTotal: number;
  buildingsScanned: number;
  candidatesFound: number;
  startedAt: string | null;
  finishedAt: string | null;
}
