'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { toast } from 'sonner';
import {
  CalendarClock,
  CheckCircle2,
  Copy,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { api } from '@/services/api';
import { cn, formatRelativeDate } from '@/lib/utils';
import { Automation, Notebook, TaskItem } from '@/types/inkfolio';
import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Badge, Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Modal } from '@/components/ui/modal';

function AutomationsInner() {
  const [tab, setTab] = useState<'automations' | 'tasks'>('automations');
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [taskView, setTaskView] = useState<'list' | 'kanban' | 'calendar'>('kanban');

  // Create Automation Modal
  const [autoModal, setAutoModal] = useState(false);
  const [autoName, setAutoName] = useState('');
  const [autoDesc, setAutoDesc] = useState('');
  const [autoInstructions, setAutoInstructions] = useState('');
  const [autoSourceId, setAutoSourceId] = useState('');
  const [autoOutputId, setAutoOutputId] = useState('');
  const [autoFreq, setAutoFreq] = useState<'ONCE' | 'DAILY' | 'WEEKLY' | 'MONTHLY'>('DAILY');
  const [autoTime, setAutoTime] = useState('09:00');
  const [autoTz, setAutoTz] = useState('UTC');

  // Create Task Modal
  const [taskModal, setTaskModal] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskPriority, setTaskPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('MEDIUM');
  const [taskDue, setTaskDue] = useState('');
  const [taskNotebookId, setTaskNotebookId] = useState('');

  const loadAll = async () => {
    try {
      const [aRes, tRes, nbRes] = await Promise.all([
        api.get<Automation[]>('/automations'),
        api.get<TaskItem[]>('/tasks'),
        api.get<Notebook[]>('/notebooks?view=all&limit=50'),
      ]);
      setAutomations(aRes.data);
      setTasks(tRes.data);
      setNotebooks(nbRes.data);
      setAutoTz(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    } catch {
      toast.error('Failed to load automations & tasks');
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const createAutomation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/automations', {
        name: autoName.trim(),
        description: autoDesc.trim() || undefined,
        instructions: autoInstructions.trim(),
        sourceNotebookId: autoSourceId ? Number(autoSourceId) : null,
        outputNotebookId: autoOutputId ? Number(autoOutputId) : null,
        frequency: autoFreq,
        timeOfDay: autoTime,
        timezone: autoTz,
        status: 'ACTIVE',
      });
      toast.success('Scheduled automation created');
      setAutoModal(false);
      setAutoName('');
      setAutoDesc('');
      setAutoInstructions('');
      void loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create automation');
    }
  };

  const runAutomationNow = async (id: number) => {
    try {
      toast.info('Running automation...');
      await api.post(`/automations/${id}/run`, {});
      toast.success('Automation run completed');
      void loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Run failed');
    }
  };

  const createTask = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/tasks', {
        title: taskTitle.trim(),
        description: taskDesc.trim() || undefined,
        priority: taskPriority,
        dueDate: taskDue ? new Date(taskDue).toISOString() : null,
        notebookId: taskNotebookId ? Number(taskNotebookId) : null,
      });
      toast.success('Task added');
      setTaskModal(false);
      setTaskTitle('');
      setTaskDesc('');
      void loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create task');
    }
  };

  const updateTaskStatus = async (task: TaskItem, status: TaskItem['status']) => {
    await api.patch(`/tasks/${task.id}`, { status });
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status } : t)));
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-serif text-2xl font-semibold">Tasks & AI Automation Center</h1>
            <p className="text-sm text-muted-foreground">
              Schedule autonomous recurring AI briefings or organize notebook action items.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Tabs value={tab} onValueChange={(v: string) => setTab(v as typeof tab)}>
              <TabsList>
                <TabsTrigger value="automations">
                  <CalendarClock className="h-3.5 w-3.5" />
                  AI Scheduler ({automations.length})
                </TabsTrigger>
                <TabsTrigger value="tasks">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Tasks ({tasks.length})
                </TabsTrigger>
              </TabsList>
            </Tabs>
            <Button
              onClick={() => (tab === 'automations' ? setAutoModal(true) : setTaskModal(true))}
            >
              <Plus className="h-4 w-4" />
              {tab === 'automations' ? 'New Schedule' : 'New Task'}
            </Button>
          </div>
        </div>

        {tab === 'automations' ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              {[
                {
                  label: 'Active',
                  value: automations.filter((a) => a.status === 'ACTIVE').length,
                },
                {
                  label: 'Paused',
                  value: automations.filter((a) => a.status === 'PAUSED').length,
                },
                {
                  label: 'Recent Runs',
                  value: automations.reduce((acc, a) => acc + (a.runs?.length ?? 0), 0),
                },
                {
                  label: 'Failed Runs',
                  value: automations.reduce(
                    (acc, a) => acc + (a.runs?.filter((r) => r.status === 'FAILED').length ?? 0),
                    0
                  ),
                },
              ].map((stat) => (
                <Card key={stat.label} className="p-4">
                  <p className="text-xs text-muted-foreground">{stat.label}</p>
                  <p className="mt-1 text-2xl font-semibold">{stat.value}</p>
                </Card>
              ))}
            </div>

            {automations.length === 0 ? (
              <Card className="p-12 text-center">
                <CalendarClock className="mx-auto h-10 w-10 text-muted-foreground/50" />
                <h3 className="mt-3 font-medium">No scheduled AI tasks yet</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Automate daily AI news briefings, weekly notebook summaries, or meeting prep.
                </p>
                <Button className="mt-4" onClick={() => setAutoModal(true)}>
                  <Plus className="h-4 w-4" /> Create First Automation
                </Button>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {automations.map((auto) => (
                  <Card key={auto.id} className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold">{auto.name}</h3>
                          <Badge variant={auto.status === 'ACTIVE' ? 'success' : 'secondary'}>
                            {auto.status}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {auto.frequency} at {auto.timeOfDay} ({auto.timezone})
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          title="Run now"
                          onClick={() => void runAutomationNow(auto.id)}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          title={auto.status === 'ACTIVE' ? 'Pause' : 'Resume'}
                          onClick={() =>
                            void api
                              .post(`/automations/${auto.id}/toggle`, {})
                              .then(() => loadAll())
                          }
                        >
                          {auto.status === 'ACTIVE' ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          title="Duplicate"
                          onClick={() =>
                            void api
                              .post(`/automations/${auto.id}/duplicate`, {})
                              .then(() => loadAll())
                          }
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() =>
                            void api.delete(`/automations/${auto.id}`).then(() => loadAll())
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    <p className="rounded-xl bg-muted/40 p-3 text-xs text-muted-foreground">
                      {auto.instructions}
                    </p>

                    <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                      {auto.sourceNotebook && <span>Source: {auto.sourceNotebook.title}</span>}
                      {auto.outputNotebook && <span>Output: {auto.outputNotebook.title}</span>}
                      {auto.nextRunAt && <span>Next run: {new Date(auto.nextRunAt).toLocaleString()}</span>}
                    </div>

                    {auto.runs && auto.runs.length > 0 && (
                      <div className="border-t border-border pt-2.5 space-y-1.5">
                        <p className="text-[11px] font-semibold text-muted-foreground">
                          Execution Logs
                        </p>
                        {auto.runs.slice(0, 3).map((r) => (
                          <div
                            key={r.id}
                            className="flex items-center justify-between text-[11px] rounded-lg bg-muted/30 px-2.5 py-1.5"
                          >
                            <span className="truncate flex-1">
                              {r.status === 'SUCCESS'
                                ? r.outputSummary?.slice(0, 70) || 'Completed'
                                : r.errorMessage || 'Failed'}
                            </span>
                            <div className="flex items-center gap-2 ml-2">
                              <Badge variant={r.status === 'SUCCESS' ? 'success' : 'destructive'}>
                                {r.status}
                              </Badge>
                              <span className="text-muted-foreground">
                                {formatRelativeDate(r.startedAt)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* TASKS & KANBAN */
          <div className="space-y-4">
            <div className="flex justify-end gap-1.5">
              <Button
                size="sm"
                variant={taskView === 'kanban' ? 'default' : 'outline'}
                onClick={() => setTaskView('kanban')}
              >
                Kanban Board
              </Button>
              <Button
                size="sm"
                variant={taskView === 'list' ? 'default' : 'outline'}
                onClick={() => setTaskView('list')}
              >
                List View
              </Button>
              <Button
                size="sm"
                variant={taskView === 'calendar' ? 'default' : 'outline'}
                onClick={() => setTaskView('calendar')}
              >
                Calendar
              </Button>
            </div>

            {taskView === 'kanban' ? (
              <div className="grid gap-4 md:grid-cols-3">
                {(['TODO', 'IN_PROGRESS', 'DONE'] as const).map((col) => (
                  <Card key={col} className="p-4 space-y-3 bg-muted/30">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider">
                        {col.replace('_', ' ')}
                      </h3>
                      <Badge variant="secondary">
                        {tasks.filter((t) => t.status === col).length}
                      </Badge>
                    </div>
                    <div className="space-y-2.5">
                      {tasks
                        .filter((t) => t.status === col)
                        .map((t) => (
                          <div
                            key={t.id}
                            className="rounded-xl border border-border bg-card p-3 space-y-2 shadow-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-sm font-medium">{t.title}</span>
                              <button
                                onClick={() =>
                                  void api.delete(`/tasks/${t.id}`).then(() => loadAll())
                                }
                                className="text-muted-foreground hover:text-destructive"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            {t.description && (
                              <p className="text-xs text-muted-foreground">{t.description}</p>
                            )}
                            <div className="flex items-center justify-between pt-1">
                              <Badge
                                variant={
                                  t.priority === 'URGENT' || t.priority === 'HIGH'
                                    ? 'warning'
                                    : 'outline'
                                }
                              >
                                {t.priority}
                              </Badge>
                              <select
                                value={t.status}
                                onChange={(e) =>
                                  void updateTaskStatus(t, e.target.value as TaskItem['status'])
                                }
                                className="h-6 rounded border border-input bg-card px-1.5 text-[11px]"
                              >
                                <option value="TODO">To Do</option>
                                <option value="IN_PROGRESS">In Progress</option>
                                <option value="DONE">Done</option>
                              </select>
                            </div>
                          </div>
                        ))}
                    </div>
                  </Card>
                ))}
              </div>
            ) : taskView === 'list' ? (
              <Card className="divide-y divide-border">
                {tasks.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-3 p-3.5 text-sm">
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={t.status === 'DONE'}
                        onChange={(e) =>
                          void updateTaskStatus(t, e.target.checked ? 'DONE' : 'TODO')
                        }
                      />
                      <div>
                        <p className={cn('font-medium', t.status === 'DONE' && 'line-through opacity-60')}>
                          {t.title}
                        </p>
                        {t.dueDate && (
                          <p className="text-xs text-muted-foreground">
                            Due {new Date(t.dueDate).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge>{t.priority}</Badge>
                      <button
                        onClick={() => void api.delete(`/tasks/${t.id}`).then(() => loadAll())}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </Card>
            ) : (
              /* Monthly Calendar View */
              <Card className="p-4">
                {(() => {
                  const now = new Date();
                  const year = now.getFullYear();
                  const month = now.getMonth();
                  const firstDay = new Date(year, month, 1).getDay();
                  const daysInMonth = new Date(year, month + 1, 0).getDate();
                  const cells = Array.from({ length: firstDay + daysInMonth }, (_, idx) =>
                    idx < firstDay ? null : idx - firstDay + 1
                  );
                  return (
                    <div className="space-y-3">
                      <h3 className="font-semibold text-sm">
                        {now.toLocaleString('default', { month: 'long', year: 'numeric' })}
                      </h3>
                      <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-semibold text-muted-foreground">
                        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                          <div key={d}>{d}</div>
                        ))}
                      </div>
                      <div className="grid grid-cols-7 gap-2">
                        {cells.map((day, idx) => {
                          if (!day) return <div key={`empty-${idx}`} className="h-20 rounded-lg bg-muted/20" />;
                          const dayTasks = tasks.filter((t) => {
                            if (!t.dueDate) return false;
                            const d = new Date(t.dueDate);
                            return (
                              d.getFullYear() === year &&
                              d.getMonth() === month &&
                              d.getDate() === day
                            );
                          });
                          return (
                            <div
                              key={day}
                              className="h-20 overflow-y-auto rounded-lg border border-border bg-card p-1.5 text-left"
                            >
                              <div className="text-[11px] font-semibold text-muted-foreground">
                                {day}
                              </div>
                              <div className="mt-1 space-y-0.5">
                                {dayTasks.map((t) => (
                                  <div
                                    key={t.id}
                                    className="truncate rounded bg-primary/10 px-1 py-0.5 text-[10px] font-medium text-primary"
                                    title={t.title}
                                  >
                                    {t.title}
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </Card>
            )}
          </div>
        )}
      </div>

      {/* Create Automation Modal */}
      <Modal
        open={autoModal}
        onClose={() => setAutoModal(false)}
        title="Schedule AI Automation"
        maxWidth="lg"
      >
        <form onSubmit={(e) => void createAutomation(e)} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium">Task Name</label>
            <Input
              value={autoName}
              onChange={(e) => setAutoName(e.target.value)}
              placeholder="e.g., Weekly Research Digest"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">AI Instructions</label>
            <Textarea
              value={autoInstructions}
              onChange={(e) => setAutoInstructions(e.target.value)}
              placeholder="Summarize new notes from the source notebook and extract top 5 action items..."
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Source Notebook (Optional)</label>
              <select
                value={autoSourceId}
                onChange={(e) => setAutoSourceId(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs"
              >
                <option value="">None</option>
                {notebooks.map((nb) => (
                  <option key={nb.id} value={nb.id}>
                    {nb.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Output Notebook</label>
              <select
                value={autoOutputId}
                onChange={(e) => setAutoOutputId(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs"
              >
                <option value="">Log Only</option>
                {notebooks.map((nb) => (
                  <option key={nb.id} value={nb.id}>
                    {nb.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Frequency</label>
              <select
                value={autoFreq}
                onChange={(e) => setAutoFreq(e.target.value as typeof autoFreq)}
                className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs"
              >
                <option value="ONCE">Once</option>
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Time</label>
              <Input type="time" value={autoTime} onChange={(e) => setAutoTime(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Timezone</label>
              <Input value={autoTz} onChange={(e) => setAutoTz(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAutoModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Schedule</Button>
          </div>
        </form>
      </Modal>

      {/* Create Task Modal */}
      <Modal open={taskModal} onClose={() => setTaskModal(false)} title="New Task" maxWidth="md">
        <form onSubmit={(e) => void createTask(e)} className="space-y-3.5">
          <Input
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="Task title..."
            required
          />
          <Textarea
            value={taskDesc}
            onChange={(e) => setTaskDesc(e.target.value)}
            placeholder="Notes or acceptance criteria..."
          />
          <div className="grid grid-cols-3 gap-2">
            <select
              value={taskPriority}
              onChange={(e) => setTaskPriority(e.target.value as typeof taskPriority)}
              className="h-9 rounded-lg border border-input bg-card px-2 text-xs"
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </select>
            <Input
              type="date"
              value={taskDue}
              onChange={(e) => setTaskDue(e.target.value)}
              className="text-xs"
            />
            <select
              value={taskNotebookId}
              onChange={(e) => setTaskNotebookId(e.target.value)}
              className="h-9 rounded-lg border border-input bg-card px-2 text-xs"
            >
              <option value="">No Notebook</option>
              {notebooks.map((nb) => (
                <option key={nb.id} value={nb.id}>
                  {nb.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setTaskModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Add Task</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}

export default function AutomationsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Loading automations...</div>}>
      <AutomationsInner />
    </Suspense>
  );
}
