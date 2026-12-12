'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Box,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react';
import {
  COMPONENT_BY_ID,
  COMPONENT_REGISTRY,
  COMPONENTS_BY_CATEGORY,
  countFolderItems,
  LIBRARY_FOLDERS,
  searchComponents,
  type ComponentEntry,
  type LibraryFolder,
} from '@/lib/components/registry';
import { TreeComponentNode, TreeFolderNode } from './TreeNode';

const FAV_STORAGE_KEY = 'silicore-lib-favourites-v1';
const RECENT_STORAGE_KEY = 'silicore-lib-recent-v1';

export interface ComponentLibraryProps {
  open: boolean;
  onToggleOpen: () => void;
  armedComponentId: string | null;
  uiTheme: 'dark' | 'light';
  onToggleUiTheme: () => void;
  onArmComponent: (component: ComponentEntry) => void;
  onHoverComponent: (
    component: ComponentEntry | null,
    anchor: { x: number; y: number } | null
  ) => void;
  onStartDragComponent?: (component: ComponentEntry) => void;
  onEndDragComponent?: () => void;
}

interface FlatTreeEntry {
  treeId: string;
  isFolder: boolean;
  parentFolderId: string | null;
  component?: ComponentEntry;
}

export default function ComponentLibrary({
  open,
  onToggleOpen,
  armedComponentId,
  uiTheme,
  onToggleUiTheme,
  onArmComponent,
  onHoverComponent,
  onStartDragComponent,
  onEndDragComponent,
}: ComponentLibraryProps) {
  const [query, setQuery] = useState('');
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    () => new Set(['folder-ics', 'folder-logic-gates', 'folder-passive'])
  );
  const [favourites, setFavourites] = useState<string[]>(['ic-7400', 'ic-7408', 'ic-7432', 'ic-7404']);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [focusedTreeId, setFocusedTreeId] = useState<string>('folder-ics');

  // Mobile bottom sheet drag state
  const [mobileExpanded, setMobileExpanded] = useState<boolean>(false);
  const dragStartYRef = useRef<number | null>(null);
  const treeRef = useRef<HTMLUListElement | null>(null);

  // Hydrate favourites & recently used from localStorage
  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      try {
        const favRaw = localStorage.getItem(FAV_STORAGE_KEY);
        if (favRaw) {
          const parsed = JSON.parse(favRaw);
          if (Array.isArray(parsed)) setFavourites(parsed.filter((id) => COMPONENT_BY_ID.has(id)));
        }
        const recRaw = localStorage.getItem(RECENT_STORAGE_KEY);
        if (recRaw) {
          const parsed = JSON.parse(recRaw);
          if (Array.isArray(parsed)) setRecentIds(parsed.filter((id) => COMPONENT_BY_ID.has(id)));
        }
      } catch {
        // ignore storage issues
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const toggleFavourite = useCallback((componentId: string) => {
    setFavourites((prev) => {
      const next = prev.includes(componentId)
        ? prev.filter((id) => id !== componentId)
        : [componentId, ...prev];
      try {
        localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleArmWithRecent = useCallback(
    (component: ComponentEntry) => {
      onArmComponent(component);
      setRecentIds((prev) => {
        const next = [component.id, ...prev.filter((id) => id !== component.id)].slice(0, 10);
        try {
          localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [onArmComponent]
  );

  // Fuzzy match set
  const trimmedQuery = query.trim();
  const matchedList = useMemo(() => searchComponents(trimmedQuery), [trimmedQuery]);
  const matchedIds = useMemo(
    () => (trimmedQuery ? new Set(matchedList.map((c) => c.id)) : undefined),
    [matchedList, trimmedQuery]
  );

  const toggleFolder = useCallback((folderId: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  }, []);

  const isFolderExpanded = useCallback(
    (folderId: string) => {
      // When searching, auto-expand all matching folders
      if (trimmedQuery) return true;
      return expandedFolders.has(folderId);
    },
    [expandedFolders, trimmedQuery]
  );

  const favComponents = useMemo(
    () =>
      favourites
        .map((id) => COMPONENT_BY_ID.get(id))
        .filter((c): c is ComponentEntry => Boolean(c && (!matchedIds || matchedIds.has(c.id)))),
    [favourites, matchedIds]
  );

  const recentComponents = useMemo(
    () =>
      recentIds
        .map((id) => COMPONENT_BY_ID.get(id))
        .filter((c): c is ComponentEntry => Boolean(c && (!matchedIds || matchedIds.has(c.id)))),
    [recentIds, matchedIds]
  );

  // Build flattened list of currently visible tree rows for ARIA keyboard arrow navigation
  const visibleFlatNodes = useMemo<FlatTreeEntry[]>(() => {
    const out: FlatTreeEntry[] = [];

    if (favComponents.length > 0) {
      out.push({ treeId: 'folder-favourites', isFolder: true, parentFolderId: null });
      if (isFolderExpanded('folder-favourites')) {
        for (const c of favComponents) {
          out.push({
            treeId: `fav:${c.id}`,
            isFolder: false,
            parentFolderId: 'folder-favourites',
            component: c,
          });
        }
      }
    }

    if (recentComponents.length > 0) {
      out.push({ treeId: 'folder-recent', isFolder: true, parentFolderId: null });
      if (isFolderExpanded('folder-recent')) {
        for (const c of recentComponents) {
          out.push({
            treeId: `rec:${c.id}`,
            isFolder: false,
            parentFolderId: 'folder-recent',
            component: c,
          });
        }
      }
    }

    const walk = (folder: LibraryFolder, parentId: string | null) => {
      const count = countFolderItems(folder, matchedIds);
      if (trimmedQuery && count === 0) return;
      out.push({ treeId: folder.id, isFolder: true, parentFolderId: parentId });
      if (!isFolderExpanded(folder.id)) return;

      if (folder.children) {
        for (const child of folder.children) {
          walk(child, folder.id);
        }
      }
      if (folder.categoryId) {
        const items = (COMPONENTS_BY_CATEGORY.get(folder.categoryId) ?? []).filter(
          (i) => !matchedIds || matchedIds.has(i.id)
        );
        for (const c of items) {
          out.push({
            treeId: `item:${c.id}`,
            isFolder: false,
            parentFolderId: folder.id,
            component: c,
          });
        }
      }
    };

    for (const rootFolder of LIBRARY_FOLDERS) {
      walk(rootFolder, null);
    }

    return out;
  }, [favComponents, recentComponents, isFolderExpanded, matchedIds, trimmedQuery]);

  const focusNodeById = useCallback((treeId: string) => {
    setFocusedTreeId(treeId);
    window.requestAnimationFrame(() => {
      const el = treeRef.current?.querySelector<HTMLElement>(
        `[data-tree-id="${CSS.escape(treeId)}"]`
      );
      el?.focus();
    });
  }, []);

  const handleTreeKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLUListElement>) => {
      if (visibleFlatNodes.length === 0) return;
      const idx = visibleFlatNodes.findIndex((n) => n.treeId === focusedTreeId);
      const current = idx >= 0 ? visibleFlatNodes[idx] : visibleFlatNodes[0];

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const next = visibleFlatNodes[Math.min(visibleFlatNodes.length - 1, idx + 1)];
        if (next) focusNodeById(next.treeId);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = visibleFlatNodes[Math.max(0, idx - 1)];
        if (prev) focusNodeById(prev.treeId);
      } else if (e.key === 'Home') {
        e.preventDefault();
        focusNodeById(visibleFlatNodes[0].treeId);
      } else if (e.key === 'End') {
        e.preventDefault();
        focusNodeById(visibleFlatNodes[visibleFlatNodes.length - 1].treeId);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (current.isFolder) {
          if (!isFolderExpanded(current.treeId)) {
            toggleFolder(current.treeId);
          } else if (idx + 1 < visibleFlatNodes.length) {
            focusNodeById(visibleFlatNodes[idx + 1].treeId);
          }
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (current.isFolder && isFolderExpanded(current.treeId) && !trimmedQuery) {
          toggleFolder(current.treeId);
        } else if (current.parentFolderId) {
          focusNodeById(current.parentFolderId);
        }
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (current.isFolder) {
          toggleFolder(current.treeId);
        } else if (current.component) {
          handleArmWithRecent(current.component);
        }
      }
    },
    [
      focusedTreeId,
      focusNodeById,
      handleArmWithRecent,
      isFolderExpanded,
      toggleFolder,
      trimmedQuery,
      visibleFlatNodes,
    ]
  );

  const renderFolder = (folder: LibraryFolder, depth: number): React.ReactNode => {
    const count = countFolderItems(folder, matchedIds);
    if (trimmedQuery && count === 0) return null;
    const expanded = isFolderExpanded(folder.id);

    const items = folder.categoryId
      ? (COMPONENTS_BY_CATEGORY.get(folder.categoryId) ?? []).filter(
          (i) => !matchedIds || matchedIds.has(i.id)
        )
      : [];

    return (
      <TreeFolderNode
        key={folder.id}
        id={folder.id}
        label={folder.label}
        count={count}
        depth={depth}
        expanded={expanded}
        focused={focusedTreeId === folder.id}
        onToggle={toggleFolder}
        onFocusId={setFocusedTreeId}
      >
        {folder.children?.map((child) => renderFolder(child, depth + 1))}
        {items.map((comp) => (
          <TreeComponentNode
            key={comp.id}
            treeId={`item:${comp.id}`}
            component={comp}
            depth={depth + 1}
            armed={armedComponentId === comp.id}
            focused={focusedTreeId === `item:${comp.id}`}
            isFavourite={favourites.includes(comp.id)}
            onArm={handleArmWithRecent}
            onToggleFavourite={toggleFavourite}
            onFocusId={setFocusedTreeId}
            onHoverEnter={(c, pt) => onHoverComponent(c, pt)}
            onHoverLeave={() => onHoverComponent(null, null)}
            onDragStartComponent={onStartDragComponent}
            onDragEndComponent={onEndDragComponent}
          />
        ))}
      </TreeFolderNode>
    );
  };

  const treeContent = (
    <div className="flex h-full flex-col bg-[#f4f6f9] text-slate-900 dark:bg-[#0f131a] dark:text-[#e8edf5]">
      {/* Lab Panel Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2.5 dark:border-[#212936]">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <h2 className="font-display text-base font-bold tracking-wide text-slate-950 dark:text-white">
              Component Library
            </h2>
            <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
              {COMPONENT_REGISTRY.length} parts
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Link
            href="/components/preview"
            title="Open 3D Component Turntable QA"
            aria-label="Open 3D Component Preview"
            className="rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:border-[#f97316] hover:text-[#ea580c] dark:border-[#283140] dark:bg-[#161c26] dark:text-slate-300 dark:hover:border-[#f97316] dark:hover:text-[#fb923c]"
          >
            <Box className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={onToggleUiTheme}
            title={uiTheme === 'dark' ? 'Switch to light lab theme' : 'Switch to dark lab theme'}
            aria-label={uiTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:border-[#f97316] dark:border-[#283140] dark:bg-[#161c26] dark:text-slate-300 dark:hover:border-[#f97316]"
          >
            {uiTheme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onToggleOpen}
            title="Collapse Component Library"
            aria-label="Collapse Component Library"
            className="hidden rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:border-[#f97316] md:inline-flex dark:border-[#283140] dark:bg-[#161c26] dark:text-slate-300"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Fuzzy Search Box (English, Part Number, Tags, Devanagari Hindi) */}
      <div className="border-b border-slate-200 px-3 py-2 dark:border-[#212936]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search 7400, NAND, इन्वर्टर…"
            aria-label="Search components by part number, name, tag, or Hindi"
            className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#f97316] focus:outline-none dark:border-[#283140] dark:bg-[#151b24] dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
          <span>Click to arm · Drag onto breadboard</span>
          {trimmedQuery && (
            <span className="font-mono tabular-nums text-[#ea580c] dark:text-[#fb923c]">
              {matchedList.length} found
            </span>
          )}
        </div>
      </div>

      {/* ARIA Tree Explorer */}
      <div className="flex-1 overflow-y-auto lab-scroll px-2 py-2">
        {trimmedQuery && matchedList.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No components matching &ldquo;{trimmedQuery}&rdquo;. Try 7408, NE555, resistor, or इन्वर्टर.
          </div>
        ) : (
          <ul
            ref={treeRef}
            role="tree"
            aria-label="Digital Electronics Component Library"
            onKeyDown={handleTreeKeyDown}
            className="space-y-0.5"
          >
            {/* Virtual Folder: Favourites */}
            {favComponents.length > 0 && (
              <TreeFolderNode
                id="folder-favourites"
                label="Favourites"
                count={favComponents.length}
                depth={0}
                expanded={isFolderExpanded('folder-favourites')}
                focused={focusedTreeId === 'folder-favourites'}
                accent="amber"
                onToggle={toggleFolder}
                onFocusId={setFocusedTreeId}
              >
                {favComponents.map((comp) => (
                  <TreeComponentNode
                    key={`fav-${comp.id}`}
                    treeId={`fav:${comp.id}`}
                    component={comp}
                    depth={1}
                    armed={armedComponentId === comp.id}
                    focused={focusedTreeId === `fav:${comp.id}`}
                    isFavourite
                    onArm={handleArmWithRecent}
                    onToggleFavourite={toggleFavourite}
                    onFocusId={setFocusedTreeId}
                    onHoverEnter={(c, pt) => onHoverComponent(c, pt)}
                    onHoverLeave={() => onHoverComponent(null, null)}
                    onDragStartComponent={onStartDragComponent}
                    onDragEndComponent={onEndDragComponent}
                  />
                ))}
              </TreeFolderNode>
            )}

            {/* Virtual Folder: Recently Used */}
            {recentComponents.length > 0 && (
              <TreeFolderNode
                id="folder-recent"
                label="Recently Used"
                count={recentComponents.length}
                depth={0}
                expanded={isFolderExpanded('folder-recent')}
                focused={focusedTreeId === 'folder-recent'}
                accent="sky"
                onToggle={toggleFolder}
                onFocusId={setFocusedTreeId}
              >
                {recentComponents.map((comp) => (
                  <TreeComponentNode
                    key={`rec-${comp.id}`}
                    treeId={`rec:${comp.id}`}
                    component={comp}
                    depth={1}
                    armed={armedComponentId === comp.id}
                    focused={focusedTreeId === `rec:${comp.id}`}
                    isFavourite={favourites.includes(comp.id)}
                    onArm={handleArmWithRecent}
                    onToggleFavourite={toggleFavourite}
                    onFocusId={setFocusedTreeId}
                    onHoverEnter={(c, pt) => onHoverComponent(c, pt)}
                    onHoverLeave={() => onHoverComponent(null, null)}
                    onDragStartComponent={onStartDragComponent}
                    onDragEndComponent={onEndDragComponent}
                  />
                ))}
              </TreeFolderNode>
            )}

            {/* Main Lab Folder Hierarchy */}
            {LIBRARY_FOLDERS.map((folder) => renderFolder(folder, 0))}
          </ul>
        )}
      </div>

      {/* Footer Hint */}
      <div className="flex items-center justify-between border-t border-slate-200 px-3 py-1.5 text-[10px] text-slate-500 dark:border-[#212936] dark:text-slate-400">
        <span>Hover item + press I to pin card</span>
        <span className="font-mono">↑↓←→</span>
      </div>
    </div>
  );

  return (
    <>
      {/* DESKTOP LEFT SIDEBAR */}
      <aside
        aria-label="Component Library Sidebar"
        className={`fixed bottom-0 left-0 top-12 z-30 hidden border-r border-slate-300 shadow-xl transition-transform duration-200 ease-out md:block dark:border-[#232b38] ${
          open ? 'w-[296px] translate-x-0' : 'w-[296px] -translate-x-full pointer-events-none'
        }`}
      >
        {treeContent}
      </aside>

      {/* DESKTOP COLLAPSED RE-OPEN TAB */}
      {!open && (
        <button
          type="button"
          onClick={onToggleOpen}
          title="Open Component Library"
          aria-label="Open Component Library"
          className="fixed left-0 top-16 z-30 hidden items-center gap-1 rounded-r-lg border border-l-0 border-slate-300 bg-[#f4f6f9] px-2 py-2 text-xs font-semibold text-slate-800 shadow-lg hover:border-[#f97316] md:flex dark:border-[#283140] dark:bg-[#11151d] dark:text-slate-200"
        >
          <ChevronRight className="h-3.5 w-3.5 text-[#f97316]" />
          <span>Parts</span>
        </button>
      )}

      {/* MOBILE BOTTOM SHEET WITH DRAG HANDLE */}
      {open && (
        <div
          aria-label="Component Library Sheet"
          className={`fixed inset-x-0 bottom-0 z-40 flex flex-col overflow-hidden rounded-t-2xl border-t border-slate-300 bg-[#f4f6f9] shadow-2xl transition-[height] duration-200 md:hidden dark:border-[#283140] dark:bg-[#0f131a] ${
            mobileExpanded ? 'h-[78vh]' : 'h-[48vh]'
          }`}
        >
          {/* Swipeable Drag Handle */}
          <div
            onPointerDown={(e) => {
              dragStartYRef.current = e.clientY;
            }}
            onPointerUp={(e) => {
              if (dragStartYRef.current === null) return;
              const dy = e.clientY - dragStartYRef.current;
              dragStartYRef.current = null;
              if (dy < -36) setMobileExpanded(true);
              else if (dy > 52) {
                if (mobileExpanded) setMobileExpanded(false);
                else onToggleOpen();
              }
            }}
            className="flex cursor-grab items-center justify-between border-b border-slate-200 px-4 py-2 touch-none dark:border-[#212936]"
          >
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Swipe handle to resize
            </span>
            <span className="h-1.5 w-11 rounded-full bg-slate-400/70 dark:bg-slate-600" />
            <button
              type="button"
              onClick={onToggleOpen}
              aria-label="Close Component Library"
              className="rounded p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1">{treeContent}</div>
        </div>
      )}
    </>
  );
}
