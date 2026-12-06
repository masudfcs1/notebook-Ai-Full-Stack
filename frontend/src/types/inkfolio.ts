import type {
  CanvasImageObject,
  DrawingData,
  DrawingStroke,
  InkfolioExportFormat,
  InkfolioPageSize,
  InkfolioSharePermission,
  PageLayer,
  StickyNoteItem,
  StrokePoint,
} from '@inkfolio/shared';

export type {
  CanvasImageObject,
  DrawingData,
  DrawingStroke,
  InkfolioExportFormat,
  InkfolioPageSize,
  InkfolioSharePermission,
  PageLayer,
  StickyNoteItem,
  StrokePoint,
};

export interface User {
  id: number;
  uuid: string;
  name: string | null;
  username: string | null;
  email: string;
  phone: string | null;
  avatar: string | null;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'MANAGER' | 'EMPLOYEE' | 'USER';
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'PENDING' | 'DELETED';
  isVerified: boolean;
  lastLogin: string | null;
  loginCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface UserPreferences {
  id: number;
  userId: number;
  onboardingCompleted: boolean;
  usageGoals: string[];
  workspaceAppearance: string;
  theme: 'light' | 'dark' | 'system';
  defaultPageSize: 'A4' | 'LETTER' | 'A5' | 'INFINITE' | 'WIDESCREEN';
  defaultTemplateId: string;
  defaultPaperBg: string;
  editorPreferences: Record<string, unknown>;
  drawingPreferences: Record<string, unknown>;
  aiPreferences: Record<string, unknown>;
  notificationPreferences: Record<string, unknown>;
  connectedServices: {
    hasOpenAiKey?: boolean;
    openaiApiKeyMasked?: string;
    hasGeminiKey?: boolean;
    geminiApiKeyMasked?: string;
    hasFishAudioKey?: boolean;
    fishAudioApiKeyMasked?: string;
    hasTavilyKey?: boolean;
    tavilyApiKeyMasked?: string;
  };
  language: string;
  storageQuotaBytes: number;
  storage?: {
    usedBytes: number;
    quotaBytes: number;
    documentCount: number;
    notebookCount: number;
    exportCount: number;
  };
  activeSessions?: Array<{
    id: number;
    userAgent: string | null;
    ipAddress: string | null;
    createdAt: string;
    expiresAt: string;
  }>;
}

export interface Folder {
  id: number;
  uuid: string;
  name: string;
  color: string;
  icon: string;
  parentId: number | null;
  sortOrder: number;
  _count?: { notebooks: number };
}

export interface PageTemplate {
  id: number;
  uuid: string;
  slug: string;
  userId: number | null;
  name: string;
  category: string;
  description: string;
  isSystem: boolean;
  paperBg: string;
  patternType: string;
  previewConfig: Record<string, unknown>;
  defaultContent: Record<string, unknown>;
}

export interface NotebookPage {
  id: number;
  uuid: string;
  notebookId: number;
  title: string;
  pageNumber: number;
  sortOrder: number;
  templateId: string;
  paperBackground: string;
  pageSize: 'A4' | 'LETTER' | 'A5' | 'INFINITE' | 'WIDESCREEN';
  orientation: 'PORTRAIT' | 'LANDSCAPE';
  richTextContent: Record<string, unknown>;
  plainText: string;
  drawingData: DrawingData;
  stickyNotes: StickyNoteItem[];
  layers: PageLayer[];
  thumbnailUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Notebook {
  id: number;
  uuid: string;
  ownerId: number;
  folderId: number | null;
  title: string;
  description: string | null;
  coverImage: string | null;
  coverColor: string;
  icon: string;
  pageSize: 'A4' | 'LETTER' | 'A5' | 'INFINITE' | 'WIDESCREEN';
  defaultTemplateId: string;
  defaultPaperBg: string;
  theme: string;
  isFavorite: boolean;
  isArchived: boolean;
  isTrashed: boolean;
  trashedAt: string | null;
  lastEditedAt: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  owner?: { id: number; name: string | null; email: string; avatar: string | null };
  folder?: Folder | null;
  pages?: NotebookPage[];
  shares?: NotebookShare[];
  permission?: 'OWNER' | 'EDITOR' | 'COMMENTER' | 'VIEWER';
  sharedPermission?: 'OWNER' | 'EDITOR' | 'COMMENTER' | 'VIEWER';
  _count?: { pages: number; shares: number; comments?: number };
}

export interface DocumentAnnotation {
  id: string;
  page: number;
  type: 'highlight' | 'underline' | 'strikethrough' | 'comment' | 'sticky' | 'drawing';
  color: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  text?: string;
  points?: StrokePoint[];
  createdAt: string;
}

export interface InkfolioDocument {
  id: number;
  uuid: string;
  userId: number;
  notebookId: number | null;
  title: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  fileUrl: string;
  pageCount: number;
  extractedText: string;
  summary: string | null;
  status: 'PROCESSING' | 'READY' | 'FAILED';
  annotations: DocumentAnnotation[];
  notebook?: { id: number; title: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface VoiceNote {
  id: number;
  uuid: string;
  notebookId: number | null;
  pageId: number | null;
  title: string;
  audioUrl: string;
  mimeType: string;
  durationSeconds: number;
  transcript: string | null;
  summary: string | null;
  actionItems: string[];
  status: 'RECORDED' | 'TRANSCRIBING' | 'READY' | 'FAILED';
  errorMessage: string | null;
  createdAt: string;
}

export interface AiCitation {
  sourceType: 'page' | 'document' | 'voice_note' | 'web';
  sourceId?: number | string;
  title: string;
  excerpt: string;
  pageNumber?: number;
  url?: string;
}

export interface AiMessage {
  id: number;
  uuid: string;
  conversationId: number;
  role: 'USER' | 'ASSISTANT' | 'SYSTEM';
  content: string;
  citations: AiCitation[];
  feedback: 'UP' | 'DOWN' | null;
  createdAt: string;
}

export interface AiConversation {
  id: number;
  uuid: string;
  notebookId: number | null;
  title: string;
  messages?: AiMessage[];
  _count?: { messages: number };
  updatedAt: string;
}

export interface ResearchSource {
  title: string;
  url: string;
  snippet: string;
  domain: string;
  sourceProvider: string;
}

export interface ResearchSession {
  id: number;
  uuid: string;
  notebookId: number | null;
  query: string;
  plan: Array<{ step: number; label: string; status: string }>;
  summary: string | null;
  sources: ResearchSource[];
  followUps: Array<{ question: string; answer: string; createdAt: string }>;
  status: 'PLANNING' | 'RESEARCHING' | 'COMPLETED' | 'FAILED';
  errorMessage: string | null;
  createdAt: string;
}

export interface AutomationRun {
  id: number;
  uuid: string;
  status: 'RUNNING' | 'SUCCESS' | 'FAILED';
  startedAt: string;
  finishedAt: string | null;
  outputSummary: string | null;
  outputPageId: number | null;
  errorMessage: string | null;
  logs: Array<{ at: string; message: string }>;
}

export interface Automation {
  id: number;
  uuid: string;
  name: string;
  description: string | null;
  instructions: string;
  sourceNotebookId: number | null;
  outputNotebookId: number | null;
  sourceNotebook?: { id: number; title: string } | null;
  outputNotebook?: { id: number; title: string } | null;
  frequency: 'ONCE' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CRON';
  cronExpression: string | null;
  timeOfDay: string;
  timezone: string;
  startDate: string | null;
  endDate: string | null;
  status: 'ACTIVE' | 'PAUSED' | 'COMPLETED';
  lastRunAt: string | null;
  nextRunAt: string | null;
  runs?: AutomationRun[];
}

export interface NotebookShare {
  id: number;
  uuid: string;
  notebookId: number;
  userId: number | null;
  invitedEmail: string | null;
  permission: 'OWNER' | 'EDITOR' | 'COMMENTER' | 'VIEWER';
  shareToken: string | null;
  isPublicLink: boolean;
  user?: { id: number; name: string | null; email: string; avatar: string | null } | null;
  createdAt: string;
}

export interface NotebookComment {
  id: number;
  uuid: string;
  notebookId: number;
  pageId: number | null;
  content: string;
  mentions: string[];
  resolved: boolean;
  author: { id: number; name: string | null; email: string; avatar: string | null };
  resolvedBy?: { id: number; name: string | null; email: string } | null;
  createdAt: string;
}

export interface Flashcard {
  id: number;
  uuid: string;
  deckId: number;
  front: string;
  back: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  isFavorite: boolean;
  intervalDays: number;
  repetitions: number;
  nextReviewAt: string;
}

export interface FlashcardDeck {
  id: number;
  uuid: string;
  notebookId: number | null;
  title: string;
  description: string | null;
  notebook?: { id: number; title: string } | null;
  cards: Flashcard[];
  updatedAt: string;
}

export interface QuizQuestion {
  id: string;
  type: 'mcq' | 'true_false' | 'short_answer' | 'fill_blank';
  question: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
}

export interface Quiz {
  id: number;
  uuid: string;
  notebookId: number | null;
  title: string;
  questions: QuizQuestion[];
  answers: Record<string, string>;
  score: number | null;
  totalQuestions: number;
  completedAt: string | null;
  notebook?: { id: number; title: string } | null;
  createdAt: string;
}

export interface MindMap {
  id: number;
  uuid: string;
  notebookId: number | null;
  title: string;
  nodes: Array<{ id: string; label: string; x: number; y: number; color: string; parentId?: string; collapsed?: boolean }>;
  edges: Array<{ id: string; source: string; target: string }>;
  updatedAt: string;
}

export interface TaskItem {
  id: number;
  uuid: string;
  notebookId: number | null;
  pageId: number | null;
  title: string;
  description: string | null;
  dueDate: string | null;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  status: 'TODO' | 'IN_PROGRESS' | 'DONE';
  tags: string[];
  reminderAt: string | null;
  notebook?: { id: number; title: string } | null;
  createdAt: string;
}

export interface AppNotification {
  id: number;
  uuid: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface ExportJob {
  id: number;
  uuid: string;
  notebookId: number;
  format: 'PDF' | 'PNG' | 'JPEG' | 'ZIP';
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  fileUrl: string | null;
  errorMessage: string | null;
  notebook?: { id: number; title: string };
  createdAt: string;
}
