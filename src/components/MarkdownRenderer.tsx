import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { Check, Copy } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
}

function isSafeUrl(href?: string): boolean {
  if (!href) return false;
  try {
    const parsed = new URL(href, window.location.origin);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

function extractTextFromChildren(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractTextFromChildren).join('');
  }
  if (React.isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode };
    return extractTextFromChildren(props.children);
  }
  return '';
}

function CodeBlock({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const languageMatch = /language-([a-zA-Z0-9_-]+)/.exec(className || '');
  const language = languageMatch?.[1] || 'code';
  const rawCode = extractTextFromChildren(children).replace(/\n$/, '');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="my-3.5 overflow-hidden rounded-xl border border-slate-200 bg-slate-100/90 dark:border-slate-800 dark:bg-[#11151E]">
      <div className="flex items-center justify-between border-b border-slate-200/80 bg-slate-200/60 px-3.5 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#161B26] dark:text-slate-400">
        <span className="font-mono font-medium lowercase tracking-tight">{language}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-300/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white whitespace-nowrap shrink-0"
          aria-label="Copy code"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <div className="overflow-x-auto p-3.5 text-[13px] leading-relaxed">
        <pre className="m-0 font-mono">
          <code className={className}>{children}</code>
        </pre>
      </div>
    </div>
  );
}

export const MarkdownRenderer = React.memo(function MarkdownRenderer({
  content,
}: MarkdownRendererProps) {
  return (
    <div className="markdown-body text-slate-800 dark:text-slate-100">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{
          pre({ children }) {
            if (React.isValidElement(children)) {
              const childProps = children.props as {
                className?: string;
                children?: React.ReactNode;
              };
              return (
                <CodeBlock className={childProps.className}>
                  {childProps.children}
                </CodeBlock>
              );
            }
            return <pre>{children}</pre>;
          },
          code({ className, children, ...props }) {
            const isBlock = Boolean(className && className.includes('language-'));
            if (isBlock) {
              return (
                <code className={className} {...props}>
                  {children}
                </code>
              );
            }
            return (
              <code
                className="rounded-md bg-slate-200/80 px-1.5 py-0.5 font-mono text-[0.85em] text-slate-900 dark:bg-slate-800/90 dark:text-emerald-300"
                {...props}
              >
                {children}
              </code>
            );
          },
          table({ children }) {
            return (
              <div className="my-4 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full border-collapse text-left text-sm">
                  {children}
                </table>
              </div>
            );
          },
          thead({ children }) {
            return (
              <thead className="bg-slate-100 text-xs font-semibold text-slate-700 dark:bg-[#161B26] dark:text-slate-300">
                {children}
              </thead>
            );
          },
          th({ children }) {
            return (
              <th className="border-b border-slate-200 px-3.5 py-2.5 font-semibold dark:border-slate-800">
                {children}
              </th>
            );
          },
          td({ children }) {
            return (
              <td className="border-b border-slate-200/70 px-3.5 py-2.5 text-slate-700 dark:border-slate-800/70 dark:text-slate-200 tabular-nums">
                {children}
              </td>
            );
          },
          a({ href, children }) {
            if (!isSafeUrl(href)) {
              return <span className="underline decoration-dotted">{children}</span>;
            }
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-emerald-700 underline decoration-emerald-500/40 underline-offset-2 transition-colors hover:text-emerald-600 dark:text-emerald-400 dark:hover:text-emerald-300"
              >
                {children}
              </a>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});
