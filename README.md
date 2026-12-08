# NovaChat

**NovaChat** is a full-stack AI conversational workspace inspired by modern AI assistants and powered by Google's Gemini API. Built with a responsive React + TypeScript frontend and an Express backend proxy, it delivers real-time streaming responses, multimodal file and image analysis, live web search grounding, voice input, and customizable response styles inside a dark-default, dual-theme interface.

---

## Features

### Intelligent Conversational Engine
- **Gemini-Powered Responses:** Context-aware, multi-turn conversations powered by `@google/genai` (`gemini-4-hydrogen`).
- **Real-Time Streaming (SSE):** Responses stream progressively over Server-Sent Events with a live typing indicator.
- **Full Response Controls:** Stop generation mid-stream, regenerate alternative responses, or copy entire replies with one click.
- **Rich Markdown & Code Rendering:** Supports GitHub-Flavored Markdown (headings, tables, blockquotes, lists, links) with syntax-highlighted code blocks and per-block copy buttons.

### Multimodal & Web Capabilities
- **File & Document Analysis:** Upload or drag-and-drop **PDF**, **DOCX**, **TXT**, and source code/data files (`.md`, `.csv`, `.json`, `.ts`, `.tsx`, `.js`, `.py`, etc.) to summarize or ask questions about their contents.
- **Image Understanding:** Attach or paste **PNG**, **JPEG**, **WebP**, or **GIF** images for visual inspection and Q&A, complete with an inline lightbox preview.
- **Web Search Grounding:** Toggle **Web Search** per turn to retrieve current information from the internet with clickable source citations rendered beneath the response.
- **Voice Input:** Dictate prompts hands-free using the browser's Web Speech API (`SpeechRecognition`).

### Specialized Assistant Modes
Switch between focused workflows directly from the composer:
- **General:** Everyday Q&A, writing, brainstorming, and multimodal analysis.
- **Code Assistant:** Senior-engineer guidance for debugging, code explanations, and production-ready implementations.
- **Study Mode:** Step-by-step academic tutoring with analogies, worked examples, and comprehension checks.
- **Summarize:** Structured executive summaries, key takeaways, and action items from long text or uploaded documents.

### Chat Management & UX
- **Collapsible Sidebar:** Searchable conversation history grouped automatically by date (*Today*, *Yesterday*, *Previous 7 Days*, *Older*).
- **Conversation Lifecycle:** Create new chats (`Cmd/Ctrl + Shift + O`), auto-generate titles after the first exchange, rename inline, or delete conversations.
- **Message Actions:** Edit user messages (branching and re-sending from that turn), copy text, or delete individual messages.
- **Persistent Storage:** Conversations, uploaded assets, and user preferences persist automatically on the server (`.data/`) and sync cleanly with browser storage.
- **Dual-Theme Interface:** Dark mode by default with an instant Light mode toggle, responsive across mobile, tablet, and desktop.

### Personalization
- **Response Styles:** Choose between **Concise**, **Detailed**, **Professional**, and **Casual** tones.
- **Custom Instructions:** Configure persistent user context (role, preferred stack, formatting rules) applied across every conversation via the Settings modal.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons |
| **Markdown & Highlighting** | `react-markdown`, `remark-gfm`, `rehype-highlight`, `highlight.js` |
| **Backend** | Node.js, Express, `tsx` |
| **AI SDK** | `@google/genai` (server-side streaming + Google Search grounding) |
| **File Processing** | `multer` (multipart uploads), `mammoth` (`.docx` text extraction) |
| **Persistence** | Atomic JSON store & confined upload storage (`.data/`) + `localStorage` |

### Security Highlights
- **Server-Side API Key Isolation:** `GEMINI_API_KEY` is accessed strictly in Express routes—never bundled or exposed to the browser.
- **Validated File Uploads:** Uploads are restricted by MIME type, extension, and file size (15 MB max), and stored with sanitized filenames inside a path-confined directory.
- **Safe Link & HTML Rendering:** Markdown content is rendered through React bindings without raw HTML injection, and links are restricted to safe protocols (`http:`, `https:`, `mailto:`).

---

## Project Structure

```text
.
├── index.html                        # App entry HTML, fonts, and initial theme script
├── metadata.json                     # App metadata & microphone permission declaration
├── package.json                      # Dependencies and npm scripts
├── server.ts                         # Express server, API routes, upload handler, Vite middleware
├── server/
│   ├── gemini.ts                     # Gemini client, system instructions, SSE streaming, title gen
│   └── store.ts                      # Atomic JSON persistence & safe upload path confinement
└── src/
    ├── App.tsx                       # Main workspace, streaming state, drag-and-drop, modals
    ├── index.css                     # Tailwind CSS v4 theme config, typography, syntax colors
    ├── main.tsx                      # React root mount
    ├── types/
    │   └── chat.ts                   # Shared TypeScript interfaces
    ├── hooks/
    │   └── useSpeechRecognition.ts   # Web Speech API hook for voice dictation
    └── components/
        ├── ChatComposer.tsx          # Bottom composer, mode tabs, attachments, web search, voice
        ├── MarkdownRenderer.tsx      # GFM markdown & syntax-highlighted code blocks
        ├── MessageItem.tsx           # Message bubbles, edit/copy/delete, sources, regenerate
        ├── SettingsModal.tsx         # Theme, response style, custom instructions, clear history
        ├── Sidebar.tsx               # Collapsible sidebar, search, date groups, rename/delete
        └── WelcomeScreen.tsx         # Empty-state prompt starters
```

---

## Getting Started

### Prerequisites
- **Node.js** `v20+` (tested on `v22`)
- **npm**
- A **Google Gemini API key**

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and add your Gemini API key:

```bash
cp .env.example .env
```

Update `.env`:
```env
GEMINI_API_KEY="your_gemini_api_key_here"
APP_URL="http://localhost:3000"
```

### 3. Run the Development Server
```bash
npm run dev
```
The Express + Vite server starts on **[http://localhost:3000](http://localhost:3000)**.

### 4. Type-Check & Build for Production
```bash
# Type-check with TypeScript
npm run lint

# Build the production frontend bundle
npm run build

# Start the production server
NODE_ENV=production npm start
```

---

## Backend API Overview

| Method & Endpoint | Description |
| :--- | :--- |
| `GET /api/health` | Health check and server API key availability status |
| `GET /api/conversations` | List all saved conversations sorted by recent activity |
| `POST /api/conversations` | Create or upsert a conversation |
| `PATCH /api/conversations/:id` | Rename a conversation or update its messages |
| `DELETE /api/conversations/:id` | Delete a conversation and clean up unreferenced uploads |
| `DELETE /api/conversations` | Clear all saved conversations and uploaded files |
| `GET /api/settings` | Fetch saved personalization and theme settings |
| `PUT /api/settings` | Update response style, custom instructions, and theme |
| `POST /api/upload` | Upload and process up to 5 files (PDF, DOCX, TXT/code, images) |
| `GET /api/uploads/:filename` | Serve a stored image or PDF attachment safely |
| `POST /api/chat/stream` | Stream a Gemini response over Server-Sent Events (SSE) |
