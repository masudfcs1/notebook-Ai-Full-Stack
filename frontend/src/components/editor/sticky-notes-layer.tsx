'use client';

import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Lock,
  Pin,
  RotateCw,
  Trash2,
  Unlock,
} from 'lucide-react';
import { StickyNoteItem } from '@/types/inkfolio';
import { cn } from '@/lib/utils';

const STICKY_COLORS = [
  { name: 'Butter', bg: '#FEF08A', border: '#EAB308' },
  { name: 'Mint', bg: '#BBF7D0', border: '#22C55E' },
  { name: 'Sky', bg: '#BAE6FD', border: '#0EA5E9' },
  { name: 'Rose', bg: '#FECDD3', border: '#F43F5E' },
  { name: 'Lavender', bg: '#E9D5FF', border: '#A855F7' },
];

interface StickyNotesLayerProps {
  notes: StickyNoteItem[];
  visible: boolean;
  locked: boolean;
  editable: boolean;
  onChange: (notes: StickyNoteItem[]) => void;
}

export function StickyNotesLayer({
  notes,
  visible,
  locked,
  editable,
  onChange,
}: StickyNotesLayerProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);

  if (!visible || notes.length === 0) return null;

  const updateNote = (id: string, patch: Partial<StickyNoteItem>) => {
    onChange(notes.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  };

  const startDrag = (e: React.PointerEvent, note: StickyNoteItem) => {
    if (!editable || locked || note.locked) return;
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = note.x;
    const origY = note.y;
    setDraggingId(note.id);

    const onMove = (moveEvt: PointerEvent) => {
      updateNote(note.id, {
        x: Math.max(8, origX + (moveEvt.clientX - startX)),
        y: Math.max(8, origY + (moveEvt.clientY - startY)),
      });
    };

    const onUp = () => {
      setDraggingId(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startResize = (e: React.PointerEvent, note: StickyNoteItem) => {
    if (!editable || locked || note.locked) return;
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origW = note.width;
    const origH = note.height;

    const onMove = (moveEvt: PointerEvent) => {
      updateNote(note.id, {
        width: Math.max(150, origW + (moveEvt.clientX - startX)),
        height: Math.max(110, origH + (moveEvt.clientY - startY)),
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-30">
      {notes.map((note) => {
        const palette = STICKY_COLORS.find((c) => c.bg === note.color) ?? STICKY_COLORS[0];
        return (
          <div
            key={note.id}
            style={{
              left: note.x,
              top: note.y,
              width: note.width,
              minHeight: note.height,
              zIndex: note.zIndex || 30,
              backgroundColor: note.color || '#FEF08A',
              borderColor: palette.border,
              transform: `rotate(${note.rotation || 0}deg)`,
            }}
            className={cn(
              'pointer-events-auto absolute flex flex-col rounded-xl border shadow-md transition-shadow',
              draggingId === note.id && 'shadow-xl ring-2 ring-primary/40'
            )}
          >
            {/* Header Drag Bar */}
            <div
              onPointerDown={(e) => startDrag(e, note)}
              className="flex cursor-grab items-center justify-between gap-1 border-b border-black/10 px-2 py-1 text-[10px] font-semibold text-slate-700 active:cursor-grabbing"
            >
              <div className="flex items-center gap-1">
                {note.pinned && <Pin className="h-3 w-3 text-rose-600" />}
                <span className="uppercase tracking-wider opacity-75">
                  {note.kind || 'Note'}
                </span>
              </div>

              {editable && !locked && (
                <div className="flex items-center gap-0.5">
                  {STICKY_COLORS.map((c) => (
                    <button
                      key={c.bg}
                      type="button"
                      onClick={() => updateNote(note.id, { color: c.bg })}
                      className="h-2.5 w-2.5 rounded-full border border-black/20"
                      style={{ backgroundColor: c.bg }}
                      title={c.name}
                    />
                  ))}
                  <button
                    type="button"
                    onClick={() => updateNote(note.id, { pinned: !note.pinned })}
                    title="Pin"
                    className="rounded p-0.5 hover:bg-black/10"
                  >
                    <Pin className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateNote(note.id, { locked: !note.locked })}
                    title={note.locked ? 'Unlock' : 'Lock position'}
                    className="rounded p-0.5 hover:bg-black/10"
                  >
                    {note.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateNote(note.id, { rotation: ((note.rotation || 0) + 5) % 20 - 10 })
                    }
                    title="Tilt"
                    className="rounded p-0.5 hover:bg-black/10"
                  >
                    <RotateCw className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateNote(note.id, { zIndex: (note.zIndex || 30) + 1 })}
                    title="Bring forward"
                    className="rounded p-0.5 hover:bg-black/10"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateNote(note.id, { zIndex: Math.max(10, (note.zIndex || 30) - 1) })
                    }
                    title="Send backward"
                    className="rounded p-0.5 hover:bg-black/10"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChange([
                        ...notes,
                        {
                          ...note,
                          id: `sticky-${Date.now()}`,
                          x: note.x + 24,
                          y: note.y + 24,
                        },
                      ])
                    }
                    title="Duplicate"
                    className="rounded p-0.5 hover:bg-black/10"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange(notes.filter((n) => n.id !== note.id))}
                    title="Delete"
                    className="rounded p-0.5 text-rose-700 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            {/* Body */}
            <textarea
              value={note.content}
              readOnly={!editable || locked || note.locked}
              onChange={(e) => updateNote(note.id, { content: e.target.value })}
              placeholder="Write a sticky note..."
              className="flex-1 resize-none bg-transparent p-2.5 text-xs text-slate-900 outline-none placeholder:text-slate-600/60"
            />

            {editable && !locked && !note.locked && (
              <div
                onPointerDown={(e) => startResize(e, note)}
                className="ml-auto h-3 w-3 cursor-nwse-resize rounded-br-xl border-b-2 border-r-2 border-black/30 m-1"
                title="Resize"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
