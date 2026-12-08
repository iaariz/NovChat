import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import mammoth from 'mammoth';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import type { Attachment, ChatMessage, ChatMode, Conversation } from './src/types/chat.ts';
import {
  classifyGeminiError,
  generateConversationTitle,
  streamChatResponse,
} from './server/gemini.ts';
import {
  clearAllConversations,
  deleteConversation,
  getConversation,
  getSettings,
  getUploadsDir,
  listConversations,
  resolveSafeUploadPath,
  updateSettings,
  upsertConversation,
} from './server/store.ts';

dotenv.config();

const PORT = 3000;
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const MAX_EXTRACTED_CHARS = 80_000;

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const ALLOWED_TEXT_EXTENSIONS = new Set([
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.json',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.py',
  '.html',
  '.css',
  '.yml',
  '.yaml',
  '.xml',
  '.log',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 5,
  },
});

function sanitizeExt(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (/^\.[a-z0-9]{1,10}$/.test(ext)) {
    return ext;
  }
  return '';
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  // --- Conversations CRUD ---
  app.get('/api/conversations', async (_req, res) => {
    try {
      const conversations = await listConversations();
      res.json({ conversations });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load conversations' });
    }
  });

  app.post('/api/conversations', async (req, res) => {
    try {
      const now = Date.now();
      const body = req.body as Partial<Conversation> | undefined;
      const conversation: Conversation = {
        id: typeof body?.id === 'string' && body.id.trim() ? body.id.trim() : crypto.randomUUID(),
        title: typeof body?.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 120) : 'New Chat',
        createdAt: typeof body?.createdAt === 'number' ? body.createdAt : now,
        updatedAt: typeof body?.updatedAt === 'number' ? body.updatedAt : now,
        messages: Array.isArray(body?.messages) ? body.messages : [],
      };
      const saved = await upsertConversation(conversation);
      res.status(201).json({ conversation: saved });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create conversation' });
    }
  });

  app.patch('/api/conversations/:id', async (req, res) => {
    try {
      const existing = await getConversation(req.params.id);
      if (!existing) {
        res.status(404).json({ error: 'Conversation not found' });
        return;
      }
      const body = req.body as Partial<Conversation>;
      const updated: Conversation = {
        ...existing,
        title:
          typeof body.title === 'string' && body.title.trim()
            ? body.title.trim().slice(0, 120)
            : existing.title,
        messages: Array.isArray(body.messages) ? body.messages : existing.messages,
        updatedAt: Date.now(),
      };
      const saved = await upsertConversation(updated);
      res.json({ conversation: saved });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update conversation' });
    }
  });

  app.delete('/api/conversations/:id', async (req, res) => {
    try {
      const deleted = await deleteConversation(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: 'Conversation not found' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete conversation' });
    }
  });

  app.delete('/api/conversations', async (_req, res) => {
    try {
      await clearAllConversations();
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to clear conversations' });
    }
  });

  // --- Personalization Settings ---
  app.get('/api/settings', async (_req, res) => {
    try {
      const settings = await getSettings();
      res.json({ settings });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load settings' });
    }
  });

  app.put('/api/settings', async (req, res) => {
    try {
      const settings = await updateSettings(req.body ?? {});
      res.json({ settings });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update settings' });
    }
  });

  // --- File Upload & Parsing (PDF, TXT, DOCX, Images) ---
  app.post('/api/upload', upload.array('files', 5), async (req, res) => {
    try {
      const files = req.files as Express.Multer.File[] | undefined;
      if (!files || files.length === 0) {
        res.status(400).json({ error: 'No files provided.' });
        return;
      }

      await fs.mkdir(getUploadsDir(), { recursive: true });
      const attachments: Attachment[] = [];

      for (const file of files) {
        const ext = sanitizeExt(file.originalname);
        const id = crypto.randomUUID();
        const mime = file.mimetype.toLowerCase();

        if (ALLOWED_IMAGE_MIMES.has(mime)) {
          const safeName = `${id}${ext || '.png'}`;
          const safePath = resolveSafeUploadPath(safeName);
          if (!safePath) {
            res.status(400).json({ error: 'Invalid upload filename.' });
            return;
          }
          await fs.writeFile(safePath, file.buffer);
          attachments.push({
            id,
            name: file.originalname,
            mimeType: mime,
            size: file.size,
            kind: 'image',
            storageKey: safeName,
            url: `/api/uploads/${safeName}`,
          });
        } else if (mime === 'application/pdf' || ext === '.pdf') {
          const safeName = `${id}.pdf`;
          const safePath = resolveSafeUploadPath(safeName);
          if (!safePath) {
            res.status(400).json({ error: 'Invalid upload filename.' });
            return;
          }
          await fs.writeFile(safePath, file.buffer);
          attachments.push({
            id,
            name: file.originalname,
            mimeType: 'application/pdf',
            size: file.size,
            kind: 'pdf',
            storageKey: safeName,
            url: `/api/uploads/${safeName}`,
          });
        } else if (
          mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
          ext === '.docx'
        ) {
          const result = await mammoth.extractRawText({ buffer: file.buffer });
          const text = (result.value || '').trim().slice(0, MAX_EXTRACTED_CHARS);
          if (!text) {
            res.status(400).json({ error: `Could not extract readable text from ${file.originalname}.` });
            return;
          }
          attachments.push({
            id,
            name: file.originalname,
            mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            size: file.size,
            kind: 'docx',
            extractedText: text,
          });
        } else if (mime.startsWith('text/') || mime === 'application/json' || ALLOWED_TEXT_EXTENSIONS.has(ext)) {
          const text = file.buffer.toString('utf8').trim().slice(0, MAX_EXTRACTED_CHARS);
          attachments.push({
            id,
            name: file.originalname,
            mimeType: mime || 'text/plain',
            size: file.size,
            kind: 'text',
            extractedText: text,
          });
        } else {
          res.status(400).json({
            error: `Unsupported file type for "${file.originalname}". Supported: PDF, DOCX, TXT/code files, and PNG/JPG/WebP/GIF images.`,
          });
          return;
        }
      }

      res.json({ attachments });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to process uploaded files.',
      });
    }
  });

  app.get('/api/uploads/:filename', async (req, res) => {
    const safePath = resolveSafeUploadPath(req.params.filename);
    if (!safePath) {
      res.status(400).json({ error: 'Invalid file identifier.' });
      return;
    }
    try {
      await fs.access(safePath);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=31536000');
      res.sendFile(safePath);
    } catch {
      res.status(404).json({ error: 'File not found.' });
    }
  });

  // --- Streaming Chat Endpoint (SSE) ---
  app.post('/api/chat/stream', async (req, res) => {
    const body = req.body as {
      conversationId?: string;
      messages?: ChatMessage[];
      mode?: ChatMode;
      webSearch?: boolean;
      regenerateVariant?: boolean;
      assistantMessageId?: string;
    };

    const conversationId = typeof body.conversationId === 'string' ? body.conversationId : '';
    const history = Array.isArray(body.messages) ? body.messages : [];
    const mode: ChatMode =
      body.mode && ['chat', 'code', 'study', 'summarize'].includes(body.mode)
        ? body.mode
        : 'chat';
    const webSearch = Boolean(body.webSearch);
    const regenerateVariant = Boolean(body.regenerateVariant);
    const assistantMessageId =
      typeof body.assistantMessageId === 'string' && body.assistantMessageId
        ? body.assistantMessageId
        : crypto.randomUUID();

    if (!conversationId || history.length === 0) {
      res.status(400).json({ error: 'conversationId and messages are required.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const abortController = new AbortController();
    let clientClosed = false;

    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
        abortController.abort();
      }
    });

    const sendEvent = (event: string, data: unknown) => {
      if (clientClosed || res.writableEnded) {
        return;
      }
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const settings = await getSettings();
      const existing = await getConversation(conversationId);
      const baseTitle = existing?.title || 'New Chat';

      // Persist user messages right away so history is never lost even if stopped early
      const now = Date.now();
      await upsertConversation({
        id: conversationId,
        title: baseTitle,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        messages: history,
      });

      const { fullText, sources } = await streamChatResponse({
        messages: history,
        mode,
        settings,
        webSearch,
        regenerateVariant,
        signal: abortController.signal,
        onDelta: (text) => {
          sendEvent('delta', { text });
        },
        onSources: (foundSources) => {
          sendEvent('sources', { sources: foundSources });
        },
      });

      if (fullText.trim()) {
        const assistantMessage: ChatMessage = {
          id: assistantMessageId,
          role: 'model',
          content: fullText,
          createdAt: Date.now(),
          sources: sources.length > 0 ? sources : undefined,
          mode,
          webSearchUsed: webSearch,
        };

        let nextTitle = baseTitle;
        const isFirstExchange =
          history.filter((m) => m.role === 'user').length === 1 &&
          (baseTitle === 'New Chat' || baseTitle === 'New Conversation');

        if (isFirstExchange && !abortController.signal.aborted) {
          const firstUserText =
            history.find((m) => m.role === 'user')?.content ||
            history[0]?.attachments?.[0]?.name ||
            '';
          nextTitle = await generateConversationTitle(firstUserText, fullText);
          sendEvent('title', { title: nextTitle });
        }

        await upsertConversation({
          id: conversationId,
          title: nextTitle,
          createdAt: existing?.createdAt ?? now,
          updatedAt: Date.now(),
          messages: [...history, assistantMessage],
        });

        sendEvent('done', {
          message: assistantMessage,
          title: nextTitle,
        });
      } else {
        sendEvent('done', { message: null, title: baseTitle });
      }
    } catch (err) {
      if (!abortController.signal.aborted) {
        const classified = classifyGeminiError(err);
        sendEvent('error', {
          code: classified.code,
          message: classified.message,
          status: classified.status,
        });
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Multer error handler
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (err instanceof multer.MulterError) {
        res.status(400).json({ error: `Upload error: ${err.message}` });
        return;
      }
      next(err);
    },
  );

  // Vite dev middleware vs static production serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NovaChat server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
