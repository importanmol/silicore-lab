'use client';

import dynamic from 'next/dynamic';

const DigitalLabApp = dynamic(() => import('@/components/DigitalLabApp'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[100dvh] w-screen flex-col items-center justify-center gap-3 bg-[#0a0d12] text-slate-200">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#f97316] border-t-transparent" />
      <p className="text-xs font-medium text-slate-300">Loading 3D Digital Electronics Lab…</p>
    </div>
  ),
});

export default function LabPage() {
  return <DigitalLabApp />;
}
