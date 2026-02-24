'use client';

import { useState, useEffect } from 'react';

interface Stats {
  totalBuildingsScanned: number;
  totalCandidates: number;
  verified: number;
  pending: number;
  avgNdvi: number;
}

export default function StatsPanel() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/stats')
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load stats');
        return res.json();
      })
      .then(setStats)
      .catch((err) => setError(err.message));
  }, []);

  if (error) {
    return (
      <div className="text-center text-gray-500 py-8">
        Could not load statistics.
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="bg-white rounded-lg shadow p-4 animate-pulse h-24" />
        ))}
      </div>
    );
  }

  const cards = [
    { label: 'Buildings Scanned', value: stats.totalBuildingsScanned, color: 'text-gray-900' },
    { label: 'Candidates Found', value: stats.totalCandidates, color: 'text-blue-600' },
    { label: 'Verified Green Roofs', value: stats.verified, color: 'text-green-600' },
    { label: 'Pending Review', value: stats.pending, color: 'text-amber-600' },
    { label: 'Avg NDVI (verified)', value: stats.avgNdvi.toFixed(2), color: 'text-green-700' },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
      {cards.map((card) => (
        <div key={card.label} className="bg-white rounded-lg shadow p-4 text-center">
          <p className="text-xs text-gray-500 uppercase tracking-wide">{card.label}</p>
          <p className={`text-2xl font-bold mt-1 ${card.color}`}>{card.value}</p>
        </div>
      ))}
    </div>
  );
}
