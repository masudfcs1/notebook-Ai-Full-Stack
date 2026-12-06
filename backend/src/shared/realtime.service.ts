import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { verifyAccessToken } from '@/utils/jwt';
import { prisma } from '@/database';
import { logger } from '@/logger';

interface AuthenticatedSocket extends WebSocket {
  userId?: number;
  userName?: string;
  userAvatar?: string | null;
  notebookId?: number;
  isAlive?: boolean;
}

export interface RealtimePresenceUser {
  userId: number;
  name: string;
  avatar: string | null;
  pageId?: number;
  cursor?: { x: number; y: number };
}

class RealtimeService {
  private wss: WebSocketServer | null = null;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private userSockets = new Map<number, Set<AuthenticatedSocket>>();
  private notebookRooms = new Map<
    number,
    Map<number, RealtimePresenceUser & { sockets: number }>
  >();

  attach(server: http.Server): void {
    if (this.wss) return;
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws: AuthenticatedSocket, req) => {
      void this.handleConnection(ws, req);
    });

    this.heartbeatInterval = setInterval(() => {
      this.wss?.clients.forEach((client) => {
        const sock = client as AuthenticatedSocket;
        if (sock.isAlive === false) {
          sock.terminate();
          return;
        }
        sock.isAlive = false;
        sock.ping();
      });
    }, 30_000);
    this.heartbeatInterval.unref();

    logger.info('WebSocket realtime server attached at /ws');
  }

  private async handleConnection(
    ws: AuthenticatedSocket,
    req: http.IncomingMessage
  ): Promise<void> {
    try {
      const requestUrl = new URL(req.url ?? '/', 'http://localhost');
      const token =
        requestUrl.searchParams.get('token') ??
        req.headers.authorization?.replace(/^Bearer\s+/i, '');

      if (!token) {
        ws.close(4001, 'Unauthorized');
        return;
      }

      const payload = verifyAccessToken(token);
      const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: { id: true, name: true, email: true, avatar: true, status: true, deletedAt: true },
      });

      if (!user || user.deletedAt || user.status !== 'ACTIVE') {
        ws.close(4001, 'Unauthorized');
        return;
      }

      ws.userId = user.id;
      ws.userName = user.name ?? user.email;
      ws.userAvatar = user.avatar;
      ws.isAlive = true;

      if (!this.userSockets.has(user.id)) {
        this.userSockets.set(user.id, new Set());
      }
      this.userSockets.get(user.id)?.add(ws);

      ws.on('pong', () => {
        ws.isAlive = true;
      });

      ws.on('message', (raw) => {
        try {
          const text = Array.isArray(raw)
            ? Buffer.concat(raw).toString('utf8')
            : Buffer.isBuffer(raw)
              ? raw.toString('utf8')
              : new TextDecoder().decode(raw);
          const msg = JSON.parse(text) as {
            type?: string;
            notebookId?: number;
            pageId?: number;
            cursor?: { x: number; y: number };
          };
          this.handleMessage(ws, msg);
        } catch {
          // Ignore malformed client messages
        }
      });

      ws.on('close', () => {
        this.handleDisconnect(ws);
      });

      ws.send(JSON.stringify({ type: 'connected', userId: user.id }));
    } catch {
      ws.close(4001, 'Invalid token');
    }
  }

  private handleMessage(
    ws: AuthenticatedSocket,
    msg: { type?: string; notebookId?: number; pageId?: number; cursor?: { x: number; y: number } }
  ): void {
    if (!ws.userId) return;

    if (msg.type === 'notebook:join' && typeof msg.notebookId === 'number') {
      if (ws.notebookId && ws.notebookId !== msg.notebookId) {
        this.leaveNotebookRoom(ws, ws.notebookId);
      }
      ws.notebookId = msg.notebookId;
      this.joinNotebookRoom(ws, msg.notebookId, msg.pageId);
    } else if (msg.type === 'notebook:leave' && typeof msg.notebookId === 'number') {
      this.leaveNotebookRoom(ws, msg.notebookId);
      ws.notebookId = undefined;
    } else if (msg.type === 'presence:cursor' && ws.notebookId) {
      const room = this.notebookRooms.get(ws.notebookId);
      const entry = room?.get(ws.userId);
      if (entry) {
        entry.pageId = msg.pageId;
        entry.cursor = msg.cursor;
        this.broadcastToNotebook(
          ws.notebookId,
          { type: 'presence:update', users: this.getRoomPresence(ws.notebookId) },
          ws.userId
        );
      }
    }
  }

  private joinNotebookRoom(ws: AuthenticatedSocket, notebookId: number, pageId?: number): void {
    if (!ws.userId) return;
    if (!this.notebookRooms.has(notebookId)) {
      this.notebookRooms.set(notebookId, new Map());
    }
    const room = this.notebookRooms.get(notebookId);
    if (!room) return;

    const existing = room.get(ws.userId);
    if (existing) {
      existing.sockets += 1;
      if (pageId !== undefined) existing.pageId = pageId;
    } else {
      room.set(ws.userId, {
        userId: ws.userId,
        name: ws.userName ?? 'Collaborator',
        avatar: ws.userAvatar ?? null,
        pageId,
        sockets: 1,
      });
    }

    this.broadcastToNotebook(notebookId, {
      type: 'presence:update',
      notebookId,
      users: this.getRoomPresence(notebookId),
    });
  }

  private leaveNotebookRoom(ws: AuthenticatedSocket, notebookId: number): void {
    if (!ws.userId) return;
    const room = this.notebookRooms.get(notebookId);
    if (!room) return;
    const entry = room.get(ws.userId);
    if (entry) {
      entry.sockets -= 1;
      if (entry.sockets <= 0) {
        room.delete(ws.userId);
      }
    }
    if (room.size === 0) {
      this.notebookRooms.delete(notebookId);
    } else {
      this.broadcastToNotebook(notebookId, {
        type: 'presence:update',
        notebookId,
        users: this.getRoomPresence(notebookId),
      });
    }
  }

  private handleDisconnect(ws: AuthenticatedSocket): void {
    if (ws.userId) {
      this.userSockets.get(ws.userId)?.delete(ws);
      if (this.userSockets.get(ws.userId)?.size === 0) {
        this.userSockets.delete(ws.userId);
      }
      if (ws.notebookId) {
        this.leaveNotebookRoom(ws, ws.notebookId);
      }
    }
  }

  private getRoomPresence(notebookId: number): RealtimePresenceUser[] {
    const room = this.notebookRooms.get(notebookId);
    if (!room) return [];
    return Array.from(room.values()).map(({ userId, name, avatar, pageId, cursor }) => ({
      userId,
      name,
      avatar,
      pageId,
      cursor,
    }));
  }

  broadcastToNotebook(
    notebookId: number,
    event: Record<string, unknown>,
    excludeUserId?: number
  ): void {
    if (!this.wss) return;
    const payload = JSON.stringify(event);
    this.wss.clients.forEach((client) => {
      const sock = client as AuthenticatedSocket;
      if (
        sock.readyState === WebSocket.OPEN &&
        sock.notebookId === notebookId &&
        sock.userId !== excludeUserId
      ) {
        sock.send(payload);
      }
    });
  }

  sendToUser(userId: number, event: Record<string, unknown>): void {
    const sockets = this.userSockets.get(userId);
    if (!sockets) return;
    const payload = JSON.stringify(event);
    sockets.forEach((sock) => {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(payload);
      }
    });
  }

  close(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    this.wss?.close();
    this.wss = null;
  }
}

export const realtimeService = new RealtimeService();
