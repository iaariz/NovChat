import React from 'react';
import { BookOpen, Code2, Globe, Sparkles } from 'lucide-react';
import type { ChatMode } from '../types/chat';

interface WelcomeScreenProps {
  onSelectStarter: (prompt: string, mode: ChatMode, webSearch?: boolean) => void;
}

const STARTERS: Array<{
  title: string;
  description: string;
  prompt: string;
  mode: ChatMode;
  webSearch?: boolean;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    title: 'Code Assistant',
    description: 'Write a debounced TypeScript search hook with race-condition cancellation',
    prompt:
      'Write a clean, production-ready TypeScript React hook for debounced async search with AbortController cancellation and explain how it prevents race conditions.',
    mode: 'code',
    icon: Code2,
  },
  {
    title: 'Study Mode',
    description: 'Break down how transformer self-attention works step by step',
    prompt:
      'Explain how transformer self-attention (Queries, Keys, Values) works step by step with a concrete intuitive analogy.',
    mode: 'study',
    icon: BookOpen,
  },
  {
    title: 'Web Search',
    description: 'Look up the latest TypeScript and Node.js LTS release highlights',
    prompt:
      'Search the web for the latest Node.js LTS release and summarize the key developer features and performance improvements.',
    mode: 'chat',
    webSearch: true,
    icon: Globe,
  },
  {
    title: 'Document & Image Analysis',
    description: 'Summarize meeting notes, PDFs, DOCX reports, or UI screenshots',
    prompt:
      'I want to summarize a document or analyze an image. Show me the clearest structure you can produce when I upload a file.',
    mode: 'summarize',
    icon: Sparkles,
  },
];

export function WelcomeScreen({ onSelectStarter }: WelcomeScreenProps) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center justify-center px-4 py-10 sm:py-16">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-white font-display text-xl font-bold text-emerald-600 shadow-xs dark:border-slate-800 dark:bg-[#141821] dark:text-emerald-400">
        N
      </div>

      <h1 className="text-center font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl text-balance">
        What would you like to explore today?
      </h1>
      <p className="mt-2 max-w-xl text-center text-sm text-slate-500 dark:text-slate-400">
        Ask anything, drop in PDFs, DOCX files, or images, switch into Study or Code mode, or enable Web Search for live information.
      </p>

      <div className="mt-8 grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
        {STARTERS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.title}
              type="button"
              onClick={() => onSelectStarter(item.prompt, item.mode, item.webSearch)}
              className="group flex flex-col items-start rounded-2xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-emerald-500/50 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#12161F] dark:hover:border-emerald-500/40 dark:hover:bg-[#171C27]"
            >
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Icon className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>{item.title}</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {item.description}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
