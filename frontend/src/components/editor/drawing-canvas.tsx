'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Copy, Group, RotateCw, Trash2, Ungroup } from 'lucide-react';
import { CanvasImageObject, DrawingData, DrawingStroke, StrokePoint } from '@/types/inkfolio';
import { cn, resolveAssetUrl } from '@/lib/utils';

export type DrawingTool =
  | 'select'
  | 'lasso'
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
  | 'pan';

interface DrawingCanvasProps {
  width: number;
  height: number;
  drawingData: DrawingData;
  tool: DrawingTool;
  color: string;
  strokeWidth: number;
  opacity: number;
  pressureEnabled: boolean;
  palmRejection: boolean;
  activeLayerId: string;
  hiddenLayerIds: string[];
  lockedLayerIds: string[];
  interactive: boolean;
  onChange: (next: DrawingData) => void;
  onExportSnapshotRef?: React.MutableRefObject<(() => string | null) | null>;
}

export function DrawingCanvas({
  width,
  height,
  drawingData,
  tool,
  color,
  strokeWidth,
  opacity,
  pressureEnabled,
  palmRejection,
  activeLayerId,
  hiddenLayerIds,
  lockedLayerIds,
  interactive,
  onChange,
  onExportSnapshotRef,
}: DrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [activePoints, setActivePoints] = useState<StrokePoint[]>([]);
  const [selectedStrokeIds, setSelectedStrokeIds] = useState<Set<string>>(new Set());
  const [clipboardStrokes, setClipboardStrokes] = useState<DrawingStroke[]>([]);
  const dragStartRef = useRef<StrokePoint | null>(null);
  const isDrawingRef = useRef(false);

  const strokes = drawingData?.strokes ?? [];
  const images = drawingData?.images ?? [];

  useEffect(() => {
    if (onExportSnapshotRef) {
      onExportSnapshotRef.current = () => {
        if (!canvasRef.current) return null;
        return canvasRef.current.toDataURL('image/png');
      };
    }
  }, [onExportSnapshotRef]);

  const drawSingleStroke = (
    ctx: CanvasRenderingContext2D,
    stroke: DrawingStroke,
    isSelected: boolean
  ) => {
    const pts = stroke.points;
    if (!pts || pts.length === 0) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha =
      stroke.tool === 'highlighter'
        ? Math.min(stroke.opacity, 0.35)
        : stroke.tool === 'pencil'
          ? Math.min(stroke.opacity, 0.72)
          : stroke.opacity;
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.width;

    if (stroke.tool === 'line' || stroke.tool === 'arrow') {
      const start = pts[0];
      const end = pts[pts.length - 1];
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();

      if (stroke.tool === 'arrow') {
        const angle = Math.atan2(end.y - start.y, end.x - start.x);
        const headLen = Math.max(10, stroke.width * 3.5);
        ctx.beginPath();
        ctx.moveTo(end.x, end.y);
        ctx.lineTo(
          end.x - headLen * Math.cos(angle - Math.PI / 6),
          end.y - headLen * Math.sin(angle - Math.PI / 6)
        );
        ctx.moveTo(end.x, end.y);
        ctx.lineTo(
          end.x - headLen * Math.cos(angle + Math.PI / 6),
          end.y - headLen * Math.sin(angle + Math.PI / 6)
        );
        ctx.stroke();
      }
    } else if (stroke.tool === 'rect') {
      const start = pts[0];
      const end = pts[pts.length - 1];
      ctx.strokeRect(start.x, start.y, end.x - start.x, end.y - start.y);
    } else if (stroke.tool === 'circle') {
      const start = pts[0];
      const end = pts[pts.length - 1];
      const rx = Math.abs(end.x - start.x) / 2;
      const ry = Math.abs(end.y - start.y) / 2;
      const cx = (start.x + end.x) / 2;
      const cy = (start.y + end.y) / 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(rx, 1), Math.max(ry, 1), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (stroke.tool === 'triangle') {
      const start = pts[0];
      const end = pts[pts.length - 1];
      const midX = (start.x + end.x) / 2;
      ctx.beginPath();
      ctx.moveTo(midX, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.lineTo(start.x, end.y);
      ctx.closePath();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) {
        const prev = pts[i - 1];
        const curr = pts[i];
        const midX = (prev.x + curr.x) / 2;
        const midY = (prev.y + curr.y) / 2;
        if (pressureEnabled && curr.pressure && curr.pressure > 0) {
          ctx.lineWidth = Math.max(0.8, stroke.width * (0.5 + curr.pressure));
        }
        ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
      }
      if (pts.length === 1) {
        ctx.lineTo(pts[0].x + 0.1, pts[0].y + 0.1);
      } else {
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      }
      ctx.stroke();
    }

    if (isSelected) {
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      const minX = Math.min(...xs) - 6;
      const minY = Math.min(...ys) - 6;
      const maxX = Math.max(...xs) + 6;
      const maxY = Math.max(...ys) + 6;
      ctx.strokeStyle = '#2563EB';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.globalAlpha = 1;
      ctx.strokeRect(minX, minY, maxX - minX, maxY - minY);
    }

    ctx.restore();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    for (const stroke of strokes) {
      if (hiddenLayerIds.includes(stroke.layerId)) continue;
      drawSingleStroke(ctx, stroke, selectedStrokeIds.has(stroke.id));
    }

    if (activePoints.length > 0 && tool !== 'select' && tool !== 'eraser' && tool !== 'pan') {
      if (tool === 'lasso') {
        ctx.save();
        ctx.strokeStyle = '#2563EB';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(activePoints[0].x, activePoints[0].y);
        for (let i = 1; i < activePoints.length; i += 1) {
          ctx.lineTo(activePoints[i].x, activePoints[i].y);
        }
        ctx.stroke();
        ctx.restore();
      } else {
        drawSingleStroke(
          ctx,
          {
            id: 'preview',
            tool,
            color,
            width:
              tool === 'highlighter'
                ? Math.max(strokeWidth * 3, 14)
                : tool === 'marker'
                  ? strokeWidth * 1.8
                  : strokeWidth,
            opacity,
            points: activePoints,
            layerId: activeLayerId,
          },
          false
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    strokes,
    activePoints,
    width,
    height,
    hiddenLayerIds,
    selectedStrokeIds,
    tool,
    color,
    strokeWidth,
    opacity,
  ]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
      pressure: e.pointerType === 'pen' ? e.pressure || 0.5 : 0.5,
    };
  };

  const hitTestStroke = (stroke: DrawingStroke, pt: StrokePoint): boolean => {
    const threshold = Math.max(12, stroke.width + 6);
    return stroke.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) <= threshold);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive || tool === 'pan') return;
    if (palmRejection && e.pointerType === 'touch' && e.width > 24) return;
    if (lockedLayerIds.includes(activeLayerId)) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getPoint(e);
    isDrawingRef.current = true;

    if (tool === 'select') {
      const hit = [...strokes]
        .reverse()
        .find((s) => !lockedLayerIds.includes(s.layerId) && hitTestStroke(s, pt));
      if (hit) {
        if (hit.groupId) {
          const groupIds = strokes
            .filter((s) => s.groupId === hit.groupId)
            .map((s) => s.id);
          setSelectedStrokeIds(new Set(groupIds));
        } else {
          setSelectedStrokeIds(new Set([hit.id]));
        }
        dragStartRef.current = pt;
      } else {
        setSelectedStrokeIds(new Set());
        dragStartRef.current = null;
      }
      return;
    }

    if (tool === 'eraser') {
      const remaining = strokes.filter(
        (s) => lockedLayerIds.includes(s.layerId) || !hitTestStroke(s, pt)
      );
      if (remaining.length !== strokes.length) {
        onChange({ ...drawingData, strokes: remaining });
      }
      return;
    }

    setActivePoints([pt]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive || !isDrawingRef.current || tool === 'pan') return;
    if (palmRejection && e.pointerType === 'touch' && e.width > 24) return;

    const pt = getPoint(e);

    if (tool === 'select' && dragStartRef.current && selectedStrokeIds.size > 0) {
      const dx = pt.x - dragStartRef.current.x;
      const dy = pt.y - dragStartRef.current.y;
      dragStartRef.current = pt;
      const updated = strokes.map((s) =>
        selectedStrokeIds.has(s.id)
          ? { ...s, points: s.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })) }
          : s
      );
      onChange({ ...drawingData, strokes: updated });
      return;
    }

    if (tool === 'eraser') {
      const remaining = strokes.filter(
        (s) => lockedLayerIds.includes(s.layerId) || !hitTestStroke(s, pt)
      );
      if (remaining.length !== strokes.length) {
        onChange({ ...drawingData, strokes: remaining });
      }
      return;
    }

    setActivePoints((prev) =>
      tool === 'line' || tool === 'arrow' || tool === 'rect' || tool === 'circle' || tool === 'triangle'
        ? [prev[0], pt]
        : [...prev, pt]
    );
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    dragStartRef.current = null;

    if (tool === 'lasso' && activePoints.length > 2) {
      const xs = activePoints.map((p) => p.x);
      const ys = activePoints.map((p) => p.y);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);

      const inside = strokes
        .filter(
          (s) =>
            !lockedLayerIds.includes(s.layerId) &&
            s.points.some((p) => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY)
        )
        .map((s) => s.id);
      setSelectedStrokeIds(new Set(inside));
      setActivePoints([]);
      return;
    }

    if (
      activePoints.length > 0 &&
      tool !== 'select' &&
      tool !== 'lasso' &&
      tool !== 'eraser' &&
      tool !== 'pan'
    ) {
      const newStroke: DrawingStroke = {
        id: `stroke-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tool,
        color,
        width:
          tool === 'highlighter'
            ? Math.max(strokeWidth * 3, 14)
            : tool === 'marker'
              ? strokeWidth * 1.8
              : strokeWidth,
        opacity,
        points: activePoints,
        layerId: activeLayerId,
      };
      onChange({ ...drawingData, strokes: [...strokes, newStroke] });
    }
    setActivePoints([]);
  };

  const rotateSelected = () => {
    if (selectedStrokeIds.size === 0) return;
    const selectedPts = strokes
      .filter((s) => selectedStrokeIds.has(s.id))
      .flatMap((s) => s.points);
    if (selectedPts.length === 0) return;
    const cx = selectedPts.reduce((a, p) => a + p.x, 0) / selectedPts.length;
    const cy = selectedPts.reduce((a, p) => a + p.y, 0) / selectedPts.length;
    const rad = (15 * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    onChange({
      ...drawingData,
      strokes: strokes.map((s) =>
        selectedStrokeIds.has(s.id)
          ? {
              ...s,
              points: s.points.map((p) => ({
                ...p,
                x: cx + (p.x - cx) * cos - (p.y - cy) * sin,
                y: cy + (p.x - cx) * sin + (p.y - cy) * cos,
              })),
            }
          : s
      ),
    });
  };

  const copySelected = () => {
    const sel = strokes.filter((s) => selectedStrokeIds.has(s.id));
    setClipboardStrokes(sel);
  };

  const pasteClipboard = () => {
    if (clipboardStrokes.length === 0) return;
    const cloned = clipboardStrokes.map((s) => ({
      ...s,
      id: `stroke-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      points: s.points.map((p) => ({ ...p, x: p.x + 24, y: p.y + 24 })),
    }));
    onChange({ ...drawingData, strokes: [...strokes, ...cloned] });
    setSelectedStrokeIds(new Set(cloned.map((c) => c.id)));
  };

  const groupSelected = () => {
    if (selectedStrokeIds.size < 2) return;
    const gid = `grp-${Date.now()}`;
    onChange({
      ...drawingData,
      strokes: strokes.map((s) => (selectedStrokeIds.has(s.id) ? { ...s, groupId: gid } : s)),
    });
  };

  const ungroupSelected = () => {
    onChange({
      ...drawingData,
      strokes: strokes.map((s) =>
        selectedStrokeIds.has(s.id) ? { ...s, groupId: undefined } : s
      ),
    });
  };

  const deleteSelected = () => {
    onChange({
      ...drawingData,
      strokes: strokes.filter((s) => !selectedStrokeIds.has(s.id)),
    });
    setSelectedStrokeIds(new Set());
  };

  return (
    <>
      {/* Embedded Canvas Images */}
      {images.map((img: CanvasImageObject) =>
        hiddenLayerIds.includes(img.layerId) ? null : (
          <img
            key={img.id}
            src={resolveAssetUrl(img.url)}
            alt="Canvas attachment"
            style={{
              left: img.x,
              top: img.y,
              width: img.width,
              height: img.height,
            }}
            className="pointer-events-none absolute z-15 rounded-lg object-contain shadow-sm"
          />
        )
      )}

      <canvas
        ref={canvasRef}
        style={{ width, height, touchAction: interactive ? 'none' : 'auto' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={cn(
          'absolute inset-0 z-20',
          interactive ? 'pointer-events-auto' : 'pointer-events-none',
          tool === 'select' && interactive && 'cursor-default',
          tool === 'pan' && interactive && 'cursor-grab',
          interactive && tool !== 'select' && tool !== 'pan' && 'cursor-crosshair'
        )}
      />

      {interactive && (selectedStrokeIds.size > 0 || clipboardStrokes.length > 0) && (
        <div className="absolute right-3 top-3 z-40 flex items-center gap-1 rounded-xl border border-border bg-card/95 p-1.5 shadow-lg backdrop-blur-xs text-xs">
          {selectedStrokeIds.size > 0 && (
            <>
              <span className="px-1.5 font-medium text-muted-foreground">
                {selectedStrokeIds.size} selected
              </span>
              <button
                type="button"
                onClick={copySelected}
                title="Copy selected"
                className="rounded p-1 hover:bg-accent"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={rotateSelected}
                title="Rotate 15°"
                className="rounded p-1 hover:bg-accent"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={groupSelected}
                title="Group"
                className="rounded p-1 hover:bg-accent"
              >
                <Group className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={ungroupSelected}
                title="Ungroup"
                className="rounded p-1 hover:bg-accent"
              >
                <Ungroup className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={deleteSelected}
                title="Delete selected"
                className="rounded p-1 text-destructive hover:bg-destructive/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          {clipboardStrokes.length > 0 && (
            <button
              type="button"
              onClick={pasteClipboard}
              className="rounded bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/20"
            >
              Paste ({clipboardStrokes.length})
            </button>
          )}
        </div>
      )}
    </>
  );
}
