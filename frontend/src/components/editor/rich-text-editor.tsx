'use client';

import React, { useEffect, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import FontFamily from '@tiptap/extension-font-family';
import TextAlign from '@tiptap/extension-text-align';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  CheckSquare,
  Code,
  Heading1,
  Heading2,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  Sigma,
  Sparkles,
  StickyNote,
  Strikethrough,
  Table as TableIcon,
  Underline as UnderlineIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { cn, resolveAssetUrl } from '@/lib/utils';

interface RichTextEditorProps {
  pageId: number;
  content: Record<string, unknown>;
  editable?: boolean;
  onChange: (json: Record<string, unknown>, plainText: string) => void;
  onAiAction: (action: string, selectedText: string) => void;
  onConvertToSticky: (selectedText: string) => void;
  externalInsertRef?: React.MutableRefObject<((text: string) => void) | null>;
}

export function RichTextEditor({
  pageId,
  content,
  editable = true,
  onChange,
  onAiAction,
  onConvertToSticky,
  externalInsertRef,
}: RichTextEditorProps) {
  const [selectedText, setSelectedText] = useState('');
  const [aiMenuOpen, setAiMenuOpen] = useState(false);

  const editor = useEditor({
    immediatelyRender: false,
    editable,
    extensions: [
      StarterKit,
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      FontFamily,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      Link.configure({ openOnClick: false }),
      Image,
      Placeholder.configure({
        placeholder: 'Start writing notes, paste research, or press "/" for formatting...',
      }),
    ],
    content,
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getJSON() as Record<string, unknown>, ed.getText());
    },
    onSelectionUpdate: ({ editor: ed }) => {
      const { from, to } = ed.state.selection;
      if (to > from) {
        setSelectedText(ed.state.doc.textBetween(from, to, ' '));
      } else {
        setSelectedText('');
        setAiMenuOpen(false);
      }
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(editable);
  }, [editor, editable]);

  // Reset content only when switching to a different pageId
  useEffect(() => {
    if (!editor) return;
    editor.commands.setContent(content || { type: 'doc', content: [{ type: 'paragraph' }] }, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageId, editor]);

  useEffect(() => {
    if (!externalInsertRef) return;
    externalInsertRef.current = (text: string) => {
      if (!editor) return;
      editor.chain().focus().insertContent(`\n${text}\n`).run();
    };
  }, [editor, externalInsertRef]);

  if (!editor) return null;

  const uploadInlineImage = async (file: File) => {
    const form = new FormData();
    form.append('image', file);
    try {
      const res = await api.post<{ url: string }>('/pages/upload-image', form);
      const url = resolveAssetUrl(res.data.url);
      if (url) {
        editor.chain().focus().setImage({ src: url }).run();
      }
    } catch {
      toast.error('Image upload failed');
    }
  };

  const ToolbarBtn = ({
    active,
    onClick,
    title,
    children,
  }: {
    active?: boolean;
    onClick: () => void;
    title: string;
    children: React.ReactNode;
  }) => (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={cn(
        'rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
        active && 'bg-primary/15 text-primary'
      )}
    >
      {children}
    </button>
  );

  return (
    <div className="relative flex flex-col">
      {editable && (
        <div className="mb-3 flex flex-wrap items-center gap-0.5 rounded-xl border border-border bg-card/90 px-2 py-1.5 shadow-xs backdrop-blur-xs">
          <select
            onChange={(e) => {
              if (e.target.value) editor.chain().focus().setFontFamily(e.target.value).run();
            }}
            className="h-7 rounded-md border border-border bg-transparent px-1.5 text-xs"
            defaultValue=""
            title="Font Family"
          >
            <option value="">Font</option>
            <option value="Inter, sans-serif">Sans (Inter)</option>
            <option value="Newsreader, Georgia, serif">Editorial Serif</option>
            <option value="JetBrains Mono, monospace">Monospace</option>
          </select>

          <select
            onChange={(e) => {
              const size = e.target.value;
              if (!size) return;
              if (size === 'h1') editor.chain().focus().toggleHeading({ level: 1 }).run();
              else if (size === 'h2') editor.chain().focus().toggleHeading({ level: 2 }).run();
              else if (size === 'h3') editor.chain().focus().toggleHeading({ level: 3 }).run();
              else editor.chain().focus().setParagraph().run();
            }}
            className="h-7 rounded-md border border-border bg-transparent px-1.5 text-xs"
            defaultValue="p"
            title="Text Scale"
          >
            <option value="p">Normal (14px)</option>
            <option value="h3">Medium (18px)</option>
            <option value="h2">Large (22px)</option>
            <option value="h1">Title (30px)</option>
          </select>

          <div className="mx-1 h-4 w-px bg-border" />

          <ToolbarBtn
            active={editor.isActive('heading', { level: 1 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
            title="Heading 1"
          >
            <Heading1 className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('heading', { level: 2 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            title="Heading 2"
          >
            <Heading2 className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('bold')}
            onClick={() => editor.chain().focus().toggleBold().run()}
            title="Bold (Ctrl+B)"
          >
            <Bold className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('italic')}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            title="Italic (Ctrl+I)"
          >
            <Italic className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('underline')}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            title="Underline (Ctrl+U)"
          >
            <UnderlineIcon className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('strike')}
            onClick={() => editor.chain().focus().toggleStrike().run()}
            title="Strikethrough"
          >
            <Strikethrough className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('highlight')}
            onClick={() => editor.chain().focus().toggleHighlight({ color: '#FEF08A' }).run()}
            title="Highlight"
          >
            <Highlighter className="h-3.5 w-3.5" />
          </ToolbarBtn>

          <input
            type="color"
            title="Text Color"
            onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
            className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0.5"
          />

          <div className="mx-1 h-4 w-px bg-border" />

          <ToolbarBtn
            active={editor.isActive({ textAlign: 'left' })}
            onClick={() => editor.chain().focus().setTextAlign('left').run()}
            title="Align Left"
          >
            <AlignLeft className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive({ textAlign: 'center' })}
            onClick={() => editor.chain().focus().setTextAlign('center').run()}
            title="Align Center"
          >
            <AlignCenter className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive({ textAlign: 'right' })}
            onClick={() => editor.chain().focus().setTextAlign('right').run()}
            title="Align Right"
          >
            <AlignRight className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive({ textAlign: 'justify' })}
            onClick={() => editor.chain().focus().setTextAlign('justify').run()}
            title="Justify"
          >
            <AlignJustify className="h-3.5 w-3.5" />
          </ToolbarBtn>

          <div className="mx-1 h-4 w-px bg-border" />

          <ToolbarBtn
            active={editor.isActive('bulletList')}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            title="Bullet List"
          >
            <List className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('orderedList')}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            title="Numbered List"
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('taskList')}
            onClick={() => editor.chain().focus().toggleTaskList().run()}
            title="Checklist"
          >
            <CheckSquare className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('blockquote')}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            title="Quote"
          >
            <Quote className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive('codeBlock')}
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            title="Code Block"
          >
            <Code className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            onClick={() => {
              const expr = window.prompt('Enter mathematical expression (e.g., E = mc^2 or \\int_0^1 x^2 dx)');
              if (expr) {
                editor.chain().focus().insertContent(` $$${expr}$$ `).run();
              }
            }}
            title="Insert Math Expression"
          >
            <Sigma className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            onClick={() =>
              editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
            }
            title="Insert Table"
          >
            <TableIcon className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            onClick={() => {
              const url = window.prompt('Enter URL');
              if (url) editor.chain().focus().setLink({ href: url }).run();
            }}
            title="Insert Link"
          >
            <Link2 className="h-3.5 w-3.5" />
          </ToolbarBtn>

          <label
            title="Insert Inline Image"
            className="cursor-pointer rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void uploadInlineImage(f);
              }}
            />
          </label>

          {selectedText.trim().length > 0 && (
            <div className="ml-auto flex items-center gap-1">
              <button
                type="button"
                onClick={() => onConvertToSticky(selectedText)}
                className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-1 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/25"
              >
                <StickyNote className="h-3 w-3" /> Sticky
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAiMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground shadow-xs"
                >
                  <Sparkles className="h-3 w-3" /> Ask AI
                </button>
                {aiMenuOpen && (
                  <div className="absolute right-0 top-8 z-40 max-h-72 w-56 overflow-y-auto rounded-xl border border-border bg-card p-1.5 shadow-xl">
                    {[
                      { id: 'explain', label: 'Explain this' },
                      { id: 'simplify', label: 'Simplify language' },
                      { id: 'example', label: 'Give an example' },
                      { id: 'summarize', label: 'Summarize' },
                      { id: 'expand', label: 'Expand idea' },
                      { id: 'related_concepts', label: 'Find related concepts' },
                      { id: 'translate', label: 'Translate (Spanish)' },
                      { id: 'improve_writing', label: 'Improve writing' },
                      { id: 'fix_grammar', label: 'Fix grammar' },
                      { id: 'rewrite_professional', label: 'Rewrite professionally' },
                      { id: 'change_tone', label: 'Academic tone' },
                      { id: 'outline', label: 'Generate outline' },
                      { id: 'continue_writing', label: 'Continue writing' },
                      { id: 'flashcards', label: 'Create flashcards' },
                      { id: 'quiz', label: 'Generate quiz questions' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setAiMenuOpen(false);
                          onAiAction(opt.id, selectedText);
                        }}
                        className="flex w-full items-center rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-accent"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <EditorContent editor={editor} className="prose-sm max-w-none px-1 py-2 text-slate-900 dark:text-slate-900" />
    </div>
  );
}
