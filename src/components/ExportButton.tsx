'use client';

export default function ExportButton() {
  return (
    <div className="flex gap-3">
      <a
        href="/api/export?format=csv"
        download
        className="inline-flex items-center px-4 py-2 rounded-lg bg-green-600 text-white font-medium hover:bg-green-700 transition-colors"
      >
        Export CSV
      </a>
      <a
        href="/api/export?format=json"
        download
        className="inline-flex items-center px-4 py-2 rounded-lg bg-green-600 text-white font-medium hover:bg-green-700 transition-colors"
      >
        Export JSON
      </a>
    </div>
  );
}
