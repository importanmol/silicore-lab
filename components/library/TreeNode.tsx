'use client';

import React from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  Cable,
  ChevronRight,
  Cpu,
  Folder,
  FolderOpen,
  Gauge,
  Lightbulb,
  Sliders,
  Star,
  ToggleLeft,
  Zap,
} from 'lucide-react';
import type { ComponentEntry, ComponentKind, DifficultyLevel } from '@/lib/components/schema';

export const COMPONENT_DND_MIME = 'application/x-silicore-component';

export function ComponentKindIcon({
  kind,
  className = 'h-3.5 w-3.5',
}: {
  kind: ComponentKind;
  className?: string;
}) {
  switch (kind) {
    case 'ic':
      return <Cpu className={className} />;
    case 'passive':
      return <Sliders className={className} />;
    case 'led':
    case 'display':
      return <Lightbulb className={className} />;
    case 'switch':
      return <ToggleLeft className={className} />;
    case 'source':
      return <Zap className={className} />;
    case 'wire':
      return <Cable className={className} />;
    case 'tool':
      return <Gauge className={className} />;
    default:
      return <Activity className={className} />;
  }
}

const DIFFICULTY_DOT: Record<DifficultyLevel, { cls: string; label: string }> = {
  basic: { cls: 'bg-emerald-500', label: 'Basic level' },
  intermediate: { cls: 'bg-amber-500', label: 'Intermediate level' },
  advanced: { cls: 'bg-rose-500', label: 'Advanced level' },
};

export interface FolderRowProps {
  id: string;
  label: string;
  count: number;
  depth: number;
  expanded: boolean;
  focused: boolean;
  accent?: 'amber' | 'sky' | 'default';
  onToggle: (id: string) => void;
  onFocusId: (id: string) => void;
  children?: React.ReactNode;
}

export function TreeFolderNode({
  id,
  label,
  count,
  depth,
  expanded,
  focused,
  accent = 'default',
  onToggle,
  onFocusId,
  children,
}: FolderRowProps) {
  const iconColor =
    accent === 'amber'
      ? 'text-amber-500'
      : accent === 'sky'
        ? 'text-sky-500'
        : 'text-slate-500 dark:text-slate-400';

  return (
    <li role="treeitem" aria-expanded={expanded} aria-selected={focused} className="select-none">
      <button
        type="button"
        data-tree-id={id}
        tabIndex={focused ? 0 : -1}
        onClick={() => {
          onFocusId(id);
          onToggle(id);
        }}
        onFocus={() => onFocusId(id)}
        style={{ paddingLeft: `${8 + depth * 14}px` }}
        className={`flex w-full items-center gap-1.5 rounded-md py-1.5 pr-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#f97316] ${
          focused
            ? 'bg-slate-200/80 text-slate-950 dark:bg-[#1c2330] dark:text-white'
            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#171d27]'
        }`}
      >
        <motion.span
          animate={{ rotate: expanded ? 90 : 0 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="flex h-4 w-4 shrink-0 items-center justify-center text-slate-400"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </motion.span>
        {expanded ? (
          <FolderOpen className={`h-3.5 w-3.5 shrink-0 ${iconColor}`} />
        ) : (
          <Folder className={`h-3.5 w-3.5 shrink-0 ${iconColor}`} />
        )}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
          {count}
        </span>
      </button>

      {expanded && children && (
        <ul role="group" className="mt-0.5 space-y-0.5">
          {children}
        </ul>
      )}
    </li>
  );
}

export interface ComponentRowProps {
  treeId: string;
  component: ComponentEntry;
  depth: number;
  armed: boolean;
  focused: boolean;
  isFavourite: boolean;
  onArm: (component: ComponentEntry) => void;
  onToggleFavourite: (componentId: string) => void;
  onFocusId: (treeId: string) => void;
  onHoverEnter: (component: ComponentEntry, anchor: { x: number; y: number }) => void;
  onHoverLeave: () => void;
  onDragStartComponent?: (component: ComponentEntry) => void;
  onDragEndComponent?: () => void;
}

export function TreeComponentNode({
  treeId,
  component,
  depth,
  armed,
  focused,
  isFavourite,
  onArm,
  onToggleFavourite,
  onFocusId,
  onHoverEnter,
  onHoverLeave,
  onDragStartComponent,
  onDragEndComponent,
}: ComponentRowProps) {
  const diff = DIFFICULTY_DOT[component.difficulty];

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>) => {
    e.dataTransfer.setData(COMPONENT_DND_MIME, component.id);
    e.dataTransfer.setData('text/plain', component.id);
    e.dataTransfer.effectAllowed = 'copy';
    onHoverLeave();
    onDragStartComponent?.(component);
  };

  return (
    <li role="treeitem" aria-selected={armed} className="select-none">
      <div
        draggable
        data-tree-id={treeId}
        tabIndex={focused ? 0 : -1}
        onDragStart={handleDragStart}
        onDragEnd={() => onDragEndComponent?.()}
        onClick={() => {
          onFocusId(treeId);
          onArm(component);
        }}
        onFocus={(e) => {
          onFocusId(treeId);
          const rect = e.currentTarget.getBoundingClientRect();
          onHoverEnter(component, { x: rect.right, y: rect.top + rect.height / 2 });
        }}
        onBlur={() => onHoverLeave()}
        onMouseEnter={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          onHoverEnter(component, { x: rect.right, y: e.clientY });
        }}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          onHoverEnter(component, { x: rect.right, y: e.clientY });
        }}
        onMouseLeave={() => onHoverLeave()}
        style={{ paddingLeft: `${12 + depth * 14}px` }}
        className={`group flex cursor-grab items-center gap-2 rounded-md py-1.5 pr-1.5 text-xs transition-colors active:cursor-grabbing focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#f97316] ${
          armed
            ? 'bg-[#ea580c]/15 text-[#c2410c] dark:bg-[#f97316]/20 dark:text-[#fdba74]'
            : focused
              ? 'bg-slate-200/80 text-slate-950 dark:bg-[#1c2330] dark:text-white'
              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#171d27]'
        }`}
      >
        {/* Kind thumbnail swatch */}
        <span
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
            armed
              ? 'border-[#f97316]/50 bg-[#f97316]/15 text-[#ea580c] dark:text-[#fb923c]'
              : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-[#283140] dark:bg-[#0e1218] dark:text-slate-400'
          }`}
          style={
            component.visualParams?.ledColor || component.visualParams?.wireColor
              ? {
                  borderColor:
                    component.visualParams.ledColor || component.visualParams.wireColor,
                }
              : undefined
          }
        >
          <ComponentKindIcon kind={component.kind} className="h-3 w-3" />
        </span>

        {/* Part number (monospace) + one-line name */}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5">
            <span className="shrink-0 font-mono text-[11px] font-semibold tracking-tight text-slate-950 dark:text-white">
              {component.partNumber}
            </span>
            <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {component.shortName}
            </span>
          </div>
        </div>

        {/* Difficulty dot with accessible screen-reader label */}
        <span
          title={diff.label}
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${diff.cls}`}
          aria-label={diff.label}
        />

        {/* Favourite Star Toggle */}
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavourite(component.id);
          }}
          aria-label={
            isFavourite
              ? `Remove ${component.partNumber} from favourites`
              : `Add ${component.partNumber} to favourites`
          }
          title={isFavourite ? 'Remove from favourites' : 'Add to favourites'}
          className={`shrink-0 rounded p-1 transition-opacity ${
            isFavourite
              ? 'text-amber-500 opacity-100'
              : 'text-slate-400 opacity-0 hover:text-amber-500 group-hover:opacity-100 focus:opacity-100'
          }`}
        >
          <Star className={`h-3 w-3 ${isFavourite ? 'fill-amber-400' : ''}`} />
        </button>
      </div>
    </li>
  );
}
