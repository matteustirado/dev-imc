import jwt from 'jsonwebtoken';
import { getClientIp } from '../middlewares/rateLimitMiddleware.js';
import { createFixedWindowLimiter } from '../utils/fixedWindowLimiter.js';
import prisma from '../config/db.js';
import { getPasswordVersion, getTokenIssuedAtMs } from '../middlewares/authMiddleware.js';
import { canAuthenticateStaff } from '../services/staffPortalPolicy.js';
import {
  resolveEffectiveRole,
  resolveSystemTerminalProfile
} from '../utils/rbac.js';
import { getDjRoomNames } from '../services/dj/djNotifier.service.js';
import {
  handleDisplayConnected,
  handleDisplayDisconnected
} from '../services/dj/conductor.service.js';

const MAX_SOCKETS_PER_USER = 20;
const REVALIDATE_INTERVAL_MS = 5 * 60 * 1000;

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

export function getOnlineUserIds(rawIo, unitId = null, excludeSocketId = null) {
  const onlineSet = new Set();
  if (!rawIo?.sockets?.sockets) return [];

  for (const [sockId, sock] of rawIo.sockets.sockets.entries()) {
    if (excludeSocketId && sockId === excludeSocketId) continue;
    if (!sock.user) continue;
    if (unitId && sock.user.unitId !== unitId && sock.user.role !== 'DEVELOPER') continue;
    onlineSet.add(sock.user.id);
  }

  return Array.from(onlineSet);
}

function broadcastPresence(rawIo, unitId, excludeSocketId = null) {
  if (!unitId) return;
  const unitOnlineIds = getOnlineUserIds(rawIo, unitId, excludeSocketId);
  rawIo.to(`unit:${unitId}`).emit('presence_updated', {
    unitId,
    onlineUserIds: unitOnlineIds
  });

  rawIo.to(`presence:${unitId}`).emit('presence_updated', { unitId, onlineUserIds: unitOnlineIds });

  const globalOnlineIds = getOnlineUserIds(rawIo, null, excludeSocketId);
  rawIo.to('global:developers').emit('presence_updated', {
    scope: 'global',
    onlineUserIds: globalOnlineIds
  });
}

function disconnectUserSockets(rawIo, userId, reason = 'SESSION_REVOKED') {
  if (!userId || !rawIo?.sockets?.sockets) return 0;

  let disconnectedCount = 0;
  for (const sock of rawIo.sockets.sockets.values()) {
    if (sock.user?.id === userId) {
      sock.emit('session_revoked', { reason });
      sock.disconnect(true);
      disconnectedCount += 1;
    }
  }
  return disconnectedCount;
}

export function createScopedIo(rawIo) {
  const toUnit = (unitId, event, payload = {}) => {
    if (!unitId) {
      console.warn(`[Socket.IO] Evento "${event}" bloqueado: unitId ausente.`);
      return false;
    }
    const safePayload =
      payload && typeof payload === 'object' && !Array.isArray(payload)
        ? { ...payload, unitId }
        : { value: payload, unitId };
    return rawIo.to(`unit:${unitId}`).emit(event, safePayload);
  };

  const toUnitRole = (unitId, role, event, payload = {}) => {
    if (!unitId || !role) return false;
    return rawIo.to(`unit:${unitId}:role:${role}`).emit(event, { ...payload, unitId });
  };

  const toUser = (userId, event, payload = {}) => {
    if (!userId) return false;
    return rawIo.to(`user:${userId}`).emit(event, payload);
  };

  const getOnlineUsers = (unitId = null) => getOnlineUserIds(rawIo, unitId);
  const disconnectUser = (userId, reason) => disconnectUserSockets(rawIo, userId, reason);

  return new Proxy(rawIo, {
    get(target, prop, receiver) {
      if (prop === 'raw') return target;
      if (prop === 'toUnit') return toUnit;
      if (prop === 'toUnitRole') return toUnitRole;
      if (prop === 'toUser') return toUser;
      if (prop === 'getOnlineUsers') return getOnlineUsers;
      if (prop === 'disconnectUser') return disconnectUser;
      if (prop === 'emit') {
        return (event, payload) => {
          if (payload && typeof payload === 'object' && payload.unitId) {
            return toUnit(payload.unitId, event, payload);
          }
          console.warn(`[Socket.IO] Broadcast global bloqueado para "${event}": informe unitId no payload.`);
          return false;
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    }
  });
}

export function initializeSocketServer(rawIo) {
  const permitHandshake = createFixedWindowLimiter({ limit: 300, windowMs: 60000 });
  rawIo.use(async (socket, next) => {
    try {
      if (!process.env.JWT_SECRET) {
        return next(new Error('UNAUTHORIZED'));
      }

      if (!permitHandshake(getClientIp(socket.request))) return next(new Error('TOO_MANY_CONNECTIONS'));
      const cookies = parseCookies(socket.handshake.headers?.cookie);
      const token = cookies.token;

      if (!token) {
        return next(new Error('UNAUTHORIZED'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (decoded.scope && decoded.scope !== 'STAFF') return next(new Error('UNAUTHORIZED'));

      const user = await prisma.user.findUnique({
        where: { id: decoded.id },
        select: {
          id: true,
          username: true,
          name: true,
          role: true,
          unitId: true,
          isActive: true,
          password: true,
          staffProfile: {
            select: {
              sector: true,
              position: true,
              schedule: true
            }
          }
        }
      });

      if (!canAuthenticateStaff(user) || !user.unitId) {
        return next(new Error('UNAUTHORIZED'));
      }

      const expectedPwv = getPasswordVersion(user.password);
      if (
        decoded.role !== user.role ||
        decoded.unitId !== user.unitId ||
        !decoded.pwv ||
        decoded.pwv !== expectedPwv
      ) {
        return next(new Error('UNAUTHORIZED'));
      }

      const tokenIssuedAtMs = getTokenIssuedAtMs(decoded);
      if (tokenIssuedAtMs !== null) {
        const latestShiftClose = await prisma.auditEvent.findFirst({
          where: {
            actorId: user.id,
            action: 'SHIFT_CLOSED'
          },
          orderBy: { createdAt: 'desc' },
          select: { createdAt: true }
        });

        if (latestShiftClose && tokenIssuedAtMs < latestShiftClose.createdAt.getTime()) {
          return next(new Error('UNAUTHORIZED'));
        }
      }

      let activeForUser = 0;
      for (const existing of rawIo.sockets.sockets.values()) {
        if (existing.user?.id === user.id) activeForUser += 1;
      }
      if (activeForUser >= MAX_SOCKETS_PER_USER) {
        return next(new Error('TOO_MANY_CONNECTIONS'));
      }

      const position = user.staffProfile?.position || null;
      const schedule = user.staffProfile?.schedule || null;
      const effectiveRole = resolveEffectiveRole(user.role, position);
      const systemTerminal = resolveSystemTerminalProfile(user.role, position, schedule);

      socket.user = {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        effectiveRole,
        position,
        schedule,
        systemRelease: systemTerminal?.key || null,
        systemRoleKey: systemTerminal?.roleKey || null,
        unitId: user.unitId,
        isActive: user.isActive
      };
      socket.authExp = decoded.exp || null;
      socket.authPwv = expectedPwv;
      socket.authIatMs = tokenIssuedAtMs;

      return next();
    } catch {
      return next(new Error('UNAUTHORIZED'));
    }
  });

  rawIo.on('connection', (socket) => {
    const { id, name, role, effectiveRole, systemRoleKey, unitId } = socket.user;
    const djRooms = getDjRoomNames(unitId);

    const permitEvent = createFixedWindowLimiter({ limit: 120, windowMs: 60000, maxKeys: 1 });
    socket.use((_packet, next) => {
      if (permitEvent(socket.id)) return next();
      next(new Error('TOO_MANY_EVENTS'));
    });

    if (role === 'NONE') {
      socket.join(`presence:${unitId}`);
    } else {
      socket.join(`unit:${unitId}`);
      socket.join(`unit:${unitId}:role:${role}`);
    }
    socket.join(`user:${id}`);

    if (effectiveRole === 'DEVELOPER') {
      socket.join('global:developers');
    }

    if (effectiveRole === 'DJ' || effectiveRole === 'ADMIN' || effectiveRole === 'DEVELOPER') {
      socket.join(djRooms.controller);
    }

    if (systemRoleKey === 'SYSTEM_JUKEBOX' || effectiveRole === 'DEVELOPER') {
      socket.join(djRooms.jukebox);
    }

    socket.isDjDisplay = false;
    if (systemRoleKey === 'SYSTEM_CLIP_SCREEN') {
      socket.join(djRooms.display);
      socket.isDjDisplay = true;
      handleDisplayConnected(unitId);
    }

    socket.on('dj:register_display', () => {
      if (systemRoleKey !== 'SYSTEM_CLIP_SCREEN' && effectiveRole !== 'DEVELOPER') return;
      if (socket.isDjDisplay) return;
      socket.join(djRooms.display);
      socket.isDjDisplay = true;
      handleDisplayConnected(unitId);
    });

    socket.on('dj:unregister_display', () => {
      if (!socket.isDjDisplay) return;
      socket.leave(djRooms.display);
      socket.isDjDisplay = false;
      handleDisplayDisconnected(unitId);
    });

    console.log(`🔌 Terminal autenticado: ${socket.id} (${name} | ${effectiveRole} | Unidade ${unitId})`);

    broadcastPresence(rawIo, unitId);

    socket.on('disconnect', () => {
      console.log(`❌ Terminal desconectado: ${socket.id} (${name})`);
      if (socket.isDjDisplay) {
        socket.isDjDisplay = false;
        handleDisplayDisconnected(unitId);
      }
      broadcastPresence(rawIo, unitId, socket.id);
    });
  });

  const revalidationTimer = setInterval(async () => {
    const sockets = Array.from(rawIo.sockets.sockets.values()).filter((s) => s.user);
    if (sockets.length === 0) return;

    const nowSec = Math.floor(Date.now() / 1000);
    const activeSockets = [];

    for (const sock of sockets) {
      if (sock.authExp && sock.authExp <= nowSec) {
        sock.emit('session_revoked', { reason: 'SESSION_EXPIRED' });
        sock.disconnect(true);
      } else {
        activeSockets.push(sock);
      }
    }

    if (activeSockets.length === 0) return;

    try {
      const userIds = [...new Set(activeSockets.map((s) => s.user.id))];
      const [users, latestClosures] = await Promise.all([
        prisma.user.findMany({
          where: { id: { in: userIds } },
          select: {
            id: true,
            role: true,
            username: true,
            unitId: true,
            isActive: true,
            password: true,
            staffProfile: {
              select: {
                position: true,
                schedule: true
              }
            }
          }
        }),
        prisma.auditEvent.groupBy({
          by: ['actorId'],
          where: {
            actorId: { in: userIds },
            action: 'SHIFT_CLOSED'
          },
          _max: { createdAt: true }
        })
      ]);

      const userMap = new Map(users.map((u) => [u.id, u]));
      const latestCloseMap = new Map(
        latestClosures
          .filter((row) => row.actorId && row._max?.createdAt)
          .map((row) => [row.actorId, row._max.createdAt.getTime()])
      );

      for (const sock of activeSockets) {
        const dbUser = userMap.get(sock.user.id);
        const expectedPwv = dbUser ? getPasswordVersion(dbUser.password) : null;
        const dbPosition = dbUser?.staffProfile?.position || null;
        const dbSchedule = dbUser?.staffProfile?.schedule || null;
        const dbEffective = dbUser ? resolveEffectiveRole(dbUser.role, dbPosition) : null;
        const dbTerminal = dbUser
          ? resolveSystemTerminalProfile(dbUser.role, dbPosition, dbSchedule)
          : null;

        if (
          !canAuthenticateStaff(dbUser) ||
          dbUser.role !== sock.user.role ||
          dbEffective !== sock.user.effectiveRole ||
          (dbTerminal?.key || null) !== (sock.user.systemRelease || null) ||
          dbUser.unitId !== sock.user.unitId ||
          expectedPwv !== sock.authPwv
        ) {
          sock.emit('session_revoked', { reason: 'SESSION_REVOKED' });
          sock.disconnect(true);
          continue;
        }

        const latestCloseMs = latestCloseMap.get(sock.user.id);
        if (latestCloseMs && sock.authIatMs !== null && sock.authIatMs < latestCloseMs) {
          sock.emit('session_revoked', { reason: 'SHIFT_CLOSED' });
          sock.disconnect(true);
        }
      }
    } catch (error) {
      console.error('[Socket.IO] Erro na revalidação periódica:', error.message);
    }
  }, REVALIDATE_INTERVAL_MS);

  if (typeof revalidationTimer.unref === 'function') {
    revalidationTimer.unref();
  }

  return createScopedIo(rawIo);
}
