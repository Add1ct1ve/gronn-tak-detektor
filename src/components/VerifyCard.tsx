'use client';

import { useState, useEffect, useCallback } from 'react';
import type { CandidateWithBuilding } from '@/types';

interface VerifyCardProps {
  candidate: CandidateWithBuilding;
  onAction: (action: 'verified' | 'rejected' | 'skipped') => void;
}

export default function VerifyCard({ candidate, onAction }: VerifyCardProps) {
  const [imageType, setImageType] = useState<'rgb' | 'ndvi' | 'overlay'>('rgb');

  const handleAction = useCallback(
    (action: 'verified' | 'rejected' | 'skipped') => {
      onAction(action);
    },
    [onAction]
  );

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      switch (e.key.toLowerCase()) {
        case 'j':
          handleAction('verified');
          break;
        case 'n':
          handleAction('rejected');
          break;
        case 's':
          handleAction('skipped');
          break;
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleAction]);

  return (
    <div className="bg-white rounded-xl shadow-lg overflow-hidden max-w-2xl mx-auto">
      <div className="relative aspect-video bg-gray-100">
        <img
          src={`/api/candidates/${candidate.id}/image?type=${imageType}`}
          alt={`${imageType.toUpperCase()} view of ${candidate.inspireId}`}
          className="w-full h-full object-contain"
        />
      </div>

      <div className="flex border-b border-gray-200">
        {(['rgb', 'ndvi', 'overlay'] as const).map((type) => (
          <button
            key={type}
            onClick={() => setImageType(type)}
            className={`flex-1 py-2 text-sm font-medium transition-colors ${
              imageType === type
                ? 'bg-green-600 text-white'
                : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
            }`}
          >
            {type.toUpperCase()}
          </button>
        ))}
      </div>

      <div className="p-5 space-y-4">
        <div>
          <h3 className="font-semibold text-gray-900 text-lg">{candidate.inspireId}</h3>
          <div className="mt-1 text-sm text-gray-500 space-y-0.5">
            {candidate.currentUse && <p>Use: {candidate.currentUse}</p>}
            {candidate.floors && <p>Floors: {candidate.floors}</p>}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="bg-green-50 rounded-lg p-3 text-center">
            <p className="text-xs text-gray-500">NDVI Mean</p>
            <p className="text-lg font-bold text-green-700">{candidate.ndviMean.toFixed(2)}</p>
          </div>
          <div className="bg-green-50 rounded-lg p-3 text-center">
            <p className="text-xs text-gray-500">NDVI Max</p>
            <p className="text-lg font-bold text-green-700">{candidate.ndviMax.toFixed(2)}</p>
          </div>
          <div className="bg-green-50 rounded-lg p-3 text-center">
            <p className="text-xs text-gray-500">Vegetation</p>
            <p className="text-lg font-bold text-green-700">
              {(candidate.vegetationCoverage * 100).toFixed(1)}%
            </p>
          </div>
        </div>

        <div className="flex gap-3 pt-2">
          <button
            onClick={() => handleAction('verified')}
            className="flex-1 py-3 rounded-lg font-semibold text-white bg-green-600 hover:bg-green-700 transition-colors"
          >
            Verify (J)
          </button>
          <button
            onClick={() => handleAction('rejected')}
            className="flex-1 py-3 rounded-lg font-semibold text-white bg-red-500 hover:bg-red-600 transition-colors"
          >
            Reject (N)
          </button>
          <button
            onClick={() => handleAction('skipped')}
            className="flex-1 py-3 rounded-lg font-semibold text-white bg-gray-400 hover:bg-gray-500 transition-colors"
          >
            Skip (S)
          </button>
        </div>
      </div>
    </div>
  );
}
