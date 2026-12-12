'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Crosshair,
  Moon,
  Pause,
  Play,
  Search,
  Sun,
} from 'lucide-react';
import {
  COMPONENT_REGISTRY,
  searchComponents,
  type ComponentEntry,
} from '@/lib/components/registry';
import ComponentPreviewStage from '@/components/three/ComponentPreviewStage';
import PinoutSvg from '@/components/library/PinoutSvg';
import { computeResistorBands } from '@/components/three/builders';

export default function ComponentPreviewQAPage() {
  const [selectedId, setSelectedId] = useState<string>('ic-7408');
  const [search, setSearch] = useState<string>('');
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [showPinMarkers, setShowPinMarkers] = useState<boolean>(true);
  const [resistorBands, setResistorBands] = useState<4 | 5>(4);
  const [hoveredPin, setHoveredPin] = useState<number | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  const filtered = useMemo(() => searchComponents(search), [search]);
  const activeComponent: ComponentEntry = useMemo(
    () =>
      COMPONENT_REGISTRY.find((c) => c.id === selectedId) ?? COMPONENT_REGISTRY[0],
    [selectedId]
  );

  const bands = useMemo(() => {
    if (activeComponent.modelKey !== 'resistor-axial') return null;
    return computeResistorBands(
      activeComponent.visualParams?.resistanceOhms ?? 330,
      resistorBands
    );
  }, [activeComponent, resistorBands]);

  return (
    <div className={theme === 'dark' ? 'dark h-screen w-screen' : 'h-screen w-screen'}>
      <div className="flex h-full w-full flex-col overflow-hidden bg-[#f4f6f9] text-slate-900 dark:bg-[#0d1117] dark:text-[#e8edf5]">
        {/* Top Bar */}
        <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 dark:border-[#212936] dark:bg-[#11151d]">
          <div className="flex items-center gap-3 whitespace-nowrap">
            <Link
              href="/lab"
              prefetch={false}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#ea580c] dark:text-slate-300 dark:hover:text-[#fb923c]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to DL-ADTKP Bench</span>
            </Link>
            <span className="text-slate-300 dark:text-slate-700">/</span>
            <h1 className="font-display text-lg font-bold tracking-wide text-slate-950 dark:text-white">
              3D Component Turntable QA
            </h1>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {COMPONENT_REGISTRY.length} models
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoRotate((r) => !r)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-[#f97316] dark:border-[#283140] dark:bg-[#161c26] dark:text-slate-200"
            >
              {autoRotate ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{autoRotate ? 'Pause Spin' : 'Spin'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPinMarkers((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                showPinMarkers
                  ? 'border-[#f97316] bg-[#f97316]/15 text-[#c2410c] dark:text-[#fdba74]'
                  : 'border-slate-300 bg-slate-50 text-slate-700 dark:border-[#283140] dark:bg-[#161c26] dark:text-slate-300'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>Pin Snaps</span>
            </button>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="Toggle theme"
              className="rounded-md border border-slate-300 bg-slate-50 p-1.5 text-slate-700 hover:border-[#f97316] dark:border-[#283140] dark:bg-[#161c26] dark:text-slate-200"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </header>

        {/* Main 3-Pane QA Workspace */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Left Registry Selector */}
          <aside className="flex h-48 w-full shrink-0 flex-col border-b border-slate-200 bg-white md:h-auto md:w-72 md:border-b-0 md:border-r dark:border-[#212936] dark:bg-[#10141c]">
            <div className="border-b border-slate-200 p-2.5 dark:border-[#212936]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter registry (7476, 330, BC547)…"
                  className="w-full rounded-md border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-[#f97316] focus:outline-none dark:border-[#283140] dark:bg-[#151b24] dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto lab-scroll p-1.5">
              {filtered.map((item) => {
                const active = item.id === activeComponent.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(item.id);
                      setHoveredPin(null);
                    }}
                    className={`flex w-full items-baseline justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                      active
                        ? 'bg-[#ea580c]/15 font-semibold text-[#c2410c] dark:bg-[#f97316]/20 dark:text-[#fdba74]'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#171e29]'
                    }`}
                  >
                    <span className="shrink-0 font-mono text-[11px] font-semibold">
                      {item.partNumber}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {item.shortName}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-400">
                      {item.package}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Center 3D Turntable Canvas */}
          <main className="relative min-h-[280px] flex-1">
            <ComponentPreviewStage
              component={activeComponent}
              autoRotate={autoRotate}
              showPinMarkers={showPinMarkers}
              resistorBands={resistorBands}
              hoveredPinNumber={hoveredPin}
              theme={theme}
            />

            {/* Bottom-Left Specimen Caption */}
            <div className="pointer-events-none absolute bottom-4 left-4 rounded-lg border border-slate-300/80 bg-white/95 px-3 py-2 text-xs shadow-lg dark:border-[#283140] dark:bg-[#11151d]/95">
              <div className="font-mono text-sm font-bold text-slate-950 dark:text-white">
                {activeComponent.partNumber}{' '}
                <span className="font-normal text-slate-500 dark:text-slate-400">
                  · {activeComponent.package} · {activeComponent.footprint.pinCount} pins
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                1 grid square = 2.54 mm breadboard pitch · Orange dot = Pin 1 · Green dots = Pin snaps
              </div>
            </div>
          </main>

          {/* Right Inspector: Pinout SVG + 4/5-Band Control + Specs */}
          <section className="w-full shrink-0 overflow-y-auto lab-scroll border-t border-slate-200 bg-white p-4 md:w-80 md:border-l md:border-t-0 dark:border-[#212936] dark:bg-[#10141c]">
            <div className="space-y-4 text-xs">
              <div>
                <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                  {activeComponent.name}
                </h2>
                <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
                  {activeComponent.description}
                </p>
                <p className="mt-1.5 font-hindi leading-relaxed text-slate-500 dark:text-slate-400">
                  {activeComponent.descriptionHi}
                </p>
              </div>

              {activeComponent.modelKey === 'resistor-axial' && bands && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-[#232b38] dark:bg-[#151b24]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">IEC 60062 Color Bands</span>
                    <div className="flex gap-1">
                      {([4, 5] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setResistorBands(cnt)}
                          className={`rounded px-2 py-0.5 font-mono text-[11px] ${
                            resistorBands === cnt
                              ? 'bg-[#ea580c] text-white'
                              : 'bg-slate-200 text-slate-700 dark:bg-[#232b38] dark:text-slate-300'
                          }`}
                        >
                          {cnt}-Band
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2 font-mono text-[11px]">
                    {bands.map((b, i) => (
                      <span key={i} className="inline-flex items-center gap-1">
                        <span
                          className="h-3 w-3 rounded-xs border border-black/20"
                          style={{ backgroundColor: `#${b.hex.toString(16).padStart(6, '0')}` }}
                        />
                        {b.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-[#232b38] dark:bg-[#0d1117]">
                <div className="mb-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Pinout Diagram (hover pin to highlight in 3D)
                </div>
                <PinoutSvg
                  component={activeComponent}
                  hoveredPinNumber={hoveredPin}
                  onHoverPin={setHoveredPin}
                />
              </div>

              <div className="space-y-1 border-t border-slate-200 pt-3 text-[11px] dark:border-[#232b38]">
                <div>
                  <span className="text-slate-500">Footprint: </span>
                  <span className="font-mono">
                    {activeComponent.footprint.widthPitch} × {activeComponent.footprint.rows} pitch (
                    {activeComponent.footprint.pinCount} pins)
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Placement: </span>
                  <span>{activeComponent.footprint.placementRule}</span>
                </div>
                <div>
                  <span className="text-slate-500">Builder: </span>
                  <span className="font-mono">{activeComponent.modelKey}</span>
                </div>
                <div>
                  <span className="text-slate-500">Used in: </span>
                  <span>{activeComponent.commonlyUsedIn.join(' · ')}</span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
