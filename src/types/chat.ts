export type ChatMode = 'chat' | 'code' | 'study' | 'summarize';

export type ResponseStyle = 'concise' | 'detailed' | 'professional' | 'casual';

export type ThemeMode = 'dark' | 'light';

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf' | 'text' | 'docx';
  storageKey?: string;
  url?: string;
  extractedText?: string;
}

export interface WebSource {
  title: string;
  uri: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  content: string;
  createdAt: number;
  attachments?: Attachment[];
  sources?: WebSource[];
  mode?: ChatMode;
  webSearchUsed?: boolean;
  error?: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export interface UserSettings {
  responseStyle: ResponseStyle;
  customInstructions: string;
  theme: ThemeMode;
}
