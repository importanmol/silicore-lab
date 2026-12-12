'use client';

import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy } from 'lucide-react';
import { latexToUnicode } from '@/lib/latex-to-unicode';

function CopyableCodeBlock({ codeText }: { codeText: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="group relative my-2 rounded-lg border border-[#2a3342] bg-[#0d1118] px-3 py-2 font-mono text-xs text-amber-200">
      <button
        type="button"
        onClick={handleCopy}
        aria-label="Copy expression"
        className="absolute right-1.5 top-1.5 inline-flex items-center gap-1 rounded border border-[#2c3442] bg-[#161c26] px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-[#f97316] hover:text-white"
      >
        {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
        {copied ? 'Copied' : 'Copy'}
      </button>
      <pre className="overflow-x-auto pr-14 whitespace-pre-wrap break-words">{codeText}</pre>
    </div>
  );
}

export default function MarkdownMessage({ content }: { content: string }) {
  const normalized = latexToUnicode(content);

  return (
    <div className="space-y-2 text-[13px] leading-relaxed text-slate-100">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={{
          h1: ({ children }) => (
            <h3 className="mt-2 text-sm font-bold text-white">{children}</h3>
          ),
          h2: ({ children }) => (
            <h4 className="mt-2 text-[13px] font-bold text-white">{children}</h4>
          ),
          h3: ({ children }) => (
            <h5 className="mt-1.5 text-xs font-semibold text-amber-300">{children}</h5>
          ),
          p: ({ children }) => <p className="leading-relaxed">{children}</p>,
          ul: ({ children }) => (
            <ul className="my-1.5 list-disc space-y-1 pl-4 text-slate-200">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="my-1.5 list-decimal space-y-1 pl-4 text-slate-200">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-white">{children}</strong>
          ),
          table: ({ children }) => (
            <div className="my-2 overflow-x-auto rounded-lg border border-[#2a3342]">
              <table className="min-w-full border-collapse text-left text-xs">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-[#111620] text-slate-200">{children}</thead>
          ),
          th: ({ children }) => (
            <th className="border-b border-[#2a3342] px-2.5 py-1.5 font-semibold whitespace-nowrap">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-t border-[#222936] px-2.5 py-1.5 font-mono text-[11px] text-slate-200 whitespace-nowrap">
              {children}
            </td>
          ),
          code: ({ className, children }) => {
            const text = String(children ?? '').replace(/\n$/, '');
            const isBlock = Boolean(className) || text.includes('\n');
            if (isBlock) {
              return <CopyableCodeBlock codeText={text} />;
            }
            return (
              <code className="rounded bg-[#0d1118] px-1.5 py-0.5 font-mono text-[12px] text-amber-200">
                {text}
              </code>
            );
          },
          pre: ({ children }) => <>{children}</>,
        }}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
}
