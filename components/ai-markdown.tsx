'use client';

import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Icon } from './icons';

function CodeBlock({ children, className }: { children: React.ReactNode; className?: string }) {
  const [copied, setCopied] = useState(false);
  const raw = String(children ?? '').replace(/\n$/, '');
  const langMatch = /language-(\w+)/.exec(className || '');
  const isBlock = Boolean(langMatch) || raw.includes('\n');

  if (!isBlock) {
    return <code className="ai-inline-code">{children}</code>;
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(raw);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {}
  }

  return (
    <div className="ai-code-block">
      <div className="ai-code-head">
        <span>{langMatch ? langMatch[1] : 'kod'}</span>
        <button type="button" className="ai-code-copy" onClick={() => void copyCode()}>
          <Icon name={copied ? 'check' : 'copy'} size={12} />
          {copied ? 'Kopierad' : 'Kopiera'}
        </button>
      </div>
      <pre>
        <code>{raw}</code>
      </pre>
    </div>
  );
}

export function AiMarkdown({ content }: { content: string }) {
  const safeContent = typeof content === 'string' ? content : String(content ?? '');
  return (
    <div className="ai-md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className, children }) {
            return <CodeBlock className={className}>{children}</CodeBlock>;
          },
          a({ href, children }) {
            const safeHref = href && /^https?:\/\//i.test(href) ? href : undefined;
            if (!safeHref) return <span>{children}</span>;
            return (
              <a href={safeHref} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },
          table({ children }) {
            return (
              <div className="ai-md-table-wrap">
                <table>{children}</table>
              </div>
            );
          },
        }}
      >
        {safeContent}
      </ReactMarkdown>
    </div>
  );
}
