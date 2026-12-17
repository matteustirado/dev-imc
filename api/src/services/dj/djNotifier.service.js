let boundIo = null;

export function bindDjSocketServer(io) {
  boundIo = io;
}

export function getDjSocketServer() {
  return boundIo;
}

export function getDjRoomNames(unitId) {
  return {
    display: `dj:${unitId}:display`,
    controller: `dj:${unitId}:controller`,
    jukebox: `dj:${unitId}:jukebox`
  };
}

export function getConnectedDisplayCount(unitId) {
  if (!boundIo?.raw || !unitId) return 0;
  const rooms = getDjRoomNames(unitId);
  const room = boundIo.raw.sockets?.adapter?.rooms?.get(rooms.display);
  return room ? room.size : 0;
}

export function hasConnectedDisplay(unitId) {
  return getConnectedDisplayCount(unitId) > 0;
}

export function emitToDjDisplays(unitId, event, payload = {}) {
  if (!boundIo?.raw || !unitId) return false;
  const rooms = getDjRoomNames(unitId);
  return boundIo.raw.to(rooms.display).emit(event, { unitId, ...payload });
}

export function emitToDjControllers(unitId, event, payload = {}) {
  if (!boundIo?.raw || !unitId) return false;
  const rooms = getDjRoomNames(unitId);
  return boundIo.raw.to(rooms.controller).emit(event, { unitId, ...payload });
}

export function emitToDjJukeboxes(unitId, event, payload = {}) {
  if (!boundIo?.raw || !unitId) return false;
  const rooms = getDjRoomNames(unitId);
  return boundIo.raw.to(rooms.jukebox).emit(event, { unitId, ...payload });
}

export function emitToAllDjClients(unitId, event, payload = {}) {
  if (!boundIo?.raw || !unitId) return false;
  const rooms = getDjRoomNames(unitId);
  return boundIo.raw
    .to(rooms.display)
    .to(rooms.controller)
    .to(rooms.jukebox)
    .emit(event, { unitId, ...payload });
}

export function emitDisplayPresence(unitId) {
  const displayCount = getConnectedDisplayCount(unitId);
  const payload = {
    displayCount,
    displayOnline: displayCount > 0,
    updatedAt: new Date().toISOString()
  };
  emitToDjControllers(unitId, 'dj_display_presence_changed', payload);
  emitToDjJukeboxes(unitId, 'dj_display_presence_changed', payload);
  return displayCount;
}

export function emitConsumptionUpdated(unitId, payload = {}) {
  if (!boundIo || !unitId) return false;
  if (typeof boundIo.toUnit === 'function') {
    return boundIo.toUnit(unitId, 'consumption_updated', payload);
  }
  return boundIo.emit('consumption_updated', { unitId, ...payload });
}
