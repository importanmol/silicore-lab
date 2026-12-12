'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  X,
  Send,
  Volume2,
  Play,
  MessageCircleQuestion,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  History,
  Plus,
  Trash2,
  Pencil,
  Check,
} from 'lucide-react';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import type { ModelPreference } from '@/lib/lab-settings';
import { askDoubtClient } from '@/lib/ai-lab';
import { GeminiClientError } from '@/lib/gemini-client';
import { getKey } from '@/lib/key-store';
import {
  clearAllChats,
  deleteChatRecord,
  listChats,
  renameChatRecord,
  saveChatRecord,
  type StoredChatRecord,
} from '@/lib/lab-db';

const MarkdownMessage = dynamic(() => import('./MarkdownMessage'), {
  ssr: false,
  loading: () => <span className="text-xs text-slate-400">Rendering…</span>,
});

export interface DoubtMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp?: number;
}

export interface DoubtContextPayload {
  experimentTitle: string;
  equation: string;
  currentStep: string;
  icsSummary: string;
  wireCount: number;
  highSwitches: string;
  litLeds: string;
  warnings: string;
}

interface DoubtChatModalProps {
  open: boolean;
  hasActivePlan: boolean;
  currentStepTitle: string | null;
  context: DoubtContextPayload;
  messages: DoubtMessage[];
  onAppendMessage: (msg: DoubtMessage) => void;
  onReplaceMessages?: (msgs: DoubtMessage[]) => void;
  onClose: () => void;
  onResumeAssembly: () => void;
  onSpeakText: (text: string) => void;
  isSpeakingId: string | null;
  modelPreference: ModelPreference;
  customModelId?: string;
  onRequireKey?: () => void;
}

const SUGGESTED_DOUBTS = [
  'Is step mein yahi pin kyun connect kiya gaya hai?',
  'Pin 14 (+5V) aur Pin 7 (GND) kyun zaroori hai?',
  'Abhi ke switch inputs par output LED ka status samjhao',
  'Boolean equation ko gate-by-gate kaise verify karein?',
];

let doubtMsgSeq = 0;
function nextDoubtId(prefix: string): string {
  doubtMsgSeq += 1;
  return `${prefix}-${Date.now()}-${doubtMsgSeq}`;
}

export default function DoubtChatModal({
  open,
  hasActivePlan,
  currentStepTitle,
  context,
  messages,
  onAppendMessage,
  onReplaceMessages,
  onClose,
  onResumeAssembly,
  onSpeakText,
  isSpeakingId,
  modelPreference,
  customModelId,
  onRequireKey,
}: DoubtChatModalProps) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [savedChats, setSavedChats] = useState<StoredChatRecord[]>([]);
  const [activeChatId, setActiveChatId] = useState<string>(() => `chat-${Date.now()}`);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const restoredOnceRef = useRef(false);
  const dragControls = useDragControls();

  const refreshChats = async () => {
    const list = await listChats();
    setSavedChats(list);
    return list;
  };

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      const list = await refreshChats();
      if (cancelled) return;
      if (!restoredOnceRef.current && messages.length === 0 && list.length > 0) {
        restoredOnceRef.current = true;
        const latest = list[0];
        setActiveChatId(latest.id);
        onReplaceMessages?.(latest.messages);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [open, messages, loading]);

  const persistCurrentChat = async (nextMsgs: DoubtMessage[]) => {
    if (nextMsgs.length === 0) return;
    const firstUser = nextMsgs.find((m) => m.role === 'user');
    const existing = savedChats.find((c) => c.id === activeChatId);
    const title =
      existing?.title ||
      (firstUser ? firstUser.content.slice(0, 48) : 'Lab Doubt Chat');

    await saveChatRecord({
      id: activeChatId,
      title,
      messages: nextMsgs.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        timestamp: m.timestamp ?? Date.now(),
      })),
      updatedAt: Date.now(),
    });
    await refreshChats();
  };

  const handleNewChat = () => {
    setActiveChatId(`chat-${Date.now()}`);
    onReplaceMessages?.([]);
    setHistoryOpen(false);
    setError(null);
  };

  const handleSelectChat = (chat: StoredChatRecord) => {
    setActiveChatId(chat.id);
    onReplaceMessages?.(chat.messages);
    setHistoryOpen(false);
    setError(null);
  };

  const handleDeleteChat = async (id: string) => {
    await deleteChatRecord(id);
    const list = await refreshChats();
    if (id === activeChatId) {
      if (list.length > 0) {
        setActiveChatId(list[0].id);
        onReplaceMessages?.(list[0].messages);
      } else {
        handleNewChat();
      }
    }
  };

  const handleClearAllChats = async () => {
    await clearAllChats();
    setSavedChats([]);
    handleNewChat();
  };

  const handleConfirmRename = async (id: string) => {
    if (renameDraft.trim()) {
      await renameChatRecord(id, renameDraft.trim());
      await refreshChats();
    }
    setRenamingId(null);
    setRenameDraft('');
  };

  const sendQuestion = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;

    if (!getKey()) {
      onRequireKey?.();
      return;
    }

    setError(null);
    const userMsg: DoubtMessage = {
      id: nextDoubtId('u'),
      role: 'user',
      content: trimmed,
      timestamp: Date.now(),
    };
    const withUser = [...messages, userMsg];
    onAppendMessage(userMsg);
    setInput('');
    setLoading(true);
    void persistCurrentChat(withUser);

    try {
      const data = await askDoubtClient({
        question: trimmed,
        history: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        context,
        modelPreference,
        customModelId,
      });
      const assistantMsg: DoubtMessage = {
        id: nextDoubtId('a'),
        role: 'assistant',
        content: data.answer,
        timestamp: Date.now(),
      };
      onAppendMessage(assistantMsg);
      void persistCurrentChat([...withUser, assistantMsg]);
    } catch (err) {
      if (err instanceof GeminiClientError && err.code === 'no_key') {
        onRequireKey?.();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to connect to AI tutor.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendQuestion(input);
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="doubt-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 z-35 bg-black/45 sm:hidden"
            aria-hidden="true"
          />

          <motion.aside
            key="doubt-sheet"
            aria-label="Live AI Doubt Tutor"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 340, mass: 0.9 }}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.18, bottom: 0.7 }}
            onDragEnd={(_, info) => {
              const dy = info.offset.y;
              const vy = info.velocity.y;
              if (dy < -55 || vy < -420) {
                setExpanded(true);
                return;
              }
              if (dy > 200 || vy > 820) {
                setExpanded(false);
                onClose();
                return;
              }
              if (dy > 75 || vy > 380) {
                if (expanded) {
                  setExpanded(false);
                } else {
                  onClose();
                }
              }
            }}
            className={`fixed inset-x-0 bottom-0 z-40 flex flex-col overflow-hidden rounded-t-2xl border border-b-0 border-[#2d3644] bg-[#12161d] text-[#e8edf5] shadow-2xl transition-[height] duration-250 ease-out sm:inset-x-auto sm:right-4 sm:w-[460px] ${
              expanded ? 'h-[92dvh]' : 'h-[66dvh] sm:h-[74dvh]'
            }`}
          >
            {/* Header */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="touch-none cursor-grab select-none border-b border-[#232a35] bg-[#141922] px-4 pb-3 pt-2 active:cursor-grabbing"
            >
              <div className="mb-2 flex flex-col items-center">
                <div className="h-1.5 w-12 rounded-full bg-slate-500/75" />
                <span className="mt-1 text-[10px] font-medium text-slate-400">
                  {expanded ? 'Swipe down to shrink or close' : 'Swipe up for full screen · down to close'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <MessageCircleQuestion className="h-4 w-4 shrink-0 text-[#f97316]" />
                    <h2 className="truncate font-display text-base font-semibold tracking-wide text-white">
                      AI Doubt Tutor · Hinglish
                    </h2>
                  </div>
                  {currentStepTitle && (
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">
                      Paused at: {currentStepTitle}
                    </p>
                  )}
                </div>

                <div
                  className="flex shrink-0 items-center gap-1"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={handleNewChat}
                    title="New chat"
                    aria-label="New chat"
                    className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-[#1f2631] hover:text-white"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryOpen((v) => !v)}
                    title="Chat history"
                    aria-label="Chat history"
                    className={`rounded-md p-1.5 transition-colors ${
                      historyOpen
                        ? 'bg-[#241b16] text-[#f97316]'
                        : 'text-slate-400 hover:bg-[#1f2631] hover:text-white'
                    }`}
                  >
                    <History className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpanded((prev) => !prev)}
                    title={expanded ? 'Half screen' : 'Full screen'}
                    aria-label={expanded ? 'Shrink chat screen' : 'Expand chat screen'}
                    className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-[#1f2631] hover:text-white"
                  >
                    {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close doubt chat"
                    className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-[#1f2631] hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Saved Chat History Panel */}
            {historyOpen && (
              <div className="border-b border-[#232a35] bg-[#0f131a] p-3 space-y-2 max-h-56 overflow-y-auto lab-scroll">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-300">
                    Saved Chats ({savedChats.length})
                  </span>
                  {savedChats.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearAllChats}
                      className="text-[11px] text-rose-300 hover:underline"
                    >
                      Clear all chats
                    </button>
                  )}
                </div>
                {savedChats.length === 0 ? (
                  <p className="text-[11px] text-slate-500">No saved chats yet.</p>
                ) : (
                  <div className="space-y-1">
                    {savedChats.map((c) => (
                      <div
                        key={c.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                          c.id === activeChatId
                            ? 'border-[#f97316]/60 bg-[#1c1714]'
                            : 'border-[#232a35] bg-[#151a23]'
                        }`}
                      >
                        {renamingId === c.id ? (
                          <div className="flex flex-1 items-center gap-1">
                            <input
                              type="text"
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              className="flex-1 rounded bg-[#0d1016] px-2 py-0.5 text-xs text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleConfirmRename(c.id)}
                              aria-label="Save chat title"
                              className="p-1 text-emerald-400"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSelectChat(c)}
                            className="min-w-0 flex-1 truncate text-left text-slate-200 hover:text-white"
                          >
                            {c.title}
                          </button>
                        )}
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(c.id);
                              setRenameDraft(c.title);
                            }}
                            aria-label="Rename chat"
                            className="p-1 text-slate-400 hover:text-white"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteChat(c.id)}
                            aria-label="Delete chat"
                            className="p-1 text-slate-400 hover:text-rose-300"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Messages */}
            <div
              ref={scrollRef}
              className="lab-scroll flex-1 space-y-3 overflow-y-auto overscroll-contain p-4"
            >
              {messages.length === 0 && (
                <div className="space-y-3">
                  <div className="rounded-lg border border-[#252d39] bg-[#171c25] p-3 text-xs leading-relaxed text-slate-300">
                    <p className="text-sm font-medium text-white">
                      Namaste! Live assembly paused hai. Is circuit, kisi IC pin, ya truth table ke
                      baare mein apna doubt puchho.
                    </p>
                    <p className="mt-1.5 text-[11px] text-slate-400">
                      Ask in Hinglish or English — I can see your exact breadboard connections and
                      switches right now.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-400">Quick Doubt Starters</div>
                    {SUGGESTED_DOUBTS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => sendQuestion(s)}
                        className="block w-full rounded-lg border border-[#262e3b] bg-[#161b23] px-3 py-2 text-left text-xs text-slate-200 transition-colors hover:border-[#f97316] hover:text-white"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-[#f97316] font-medium text-[#140a04]'
                        : 'border border-[#272f3d] bg-[#181e27] text-slate-100'
                    }`}
                  >
                    {m.role === 'user' ? (
                      <p className="whitespace-pre-wrap text-[13px] leading-relaxed">{m.content}</p>
                    ) : (
                      <MarkdownMessage content={m.content} />
                    )}
                    {m.role === 'assistant' && (
                      <button
                        type="button"
                        onClick={() => onSpeakText(m.content)}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-[#2f3848] bg-[#11151c] px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-[#f97316] hover:text-white"
                      >
                        <Volume2 className="h-3 w-3 text-[#fb923c]" />
                        {isSpeakingId === m.content ? 'Speaking…' : 'Listen in Hindi Voice'}
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex items-center gap-2 rounded-xl border border-[#272f3d] bg-[#181e27] px-3.5 py-2.5 text-xs text-slate-300 w-fit">
                  <span className="flex gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#f97316]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#f97316] [animation-delay:150ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#f97316] [animation-delay:300ms]" />
                  </span>
                  <span>Lab Professor is typing…</span>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-800/70 bg-rose-950/40 p-2.5 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            {/* Input & Resume Bar */}
            <div className="border-t border-[#232a35] bg-[#10141b] p-3 pb-4 space-y-2">
              <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask your doubt in Hinglish or English…"
                  className="flex-1 rounded-lg border border-[#2c3442] bg-[#161b24] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#f97316] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  aria-label="Send doubt"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f97316] text-[#140a04] transition-colors hover:bg-[#fb923c] disabled:opacity-45"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>

              {hasActivePlan && (
                <button
                  type="button"
                  onClick={onResumeAssembly}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-700/60 bg-emerald-950/40 py-2 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-900/50"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Clear Doubt &amp; Resume Live Assembly
                </button>
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
