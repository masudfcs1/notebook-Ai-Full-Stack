'use client';

import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  Copy,
  FilePlus,
  History,
  Mic,
  MicOff,
  Paperclip,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  StickyNote,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Wand2,
} from 'lucide-react';
import { api, getStoredAccessToken } from '@/services/api';
import { API_URL, cn, resolveAssetUrl } from '@/lib/utils';
import { AiConversation, AiMessage, VoiceNote } from '@/types/inkfolio';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/card';

interface AiAssistantPanelProps {
  notebookId: number;
  currentPageId?: number;
  onInsertIntoPage: (text: string) => void;
  onSaveAsSticky: (text: string, kind?: 'ai' | 'research') => void;
  onCreatePageFromAi: (title: string, content: string) => Promise<void>;
  onGetCanvasSnapshot?: () => string | null;
  pendingPrompt?: { text: string; key: number } | null;
}

const SUGGESTED_PROMPTS = [
  'Summarize the key points on this page',
  'Extract concrete action items and next steps',
  'Turn these notes into study questions',
  'Identify concepts that need deeper explanation',
];

export function AiAssistantPanel({
  notebookId,
  currentPageId,
  onInsertIntoPage,
  onSaveAsSticky,
  onCreatePageFromAi,
  onGetCanvasSnapshot,
  pendingPrompt,
}: AiAssistantPanelProps) {
  const [tab, setTab] = useState<'chat' | 'voice'>('chat');
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeConv, setActiveConv] = useState<AiConversation | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [attachmentText, setAttachmentText] = useState('');
  const [attachmentName, setAttachmentName] = useState('');

  // Voice recording state
  const [voiceNotes, setVoiceNotes] = useState<VoiceNote[]>([]);
  const [recordingState, setRecordingState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [voiceSearch, setVoiceSearch] = useState('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = async () => {
    try {
      const res = await api.get<AiConversation[]>(`/ai/conversations?notebookId=${notebookId}`);
      setConversations(res.data);
      if (res.data.length > 0 && !activeConv) {
        const detail = await api.get<AiConversation>(`/ai/conversations/${res.data[0].id}`);
        setActiveConv(detail.data);
      }
    } catch {
      // ignore
    }
  };

  const loadVoiceNotes = async () => {
    try {
      const qs = voiceSearch.trim()
        ? `?notebookId=${notebookId}&search=${encodeURIComponent(voiceSearch.trim())}`
        : `?notebookId=${notebookId}`;
      const res = await api.get<VoiceNote[]>(`/voice-notes${qs}`);
      setVoiceNotes(res.data);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadConversations();
    void loadVoiceNotes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notebookId]);

  useEffect(() => {
    void loadVoiceNotes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceSearch]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConv?.messages, streamingText]);

  useEffect(() => {
    if (pendingPrompt?.text) {
      setTab('chat');
      setInput(pendingPrompt.text);
    }
  }, [pendingPrompt]);

  const startNewConversation = async () => {
    try {
      const res = await api.post<AiConversation>('/ai/conversations', {
        notebookId,
        title: 'New AI Conversation',
      });
      setActiveConv(res.data);
      setConversations((prev) => [res.data, ...prev]);
      setShowHistory(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not start conversation');
    }
  };

  const selectConversation = async (id: number) => {
    const res = await api.get<AiConversation>(`/ai/conversations/${id}`);
    setActiveConv(res.data);
    setShowHistory(false);
  };

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || sending) return;

    setSending(true);
    setStreamingText('');
    if (!textOverride) setInput('');

    try {
      let convId = activeConv?.id;
      if (!convId) {
        const created = await api.post<AiConversation>('/ai/conversations', {
          notebookId,
          title: content.slice(0, 60),
        });
        convId = created.data.id;
        setActiveConv(created.data);
        setConversations((prev) => [created.data, ...prev]);
      }

      // Optimistic user bubble
      const tempUserMsg: AiMessage = {
        id: Date.now(),
        uuid: 'temp',
        conversationId: convId,
        role: 'USER',
        content,
        citations: [],
        feedback: null,
        createdAt: new Date().toISOString(),
      };
      setActiveConv((prev) =>
        prev ? { ...prev, messages: [...(prev.messages ?? []), tempUserMsg] } : prev
      );

      const token = getStoredAccessToken();
      const response = await fetch(`${API_URL}/ai/conversations/${convId}/messages`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          content,
          pageId: currentPageId,
          attachmentText: attachmentText || undefined,
          stream: true,
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error('AI request failed');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';
        for (const evt of events) {
          if (!evt.startsWith('data: ')) continue;
          const payload = JSON.parse(evt.slice(6)) as {
            type: string;
            delta?: string;
            data?: { userMessage: AiMessage; assistantMessage: AiMessage };
          };
          if (payload.type === 'delta' && payload.delta) {
            setStreamingText((prev) => prev + payload.delta);
          } else if (payload.type === 'done' && payload.data) {
            const { userMessage, assistantMessage } = payload.data;
            setStreamingText('');
            setActiveConv((prev) =>
              prev
                ? {
                    ...prev,
                    messages: [
                      ...(prev.messages ?? []).filter((m) => m.uuid !== 'temp'),
                      userMessage,
                      assistantMessage,
                    ],
                  }
                : prev
            );
          }
        }
      }
      setAttachmentText('');
      setAttachmentName('');
    } catch (err) {
      setStreamingText('');
      toast.error(err instanceof Error ? err.message : 'AI message failed');
    } finally {
      setSending(false);
    }
  };

  const handleAnalyzeDrawing = async (mode: 'diagram' | 'handwriting' | 'equation') => {
    const snapshot = onGetCanvasSnapshot?.();
    if (!snapshot) {
      toast.error('Nothing drawn on the canvas yet');
      return;
    }
    setSending(true);
    try {
      const res = await api.post<{ content: string; requiresProvider?: boolean }>(
        '/ai/analyze-diagram',
        { imageDataUrl: snapshot, mode, notebookId }
      );
      if (res.data.requiresProvider) {
        toast.info(res.data.content);
      } else {
        onSaveAsSticky(res.data.content, 'ai');
        toast.success('Canvas analysis saved as sticky note');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Canvas analysis failed');
    } finally {
      setSending(false);
    }
  };

  const handleFileAttach = async (file: File) => {
    if (file.type === 'text/plain' || file.name.endsWith('.md')) {
      const text = await file.text();
      setAttachmentText(text.slice(0, 20000));
      setAttachmentName(file.name);
      toast.success(`Attached "${file.name}"`);
    } else {
      const form = new FormData();
      form.append('file', file);
      form.append('notebookId', String(notebookId));
      try {
        const res = await api.post<{ title: string; extractedText: string }>(
          '/documents/upload',
          form
        );
        setAttachmentText(res.data.extractedText.slice(0, 20000));
        setAttachmentName(res.data.title);
        toast.success(`Uploaded & attached "${res.data.title}"`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Attachment upload failed');
      }
    }
  };

  const setFeedback = async (msgId: number, fb: 'UP' | 'DOWN') => {
    const res = await api.patch<AiMessage>(`/ai/messages/${msgId}/feedback`, { feedback: fb });
    setActiveConv((prev) =>
      prev
        ? {
            ...prev,
            messages: prev.messages?.map((m) => (m.id === msgId ? { ...m, feedback: res.data.feedback } : m)),
          }
        : prev
    );
  };

  // --- VOICE RECORDING (MediaRecorder + optional Web Speech Live Transcript + Fish Audio) ---
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      setLiveTranscript('');
      setRecordSeconds(0);

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) clearInterval(timerRef.current);
        recognitionRef.current?.stop();

        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const form = new FormData();
        form.append('audio', blob, `voice-${Date.now()}.webm`);
        form.append('notebookId', String(notebookId));
        if (currentPageId) form.append('pageId', String(currentPageId));
        form.append('durationSeconds', String(recordSeconds));
        if (liveTranscript.trim()) form.append('liveTranscript', liveTranscript.trim());

        try {
          const res = await api.post<VoiceNote>('/voice-notes/upload', form);
          toast.success('Voice recording saved');
          setVoiceNotes((prev) => [res.data, ...prev]);
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Failed to save audio');
        }
      };

      recorder.start(500);
      mediaRecorderRef.current = recorder;
      setRecordingState('recording');

      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);

      // Browser Web Speech API for live preview when available
      const SpeechRec =
        (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
          .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => unknown })
          .webkitSpeechRecognition;

      if (SpeechRec) {
        try {
          const rec = new SpeechRec() as {
            continuous: boolean;
            interimResults: boolean;
            onresult: (evt: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void;
            start: () => void;
            stop: () => void;
          };
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (evt) => {
            let txt = '';
            for (let i = 0; i < evt.results.length; i += 1) {
              txt += evt.results[i][0].transcript + ' ';
            }
            setLiveTranscript(txt.trim());
          };
          rec.start();
          recognitionRef.current = rec;
        } catch {
          // Optional browser live transcript
        }
      }
    } catch {
      toast.error('Microphone permission denied or unavailable');
    }
  };

  const pauseOrResumeRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (recordingState === 'recording') {
      rec.pause();
      if (timerRef.current) clearInterval(timerRef.current);
      setRecordingState('paused');
    } else if (recordingState === 'paused') {
      rec.resume();
      timerRef.current = setInterval(() => setRecordSeconds((s) => s + 1), 1000);
      setRecordingState('recording');
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setRecordingState('idle');
  };

  const transcribeWithFishAudio = async (noteId: number) => {
    try {
      const res = await api.post<{ voiceNote: VoiceNote; provider: string }>(
        `/voice-notes/${noteId}/transcribe`,
        {}
      );
      setVoiceNotes((prev) => prev.map((v) => (v.id === noteId ? res.data.voiceNote : v)));
      toast.success(`Transcribed with ${res.data.provider}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Transcription failed');
      void loadVoiceNotes();
    }
  };

  const summarizeVoice = async (noteId: number) => {
    try {
      const res = await api.post<{ voiceNote: VoiceNote }>(`/voice-notes/${noteId}/summarize`, {});
      setVoiceNotes((prev) => prev.map((v) => (v.id === noteId ? res.data.voiceNote : v)));
      toast.success('Summary & action items extracted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Summarization failed');
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* Sub-tabs */}
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <div className="flex gap-1 rounded-lg bg-muted p-0.5">
          <button
            onClick={() => setTab('chat')}
            className={cn(
              'rounded-md px-2.5 py-1 text-xs font-medium',
              tab === 'chat' ? 'bg-card shadow-xs text-foreground' : 'text-muted-foreground'
            )}
          >
            <Sparkles className="mr-1 inline h-3 w-3 text-primary" />
            AI Chat
          </button>
          <button
            onClick={() => setTab('voice')}
            className={cn(
              'rounded-md px-2.5 py-1 text-xs font-medium',
              tab === 'voice' ? 'bg-card shadow-xs text-foreground' : 'text-muted-foreground'
            )}
          >
            <Mic className="mr-1 inline h-3 w-3 text-rose-500" />
            Voice Notes ({voiceNotes.length})
          </button>
        </div>

        {tab === 'chat' && (
          <div className="flex items-center gap-1">
            <button
              onClick={() => setShowHistory((v) => !v)}
              title="Conversation History"
              className="rounded-md p-1.5 text-muted-foreground hover:bg-accent"
            >
              <History className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => void startNewConversation()}
              title="New Conversation"
              className="rounded-md p-1.5 text-muted-foreground hover:bg-accent"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {tab === 'chat' ? (
        <>
          {/* Diagram / Handwriting Vision Shortcuts */}
          <div className="flex flex-wrap gap-1 border-b border-border bg-muted/30 px-3 py-1.5">
            <button
              type="button"
              onClick={() => void handleAnalyzeDrawing('diagram')}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[11px] font-medium hover:bg-accent"
            >
              <Wand2 className="h-3 w-3 text-primary" /> Explain Canvas Diagram
            </button>
            <button
              type="button"
              onClick={() => void handleAnalyzeDrawing('handwriting')}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[11px] font-medium hover:bg-accent"
            >
              OCR Ink
            </button>
          </div>

          {showHistory ? (
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              <p className="text-xs font-semibold text-muted-foreground mb-2">
                Notebook Conversations
              </p>
              {conversations.map((c) => (
                <div
                  key={c.id}
                  className={cn(
                    'flex items-center justify-between rounded-lg border p-2 text-xs cursor-pointer hover:bg-accent',
                    activeConv?.id === c.id && 'border-primary bg-primary/5'
                  )}
                  onClick={() => void selectConversation(c.id)}
                >
                  <span className="truncate font-medium">{c.title}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void api.delete(`/ai/conversations/${c.id}`).then(() => {
                        setConversations((prev) => prev.filter((item) => item.id !== c.id));
                        if (activeConv?.id === c.id) setActiveConv(null);
                      });
                    }}
                    className="p-1 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {(!activeConv?.messages || activeConv.messages.length === 0) && !streamingText && (
                <div className="space-y-3 pt-2">
                  <p className="text-xs text-muted-foreground">
                    Ask anything about this notebook, current page, or linked PDFs.
                  </p>
                  <div className="space-y-1.5">
                    {SUGGESTED_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        onClick={() => void sendMessage(prompt)}
                        className="w-full rounded-xl border border-border bg-card p-2.5 text-left text-xs hover:border-primary/40 hover:bg-accent"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeConv?.messages?.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    'rounded-xl p-3 text-xs leading-relaxed',
                    msg.role === 'USER'
                      ? 'ml-6 bg-primary text-primary-foreground'
                      : 'mr-2 border border-border bg-card'
                  )}
                >
                  <div className="whitespace-pre-wrap">{msg.content}</div>

                  {msg.role === 'ASSISTANT' && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                      <button
                        onClick={() => {
                          void navigator.clipboard.writeText(msg.content);
                          toast.success('Copied');
                        }}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-accent hover:text-foreground"
                        title="Copy"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => {
                          const prevUser = [...(activeConv.messages ?? [])]
                            .reverse()
                            .find((m) => m.role === 'USER');
                          if (prevUser) void sendMessage(prevUser.content);
                        }}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-accent hover:text-foreground"
                        title="Regenerate"
                      >
                        <RefreshCw className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => void setFeedback(msg.id, 'UP')}
                        className={cn(
                          'rounded p-0.5 hover:bg-accent',
                          msg.feedback === 'UP' && 'text-emerald-600'
                        )}
                      >
                        <ThumbsUp className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => void setFeedback(msg.id, 'DOWN')}
                        className={cn(
                          'rounded p-0.5 hover:bg-accent',
                          msg.feedback === 'DOWN' && 'text-rose-600'
                        )}
                      >
                        <ThumbsDown className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => onSaveAsSticky(msg.content, 'ai')}
                        className="ml-auto inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25"
                      >
                        <StickyNote className="h-3 w-3" /> Sticky
                      </button>
                      <button
                        onClick={() => onInsertIntoPage(msg.content)}
                        className="inline-flex items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 text-primary hover:bg-primary/20"
                      >
                        Insert
                      </button>
                      <button
                        onClick={() =>
                          void onCreatePageFromAi('AI Notes', msg.content)
                        }
                        className="inline-flex items-center gap-1 rounded bg-secondary px-1.5 py-0.5 hover:bg-accent"
                        title="Create new page from response"
                      >
                        <FilePlus className="h-3 w-3" /> Page
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {streamingText && (
                <div className="mr-2 rounded-xl border border-border bg-card p-3 text-xs whitespace-pre-wrap">
                  {streamingText}
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}

          {/* Input Bar */}
          <div className="border-t border-border p-3 space-y-2">
            {attachmentName && (
              <div className="flex items-center justify-between rounded-md bg-primary/10 px-2 py-1 text-[11px] text-primary">
                <span className="truncate">Attached: {attachmentName}</span>
                <button
                  onClick={() => {
                    setAttachmentName('');
                    setAttachmentText('');
                  }}
                >
                  ×
                </button>
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage();
              }}
              className="flex items-center gap-1.5"
            >
              <label
                title="Attach file or PDF"
                className="cursor-pointer rounded-lg border border-border p-2 text-muted-foreground hover:bg-accent"
              >
                <Paperclip className="h-4 w-4" />
                <input
                  type="file"
                  accept=".pdf,.txt,.md,image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileAttach(f);
                  }}
                />
              </label>
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask AI about this notebook..."
                className="h-9 text-xs"
              />
              <Button type="submit" size="icon" disabled={sending || !input.trim()}>
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </div>
        </>
      ) : (
        /* VOICE NOTES & FISH AUDIO STT TAB */
        <div className="flex flex-1 flex-col overflow-hidden p-3 space-y-3">
          <div className="rounded-xl border border-border bg-card p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">
                {recordingState === 'idle'
                  ? 'Voice Recorder (Fish Audio STT)'
                  : recordingState === 'paused'
                    ? `Paused • ${recordSeconds}s`
                    : `Recording • ${recordSeconds}s`}
              </span>
              {recordingState !== 'idle' && (
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" />
              )}
            </div>

            <div className="flex items-center gap-2">
              {recordingState === 'idle' ? (
                <Button size="sm" onClick={() => void startRecording()} className="w-full">
                  <Mic className="h-3.5 w-3.5" /> Start Recording
                </Button>
              ) : (
                <>
                  <Button size="sm" variant="outline" onClick={pauseOrResumeRecording} className="flex-1">
                    {recordingState === 'paused' ? (
                      <>
                        <Play className="h-3.5 w-3.5" /> Resume
                      </>
                    ) : (
                      <>
                        <Pause className="h-3.5 w-3.5" /> Pause
                      </>
                    )}
                  </Button>
                  <Button size="sm" variant="destructive" onClick={stopRecording} className="flex-1">
                    <Square className="h-3.5 w-3.5" /> Stop & Save
                  </Button>
                </>
              )}
            </div>

            {liveTranscript && (
              <div className="rounded-lg bg-muted p-2 text-[11px] text-muted-foreground">
                Live preview: {liveTranscript}
              </div>
            )}
          </div>

          <Input
            value={voiceSearch}
            onChange={(e) => setVoiceSearch(e.target.value)}
            placeholder="Search voice transcripts..."
            className="h-8 text-xs"
          />

          <div className="flex-1 space-y-2.5 overflow-y-auto">
            {voiceNotes.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                <MicOff className="mx-auto mb-2 h-6 w-6 opacity-40" />
                No voice notes in this notebook yet.
              </div>
            ) : (
              voiceNotes.map((vn) => (
                <div key={vn.id} className="rounded-xl border border-border bg-card p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      defaultValue={vn.title}
                      onBlur={(e) => {
                        if (e.target.value.trim() && e.target.value !== vn.title) {
                          void api.patch(`/voice-notes/${vn.id}`, {
                            title: e.target.value.trim(),
                          });
                        }
                      }}
                      className="font-semibold bg-transparent outline-none focus:underline flex-1 truncate"
                    />
                    <Badge variant={vn.status === 'READY' ? 'success' : vn.status === 'FAILED' ? 'destructive' : 'secondary'}>
                      {vn.status}
                    </Badge>
                  </div>

                  <audio controls src={resolveAssetUrl(vn.audioUrl)} className="h-8 w-full" />

                  {vn.transcript && (
                    <p className="rounded-lg bg-muted/60 p-2 text-[11px] whitespace-pre-wrap">
                      {vn.transcript}
                    </p>
                  )}

                  {vn.summary && (
                    <div className="rounded-lg border border-primary/20 bg-primary/5 p-2 text-[11px] whitespace-pre-wrap">
                      {vn.summary}
                    </div>
                  )}

                  {vn.errorMessage && (
                    <p className="text-[11px] text-destructive">{vn.errorMessage}</p>
                  )}

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() => void transcribeWithFishAudio(vn.id)}
                    >
                      Transcribe
                    </Button>
                    {vn.transcript && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-[11px]"
                          onClick={() => void summarizeVoice(vn.id)}
                        >
                          Summarize
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-7 text-[11px]"
                          onClick={() => onInsertIntoPage(vn.transcript || '')}
                        >
                          Insert Transcript
                        </Button>
                      </>
                    )}
                    <button
                      onClick={() =>
                        void api.delete(`/voice-notes/${vn.id}`).then(() => {
                          setVoiceNotes((prev) => prev.filter((x) => x.id !== vn.id));
                        })
                      }
                      className="ml-auto p-1 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
