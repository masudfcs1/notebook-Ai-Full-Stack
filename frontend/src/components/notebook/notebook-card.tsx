'use client';

import React from 'react';
import Link from 'next/link';
import {
  Archive,
  BookOpen,
  Copy,
  Edit3,
  MoreVertical,
  RotateCcw,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { Notebook } from '@/types/inkfolio';
import { cn, formatRelativeDate, resolveAssetUrl } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface NotebookCardProps {
  notebook: Notebook;
  viewMode?: 'grid' | 'list';
  onToggleFavorite: (nb: Notebook) => void;
  onRename: (nb: Notebook) => void;
  onDuplicate: (nb: Notebook) => void;
  onArchive: (nb: Notebook) => void;
  onTrashOrDelete: (nb: Notebook) => void;
  onRestore?: (nb: Notebook) => void;
}

export function NotebookCard({
  notebook,
  viewMode = 'grid',
  onToggleFavorite,
  onRename,
  onDuplicate,
  onArchive,
  onTrashOrDelete,
  onRestore,
}: NotebookCardProps) {
  const pageCount = notebook._count?.pages ?? 1;
  const isShared = (notebook._count?.shares ?? 0) > 0 || Boolean(notebook.sharedPermission);

  const MenuContent = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          aria-label="More options"
        >
          <MoreVertical className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {!notebook.isTrashed ? (
          <>
            <DropdownMenuItem onClick={() => onRename(notebook)}>
              <Edit3 className="h-3.5 w-3.5" /> Rename
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onDuplicate(notebook)}>
              <Copy className="h-3.5 w-3.5" /> Duplicate
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onArchive(notebook)}>
              <Archive className="h-3.5 w-3.5" />
              {notebook.isArchived ? 'Unarchive' : 'Archive'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => onTrashOrDelete(notebook)}
              className="text-destructive focus:bg-destructive/10 focus:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" /> Move to Trash
            </DropdownMenuItem>
          </>
        ) : (
          <>
            {onRestore && (
              <DropdownMenuItem onClick={() => onRestore(notebook)}>
                <RotateCcw className="h-3.5 w-3.5" /> Restore
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onClick={() => onTrashOrDelete(notebook)}
              className="text-destructive focus:bg-destructive/10 focus:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete Forever
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  if (viewMode === 'list') {
    return (
      <div className="group flex items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-3 transition-all hover:border-primary/40 hover:shadow-sm">
        <Link href={`/notebooks/${notebook.id}`} className="flex min-w-0 flex-1 items-center gap-3.5">
          <div
            className="flex h-11 w-9 shrink-0 items-center justify-center rounded-r-lg rounded-l-sm text-white shadow-xs"
            style={{ backgroundColor: notebook.coverColor }}
          >
            <BookOpen className="h-4 w-4 opacity-90" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="truncate font-medium text-sm">{notebook.title}</h3>
              {isShared && (
                <Badge variant="secondary" className="text-[10px] py-0">
                  <Users className="h-2.5 w-2.5" />
                  {notebook.sharedPermission || 'Shared'}
                </Badge>
              )}
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {notebook.description || `${pageCount} page${pageCount !== 1 ? 's' : ''}`}
            </p>
          </div>
        </Link>

        <div className="hidden items-center gap-4 text-xs text-muted-foreground sm:flex">
          <span>{pageCount} pages</span>
          <span>{formatRelativeDate(notebook.lastEditedAt)}</span>
          <span className="truncate max-w-[110px]">
            {notebook.owner?.name || notebook.owner?.email || 'You'}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onToggleFavorite(notebook)}
            className="rounded-lg p-1.5 hover:bg-accent"
            aria-label="Toggle favorite"
          >
            <Star
              className={cn(
                'h-4 w-4',
                notebook.isFavorite ? 'fill-amber-400 text-amber-500' : 'text-muted-foreground'
              )}
            />
          </button>
          {MenuContent}
        </div>
      </div>
    );
  }

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xs transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
      <Link href={`/notebooks/${notebook.id}`} className="block">
        <div
          className="relative flex h-36 flex-col justify-between p-4 text-white"
          style={{
            backgroundColor: notebook.coverColor,
            ...(notebook.coverImage
              ? {
                  backgroundImage: `linear-gradient(to top, rgba(0,0,0,0.65), rgba(0,0,0,0.15)), url(${resolveAssetUrl(notebook.coverImage)})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }
              : {}),
          }}
        >
          <div className="absolute inset-y-0 left-0 w-2.5 bg-black/20" />
          <div className="flex items-start justify-between pl-2">
            <span className="rounded-md bg-black/25 px-2 py-0.5 text-[10px] font-medium backdrop-blur-xs">
              {notebook.pageSize}
            </span>
            {isShared && (
              <span className="inline-flex items-center gap-1 rounded-md bg-white/20 px-2 py-0.5 text-[10px] font-medium backdrop-blur-xs">
                <Users className="h-2.5 w-2.5" />
                {notebook.sharedPermission || 'Shared'}
              </span>
            )}
          </div>
          <h3 className="pl-2 font-serif text-lg font-semibold leading-snug line-clamp-2 drop-shadow-xs">
            {notebook.title}
          </h3>
        </div>
      </Link>

      <div className="flex flex-1 flex-col justify-between p-3.5">
        <div>
          <p className="line-clamp-2 text-xs text-muted-foreground min-h-[2rem]">
            {notebook.description || 'Rich notes, stylus ink, and AI workspace.'}
          </p>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-2 truncate">
            <span className="font-medium text-foreground">{pageCount}p</span>
            <span>•</span>
            <span>{formatRelativeDate(notebook.lastEditedAt)}</span>
          </div>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => onToggleFavorite(notebook)}
              className="rounded-md p-1 hover:bg-accent"
              aria-label="Favorite notebook"
            >
              <Star
                className={cn(
                  'h-3.5 w-3.5',
                  notebook.isFavorite ? 'fill-amber-400 text-amber-500' : 'text-muted-foreground'
                )}
              />
            </button>
            {MenuContent}
          </div>
        </div>
      </div>
    </div>
  );
}
