'use client';

import { MapContainer, TileLayer, Polygon, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import proj4 from 'proj4';
import type { CandidateWithBuilding } from '@/types';

proj4.defs(
  'EPSG:25833',
  '+proj=utm +zone=33 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs'
);

const statusColors: Record<string, string> = {
  verified: '#22c55e',
  rejected: '#ef4444',
  pending: '#f59e0b',
  skipped: '#9ca3af',
};

function utmToLatLng(coords: number[][]): [number, number][] {
  return coords.map(([x, y]) => {
    const [lng, lat] = proj4('EPSG:25833', 'WGS84', [x, y]);
    return [lat, lng];
  });
}

interface MapProps {
  candidates?: CandidateWithBuilding[];
  onCandidateClick?: (id: number) => void;
  center?: [number, number];
  zoom?: number;
}

export default function Map({
  candidates = [],
  onCandidateClick,
  center = [59.913, 10.752],
  zoom = 13,
}: MapProps) {
  return (
    <MapContainer
      center={center}
      zoom={zoom}
      className="h-full w-full"
      scrollWheelZoom={true}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {candidates.map((candidate) => {
        let positions: [number, number][] = [];
        try {
          const geom = JSON.parse(candidate.geometryJson);
          positions = utmToLatLng(geom);
        } catch {
          return null;
        }

        if (positions.length === 0) return null;

        const color = statusColors[candidate.status] || '#9ca3af';

        return (
          <Polygon
            key={candidate.id}
            positions={positions}
            pathOptions={{
              color,
              fillColor: color,
              fillOpacity: 0.4,
              weight: 2,
            }}
            eventHandlers={{
              click: () => onCandidateClick?.(candidate.id),
            }}
          >
            <Popup>
              <div className="text-sm">
                <p className="font-semibold">{candidate.inspireId}</p>
                <p>NDVI Mean: {candidate.ndviMean.toFixed(2)}</p>
                <p>NDVI Max: {candidate.ndviMax.toFixed(2)}</p>
                <p>Vegetation: {(candidate.vegetationCoverage * 100).toFixed(1)}%</p>
                <p>Status: <span className="capitalize">{candidate.status}</span></p>
              </div>
            </Popup>
          </Polygon>
        );
      })}
    </MapContainer>
  );
}
