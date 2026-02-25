'use client';

import { useState, useEffect } from 'react';
import ScanProgress from '@/components/ScanProgress';
import type { ScanArea } from '@/types';

export default function ScanPage() {
  const [areas, setAreas] = useState<ScanArea[]>([]);
  const [selectedAreaId, setSelectedAreaId] = useState<number | ''>('');
  const [threshold, setThreshold] = useState(0.04);
  const [tileSize, setTileSize] = useState(256);
  const [scanning, setScanning] = useState(false);

  const [showNewArea, setShowNewArea] = useState(false);
  const [newArea, setNewArea] = useState({
    name: '',
    bboxMinX: '',
    bboxMinY: '',
    bboxMaxX: '',
    bboxMaxY: '',
  });

  useEffect(() => {
    fetch('/api/areas')
      .then((res) => res.json())
      .then((data) => {
        const list = Array.isArray(data) ? data : data.areas ?? [];
        setAreas(list);
        if (list.length > 0) setSelectedAreaId(list[0].id);
      })
      .catch(() => {});
  }, []);

  async function createArea() {
    const res = await fetch('/api/areas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newArea.name,
        bboxMinX: parseFloat(newArea.bboxMinX),
        bboxMinY: parseFloat(newArea.bboxMinY),
        bboxMaxX: parseFloat(newArea.bboxMaxX),
        bboxMaxY: parseFloat(newArea.bboxMaxY),
      }),
    });
    if (res.ok) {
      const area = await res.json();
      setAreas((prev) => [...prev, area]);
      setSelectedAreaId(area.id);
      setShowNewArea(false);
      setNewArea({ name: '', bboxMinX: '', bboxMinY: '', bboxMaxX: '', bboxMaxY: '' });
    }
  }

  async function startScan() {
    if (!selectedAreaId) return;
    setScanning(true);
    try {
      await fetch('/api/scan/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          areaId: selectedAreaId,
          threshold,
          tileSize,
        }),
      });
    } catch {
      setScanning(false);
    }
  }

  async function cancelScan() {
    await fetch('/api/scan/cancel', { method: 'POST' });
    setScanning(false);
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Scan for Green Roofs</h1>

      <div className="bg-white rounded-lg shadow p-6 space-y-5">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Scan Area</label>
          <div className="flex gap-3">
            <select
              value={selectedAreaId}
              onChange={(e) => setSelectedAreaId(e.target.value ? Number(e.target.value) : '')}
              className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="">Select an area...</option>
              {areas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.name}
                </option>
              ))}
            </select>
            <button
              onClick={() => setShowNewArea(!showNewArea)}
              className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium hover:bg-gray-50 transition-colors"
            >
              {showNewArea ? 'Cancel' : 'New Area'}
            </button>
          </div>
        </div>

        {showNewArea && (
          <div className="border border-gray-200 rounded-lg p-4 space-y-3">
            <h3 className="font-medium text-gray-900">Create New Area</h3>
            <input
              type="text"
              placeholder="Area name"
              value={newArea.name}
              onChange={(e) => setNewArea({ ...newArea, name: e.target.value })}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                placeholder="Min X (easting)"
                value={newArea.bboxMinX}
                onChange={(e) => setNewArea({ ...newArea, bboxMinX: e.target.value })}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                placeholder="Min Y (northing)"
                value={newArea.bboxMinY}
                onChange={(e) => setNewArea({ ...newArea, bboxMinY: e.target.value })}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                placeholder="Max X (easting)"
                value={newArea.bboxMaxX}
                onChange={(e) => setNewArea({ ...newArea, bboxMaxX: e.target.value })}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                placeholder="Max Y (northing)"
                value={newArea.bboxMaxY}
                onChange={(e) => setNewArea({ ...newArea, bboxMaxY: e.target.value })}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              onClick={createArea}
              disabled={!newArea.name}
              className="px-4 py-2 rounded-lg bg-green-600 text-white font-medium hover:bg-green-700 disabled:opacity-50 transition-colors"
            >
              Create Area
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-5">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Vegetation Threshold (ExG): {threshold.toFixed(3)}
            </label>
            <input
              type="range"
              min="0.01"
              max="0.15"
              step="0.005"
              value={threshold}
              onChange={(e) => setThreshold(parseFloat(e.target.value))}
              className="w-full accent-green-600"
            />
            <div className="flex justify-between text-xs text-gray-400">
              <span>0.01</span>
              <span>0.15</span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Tile Size</label>
            <select
              value={tileSize}
              onChange={(e) => setTileSize(Number(e.target.value))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            >
              <option value={128}>128 px</option>
              <option value={256}>256 px</option>
              <option value={512}>512 px</option>
            </select>
          </div>
        </div>

        <div className="flex gap-3">
          <button
            onClick={startScan}
            disabled={!selectedAreaId || scanning}
            className="px-6 py-2.5 rounded-lg bg-green-600 text-white font-semibold hover:bg-green-700 disabled:opacity-50 transition-colors"
          >
            Start Scan
          </button>
          {scanning && (
            <button
              onClick={cancelScan}
              className="px-6 py-2.5 rounded-lg bg-red-500 text-white font-semibold hover:bg-red-600 transition-colors"
            >
              Cancel Scan
            </button>
          )}
        </div>
      </div>

      <ScanProgress />
    </div>
  );
}
