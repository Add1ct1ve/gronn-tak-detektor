'use client';

import { useState, useEffect } from 'react';
import VerifyCard from '@/components/VerifyCard';
import type { CandidateWithBuilding } from '@/types';

export default function VerifyPage() {
  const [candidates, setCandidates] = useState<CandidateWithBuilding[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/candidates?status=pending')
      .then((res) => res.json())
      .then((data) => {
        setCandidates(data.candidates ?? data ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  async function handleAction(action: 'verified' | 'rejected' | 'skipped') {
    const candidate = candidates[currentIndex];
    if (!candidate) return;

    await fetch(`/api/candidates/${candidate.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: action }),
    });

    setCurrentIndex((prev) => prev + 1);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-gray-500">Loading candidates...</div>
      </div>
    );
  }

  const remaining = candidates.length - currentIndex;
  const current = candidates[currentIndex];

  if (!current) {
    return (
      <div className="flex flex-col items-center justify-center py-20 space-y-3">
        <p className="text-xl font-semibold text-gray-700">No more candidates to review</p>
        <p className="text-gray-500">
          {candidates.length > 0
            ? `All ${candidates.length} candidates have been reviewed.`
            : 'Run a scan first to find green roof candidates.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Verify Candidates</h1>
        <span className="text-sm text-gray-500">
          {remaining} of {candidates.length} remaining
        </span>
      </div>

      <VerifyCard candidate={current} onAction={handleAction} />
    </div>
  );
}
