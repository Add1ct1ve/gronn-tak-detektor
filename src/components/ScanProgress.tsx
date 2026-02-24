'use client';

import { useState, useEffect, useRef } from 'react';

interface ProgressState {
  buildingsScanned: number;
  buildingsTotal: number;
  candidatesFound: number;
  status: 'idle' | 'running' | 'completed' | 'failed' | 'cancelled';
  message?: string;
}

export default function ScanProgress() {
  const [progress, setProgress] = useState<ProgressState>({
    buildingsScanned: 0,
    buildingsTotal: 0,
    candidatesFound: 0,
    status: 'idle',
  });
  const [elapsed, setElapsed] = useState(0);
  const startTimeRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const es = new EventSource('/api/scan/status');

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.type === 'progress' || data.type === 'candidate') {
          if (!startTimeRef.current) {
            startTimeRef.current = Date.now();
            timerRef.current = setInterval(() => {
              setElapsed(Math.floor((Date.now() - startTimeRef.current!) / 1000));
            }, 1000);
          }
          setProgress({
            buildingsScanned: data.buildingsScanned ?? 0,
            buildingsTotal: data.buildingsTotal ?? 0,
            candidatesFound: data.candidatesFound ?? 0,
            status: 'running',
          });
        } else if (data.type === 'done') {
          setProgress((prev) => ({
            ...prev,
            buildingsScanned: data.buildingsScanned ?? prev.buildingsScanned,
            candidatesFound: data.candidatesFound ?? prev.candidatesFound,
            status: 'completed',
          }));
          if (timerRef.current) clearInterval(timerRef.current);
        } else if (data.type === 'error') {
          setProgress((prev) => ({
            ...prev,
            status: 'failed',
            message: data.message,
          }));
          if (timerRef.current) clearInterval(timerRef.current);
        } else if (data.type === 'cancelled') {
          setProgress((prev) => ({ ...prev, status: 'cancelled' }));
          if (timerRef.current) clearInterval(timerRef.current);
        }
      } catch {
        // ignore parse errors
      }
    };

    es.onerror = () => {
      es.close();
    };

    return () => {
      es.close();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const pct =
    progress.buildingsTotal > 0
      ? Math.round((progress.buildingsScanned / progress.buildingsTotal) * 100)
      : 0;

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const statusBadge: Record<string, { label: string; className: string }> = {
    idle: { label: 'Idle', className: 'bg-gray-100 text-gray-600' },
    running: { label: 'Running', className: 'bg-blue-100 text-blue-700' },
    completed: { label: 'Completed', className: 'bg-green-100 text-green-700' },
    failed: { label: 'Failed', className: 'bg-red-100 text-red-700' },
    cancelled: { label: 'Cancelled', className: 'bg-yellow-100 text-yellow-700' },
  };

  const badge = statusBadge[progress.status] || statusBadge.idle;

  return (
    <div className="bg-white rounded-lg shadow p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-gray-900">Scan Progress</h3>
        <span className={`text-xs font-medium px-2.5 py-0.5 rounded-full ${badge.className}`}>
          {badge.label}
        </span>
      </div>

      <div className="w-full bg-gray-200 rounded-full h-3">
        <div
          className="bg-green-600 h-3 rounded-full transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="flex justify-between text-sm text-gray-600">
        <span>
          Scanning: {progress.buildingsScanned} / {progress.buildingsTotal} buildings
        </span>
        <span>{progress.candidatesFound} candidates found</span>
      </div>

      {progress.status !== 'idle' && (
        <p className="text-xs text-gray-400">Elapsed: {formatTime(elapsed)}</p>
      )}

      {progress.message && (
        <p className="text-sm text-red-600">{progress.message}</p>
      )}
    </div>
  );
}
