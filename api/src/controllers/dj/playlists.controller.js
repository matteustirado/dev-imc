import {
  listUnitPlaylists,
  createUnitPlaylist,
  updateUnitPlaylist,
  deleteUnitPlaylist,
  addTracksToPlaylist,
  removeTrackFromPlaylist,
  reorderPlaylistItems,
  activateUnitPlaylist
} from '../../services/dj/playlists.service.js';
import { syncNextTrackAfterExternalChange } from '../../services/dj/conductor.service.js';

function emitDjEvent(req, unitId, eventName, payload = {}) {
  const io = req.app.get('io');
  if (!io) return;
  const fullPayload = { unitId, ...payload };
  if (typeof io.toUnit === 'function') {
    io.toUnit(unitId, eventName, fullPayload);
  } else {
    io.emit(eventName, fullPayload);
  }
}

export const listPlaylists = async (req, res) => {
  try {
    const result = await listUnitPlaylists(req.user.unitId);
    return res.json(result);
  } catch (error) {
    console.error('[DJ Playlists List Error]', error);
    return res.status(500).json({ error: 'Erro interno ao listar playlists.' });
  }
};

export const createPlaylist = async (req, res) => {
  try {
    const playlist = await createUnitPlaylist({
      unitId: req.user.unitId,
      actorId: req.user.id,
      payload: req.body
    });
    emitDjEvent(req, req.user.unitId, 'dj_playlists_updated', {
      action: 'created',
      playlistId: playlist.id
    });
    return res.status(201).json({ success: true, playlist });
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message });
    console.error('[DJ Playlist Create Error]', error);
    return res.status(500).json({ error: 'Erro interno ao criar playlist.' });
  }
};

export const updatePlaylist = async (req, res) => {
  try {
    const playlist = await updateUnitPlaylist({
      unitId: req.user.unitId,
      actorId: req.user.id,
      playlistId: req.params.id,
      payload: req.body
    });
    emitDjEvent(req, req.user.unitId, 'dj_playlists_updated', {
      action: 'updated',
      playlistId: playlist.id
    });
    await syncNextTrackAfterExternalChange(req.user.unitId, 'playlist_updated').catch(() => {});
    return res.json({ success: true, playlist });
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message });
    console.error('[DJ Playlist Update Error]', error);
    return res.status(500).json({ error: 'Erro interno ao atualizar playlist.' });
  }
};

export const deletePlaylist = async (req, res) => {
  try {
    const deleted = await deleteUnitPlaylist({
      unitId: req.user.unitId,
      actorId: req.user.id,
      playlistId: req.params.id
    });
    emitDjEvent(req, req.user.unitId, 'dj_playlists_updated', {
      action: 'deleted',
      playlistId: deleted.id
    });
    return res.json({ success: true, id: deleted.id });
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message });
    console.error('[DJ Playlist Delete Error]', error);
    return res.status(500).json({ error: 'Erro interno ao excluir playlist.' });
  }
};

export const addPlaylistItems = async (req, res) => {
  try {
    const result = await addTracksToPlaylist({
      unitId: req.user.unitId,
      actorId: req.user.id,
      playlistId: req.params.id,
      payload: req.body
    });
    emitDjEvent(req, req.user.unitId, 'dj_playlists_updated', {
      action: 'items_added',
      playlistId: result.playlist.id
    });
    await syncNextTrackAfterExternalChange(req.user.unitId, 'playlist_items_added').catch(() => {});
    return res.json({ success: true, ...result });
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message });
    console.error('[DJ Playlist Add Items Error]', error);
    return res.status(500).json({ error: 'Erro interno ao adicionar músicas na playlist.' });
  }
};

export const removePlaylistItem = async (req, res) => {
  try {
    const playlist = await removeTrackFromPlaylist({
      unitId: req.user.unitId,
      actorId: req.user.id,
      playlistId: req.params.id,
      trackId: req.params.trackId
    });
    emitDjEvent(req, req.user.unitId, 'dj_playlists_updated', {
      action: 'item_removed',
      playlistId: playlist.id
    });
    await syncNextTrackAfterExternalChange(req.user.unitId, 'playlist_item_removed').catch(() => {});
    return res.json({ success: true, playlist });
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message });
    console.error('[DJ Playlist Remove Item Error]', error);
    return res.status(500).json({ error: 'Erro interno ao remover música da playlist.' });
  }
};

export const reorderPlaylist = async (req, res) => {
  try {
    const playlist = await reorderPlaylistItems({
      unitId: req.user.unitId,
      actorId: req.user.id,
      playlistId: req.params.id,
      payload: req.body
    });
    emitDjEvent(req, req.user.unitId, 'dj_playlists_updated', {
      action: 'reordered',
      playlistId: playlist.id
    });
    await syncNextTrackAfterExternalChange(req.user.unitId, 'playlist_reordered').catch(() => {});
    return res.json({ success: true, playlist });
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message });
    console.error('[DJ Playlist Reorder Error]', error);
    return res.status(500).json({ error: 'Erro interno ao reordenar playlist.' });
  }
};

export const activatePlaylist = async (req, res) => {
  try {
    const result = await activateUnitPlaylist({
      unitId: req.user.unitId,
      actorId: req.user.id,
      playlistId: req.params.id
    });
    emitDjEvent(req, req.user.unitId, 'dj_playlists_updated', {
      action: 'activated',
      playlistId: result.activePlaylistId
    });
    await syncNextTrackAfterExternalChange(req.user.unitId, 'playlist_activated').catch(() => {});
    return res.json({ success: true, ...result });
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message });
    console.error('[DJ Playlist Activate Error]', error);
    return res.status(500).json({ error: 'Erro interno ao ativar playlist.' });
  }
};
