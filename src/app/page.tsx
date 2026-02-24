'use client';

import { useState, useEffect } from 'react';
import StatsPanel from '@/components/StatsPanel';
import MapWrapper from '@/components/MapWrapper';
import type { CandidateWithBuilding } from '@/types';

export default function DashboardPage() {
  const [candidates, setCandidates] = useState<CandidateWithBuilding[]>([]);
  const [seeding, setSeeding] = useState(false);
  const [hasAreas, setHasAreas] = useState<boolean | null>(null);

  useEffect(() => {
    fetch('/api/candidates')
      .then((res) => res.json())
      .then((data) => setCandidates(data.candidates ?? data ?? []))
      .catch(() => {});

    fetch('/api/areas')
      .then((res) => res.json())
      .then((data) => {
        const areas = Array.isArray(data) ? data : data.areas ?? [];
        setHasAreas(areas.length > 0);
      })
      .catch(() => setHasAreas(false));
  }, []);

  async function handleSeed() {
    setSeeding(true);
    try {
      await fetch('/api/seed', { method: 'POST' });
      window.location.reload();
    } catch {
      setSeeding(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        {hasAreas === false && (
          <button
            onClick={handleSeed}
            disabled={seeding}
            className="px-4 py-2 rounded-lg bg-green-600 text-white font-medium hover:bg-green-700 disabled:opacity-50 transition-colors"
          >
            {seeding ? 'Seeding...' : 'Seed test data'}
          </button>
        )}
      </div>

      <StatsPanel />

      <div className="bg-white rounded-lg shadow overflow-hidden" style={{ height: '500px' }}>
        <MapWrapper candidates={candidates} />
      </div>
    </div>
  );
}
