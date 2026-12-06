export const INKFOLIO_PAGE_SIZES = [
  'A4',
  'LETTER',
  'A5',
  'INFINITE',
  'WIDESCREEN',
] as const;
export type InkfolioPageSize = (typeof INKFOLIO_PAGE_SIZES)[number];

export const INKFOLIO_PAGE_DIMENSIONS: Record<InkfolioPageSize, { w: number; h: number }> = {
  A4: { w: 794, h: 1123 },
  LETTER: { w: 816, h: 1056 },
  A5: { w: 560, h: 794 },
  WIDESCREEN: { w: 1120, h: 630 },
  INFINITE: { w: 1200, h: 1600 },
};

export const INKFOLIO_COVER_COLORS = [
  '#2B4C7E',
  '#1E3A2F',
  '#7C2D12',
  '#4C1D95',
  '#1F2937',
  '#0F766E',
  '#9F1239',
  '#B45309',
] as const;

export const INKFOLIO_PAPER_BACKGROUNDS = [
  { label: 'Warm Paper', hex: '#FAF8F4' },
  { label: 'Pure White', hex: '#FFFFFF' },
  { label: 'Cream Ivory', hex: '#FDF9F2' },
  { label: 'Mint Studio', hex: '#F4F7F5' },
  { label: 'Cool Slate', hex: '#F8FAFC' },
] as const;

export const INKFOLIO_SHARE_PERMISSIONS = ['OWNER', 'EDITOR', 'COMMENTER', 'VIEWER'] as const;
export type InkfolioSharePermission = (typeof INKFOLIO_SHARE_PERMISSIONS)[number];

export const INKFOLIO_EXPORT_FORMATS = ['PDF', 'PNG', 'JPEG', 'ZIP'] as const;
export type InkfolioExportFormat = (typeof INKFOLIO_EXPORT_FORMATS)[number];

export const INKFOLIO_CONTEXTUAL_AI_ACTIONS = [
  'explain',
  'simplify',
  'example',
  'translate',
  'summarize',
  'expand',
  'related_concepts',
  'flashcards',
  'quiz',
  'improve_writing',
  'fix_grammar',
  'rewrite_professional',
  'change_tone',
  'outline',
  'continue_writing',
] as const;
export type InkfolioContextualAiAction = (typeof INKFOLIO_CONTEXTUAL_AI_ACTIONS)[number];

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: PaginationMeta;
  errors?: unknown[];
}

export interface StrokePoint {
  x: number;
  y: number;
  pressure?: number;
}

export interface DrawingStroke {
  id: string;
  tool:
    | 'pen'
    | 'pencil'
    | 'highlighter'
    | 'marker'
    | 'eraser'
    | 'line'
    | 'arrow'
    | 'rect'
    | 'circle'
    | 'triangle'
    | 'freeform';
  color: string;
  width: number;
  opacity: number;
  points: StrokePoint[];
  layerId: string;
  groupId?: string;
  rotation?: number;
}

export interface CanvasImageObject {
  id: string;
  url: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  layerId: string;
}

export interface DrawingData {
  strokes: DrawingStroke[];
  shapes?: DrawingStroke[];
  images?: CanvasImageObject[];
}

export interface StickyNoteItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  color: string;
  content: string;
  pinned?: boolean;
  locked?: boolean;
  zIndex: number;
  kind?: 'text' | 'ai' | 'research' | 'task' | 'reference' | 'image';
  imageUrl?: string;
  layerId?: string;
}

export interface PageLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  order: number;
}
