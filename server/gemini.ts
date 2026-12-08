import fs from 'node:fs/promises';
import { GoogleGenAI } from '@google/genai';
import type { Content, Part } from '@google/genai';
import type {
  Attachment,
  ChatMessage,
  ChatMode,
  ResponseStyle,
  UserSettings,
  WebSource,
} from '../src/types/chat.ts';
import { resolveSafeUploadPath } from './store.ts';

const MODEL_NAME = 'gemini-4-hydrogen';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiApiError(
      'MISSING_API_KEY',
      'Gemini API key is not configured. Please set GEMINI_API_KEY in Settings > Secrets.',
      400,
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export class GeminiApiError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status = 500) {
    super(message);
    this.name = 'GeminiApiError';
    this.code = code;
    this.status = status;
  }
}

export function buildSystemInstruction(
  mode: ChatMode,
  settings: UserSettings,
  webSearchEnabled: boolean,
): string {
  const today = new Date().toISOString().split('T')[0];

  const styleMap: Record<ResponseStyle, string> = {
    concise:
      'Response Style — Concise: Be brief, direct, and high-signal. Lead with the answer, use tight bullet points when helpful, and avoid unnecessary preamble or repetition.',
    detailed:
      'Response Style — Detailed: Provide thorough, well-structured explanations with clear headings, examples, edge cases, and practical context so the user gets complete clarity.',
    professional:
      'Response Style — Professional: Maintain an executive, objective, and polished tone. Use crisp formatting, precise terminology, and structured takeaways suitable for workplace deliverables.',
    casual:
      'Response Style — Casual: Be warm, approachable, and conversational while staying accurate and helpful. Explain ideas naturally without stiff corporate phrasing.',
  };

  const modeMap: Record<ChatMode, string> = {
    chat: 'Active Mode — General Assistant: Help with any question, analysis, brainstorming, writing, or multimodal document/image understanding.',
    code: 'Active Mode — Code Assistant: Act as a senior software engineer. Write clean, idiomatic, production-ready code inside properly language-tagged Markdown code fences. Explain architectural decisions, debug root causes clearly, point out edge cases, and suggest tests when relevant.',
    study: 'Active Mode — Study Mode: Act as an encouraging, patient academic tutor. Break complex concepts down step by step, build intuition with concrete analogies and worked examples, highlight common misconceptions, and end with a quick check-for-understanding question or practice prompt when appropriate.',
    summarize: 'Active Mode — Summarization: Synthesize long text or uploaded documents into a crisp executive summary, structured key takeaways, important data points/quotes, and actionable next steps or open questions.',
  };

  const parts = [
    `You are NovaChat, an intelligent AI assistant. Today's date is ${today}.`,
    'Format responses cleanly using GitHub-Flavored Markdown (headings, tables, lists, bold emphasis, and fenced code blocks with language identifiers).',
    styleMap[settings.responseStyle],
    modeMap[mode],
  ];

  if (webSearchEnabled) {
    parts.push(
      'Web Search is enabled for this turn: rely on retrieved web search results for current facts, dates, prices, news, or documentation, and clearly distinguish verified facts from analysis.',
    );
  }

  if (settings.customInstructions.trim()) {
    parts.push(
      `User Custom Instructions (follow unless they conflict with safety or factual accuracy):\n${settings.customInstructions.trim()}`,
    );
  }

  return parts.join('\n\n');
}

async function attachmentToParts(att: Attachment): Promise<Part[]> {
  const parts: Part[] = [];

  if ((att.kind === 'image' || att.kind === 'pdf') && att.storageKey) {
    const safePath = resolveSafeUploadPath(att.storageKey);
    if (safePath) {
      try {
        const buffer = await fs.readFile(safePath);
        parts.push({
          inlineData: {
            mimeType: att.mimeType,
            data: buffer.toString('base64'),
          },
        });
        parts.push({
          text: `[Attached ${att.kind === 'image' ? 'image' : 'PDF document'}: ${att.name}]`,
        });
        return parts;
      } catch {
        parts.push({
          text: `[Attached file unavailable: ${att.name}]`,
        });
        return parts;
      }
    }
  }

  if (att.extractedText) {
    parts.push({
      text: `[Attached file: ${att.name} (${att.mimeType})]\n\`\`\`\n${att.extractedText}\n\`\`\``,
    });
    return parts;
  }

  parts.push({ text: `[Attached file: ${att.name}]` });
  return parts;
}

async function messagesToContents(messages: ChatMessage[]): Promise<Content[]> {
  const contents: Content[] = [];
  for (const msg of messages) {
    const parts: Part[] = [];
    if (msg.attachments && msg.attachments.length > 0) {
      for (const att of msg.attachments) {
        const attParts = await attachmentToParts(att);
        parts.push(...attParts);
      }
    }
    if (msg.content.trim()) {
      parts.push({ text: msg.content });
    } else if (parts.length > 0 && msg.role === 'user') {
      parts.push({ text: 'Please analyze the attached file(s).' });
    }

    if (parts.length > 0) {
      contents.push({
        role: msg.role,
        parts,
      });
    }
  }
  return contents;
}

export function classifyGeminiError(err: unknown): GeminiApiError {
  if (err instanceof GeminiApiError) {
    return err;
  }
  const message = err instanceof Error ? err.message : String(err);
  const lower = message.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('403') || lower.includes('permission_denied')) {
    return new GeminiApiError(
      'API_KEY_INVALID',
      'The Gemini API key appears invalid or lacks permission. Please verify it in Settings > Secrets.',
      403,
    );
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return new GeminiApiError(
      'RATE_LIMITED',
      'Rate limit or quota reached. Please wait a moment and try again.',
      429,
    );
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return new GeminiApiError(
      'MODEL_NOT_FOUND',
      'The requested Gemini model was not found. Please try again shortly.',
      404,
    );
  }
  return new GeminiApiError(
    'GENERATION_FAILED',
    message || 'Failed to generate a response from Gemini.',
    500,
  );
}

export interface StreamChatOptions {
  messages: ChatMessage[];
  mode: ChatMode;
  settings: UserSettings;
  webSearch: boolean;
  regenerateVariant?: boolean;
  signal: AbortSignal;
  onDelta: (textChunk: string) => void;
  onSources: (sources: WebSource[]) => void;
}

export async function streamChatResponse(options: StreamChatOptions): Promise<{
  fullText: string;
  sources: WebSource[];
}> {
  const ai = createGeminiClient();
  const contents = await messagesToContents(options.messages);

  let systemInstruction = buildSystemInstruction(
    options.mode,
    options.settings,
    options.webSearch,
  );
  if (options.regenerateVariant) {
    systemInstruction +=
      '\n\nThe user asked to regenerate the previous response. Provide a fresh, alternative explanation or improved structure rather than repeating the exact same wording.';
  }

  const config: {
    systemInstruction: string;
    abortSignal: AbortSignal;
    tools?: Array<{ googleSearch: Record<string, never> }>;
  } = {
    systemInstruction,
    abortSignal: options.signal,
  };

  if (options.webSearch) {
    config.tools = [{ googleSearch: {} }];
  }

  const stream = await ai.models.generateContentStream({
    model: MODEL_NAME,
    contents,
    config,
  });

  let fullText = '';
  const sourceMap = new Map<string, WebSource>();

  for await (const chunk of stream) {
    if (options.signal.aborted) {
      break;
    }

    const chunkText = chunk.text ?? '';
    if (chunkText) {
      fullText += chunkText;
      options.onDelta(chunkText);
    }

    const groundingChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (Array.isArray(groundingChunks)) {
      let updated = false;
      for (const gc of groundingChunks) {
        const uri = gc.web?.uri;
        if (uri && !sourceMap.has(uri)) {
          sourceMap.set(uri, {
            uri,
            title: gc.web?.title || new URL(uri).hostname,
          });
          updated = true;
        }
      }
      if (updated) {
        options.onSources(Array.from(sourceMap.values()));
      }
    }
  }

  return {
    fullText,
    sources: Array.from(sourceMap.values()),
  };
}

export async function generateConversationTitle(
  userPrompt: string,
  assistantReply: string,
): Promise<string> {
  try {
    const ai = createGeminiClient();
    const snippet = userPrompt.trim().slice(0, 400) || assistantReply.trim().slice(0, 400);
    if (!snippet) {
      return 'New Conversation';
    }
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Generate a concise 3 to 5 word title (no quotes, no trailing punctuation, no markdown) summarizing this conversation:\n\nUser: ${snippet}\nAssistant: ${assistantReply.slice(0, 300)}`,
    });
    const raw = (response.text ?? '').replace(/^["'`#*\s]+|["'`.\s]+$/g, '').trim();
    if (!raw) {
      return snippet.slice(0, 48);
    }
    return raw.slice(0, 64);
  } catch {
    const fallback = userPrompt.trim().replace(/\s+/g, ' ');
    return fallback ? fallback.slice(0, 48) : 'New Conversation';
  }
}
