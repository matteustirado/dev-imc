import {
  inspectYoutubeTrack,
  listUnitTracks,
  createUnitTrack,
  updateUnitTrack,
  deleteUnitTrack
} from '../../services/dj/tracks.service.js';
import { syncNextTrackAfterExternalChange } from '../../services/dj/conductor.service.js';
import { emitToAllDjClients } from '../../services/dj/djNotifier.service.js';

function emitTracksUpdated(req, unitId, action, trackId = null) {
  const io = req.app.get('io');
  if (!io) return;
  const payload = { unitId, action, trackId };
  if (typeof io.toUnit === 'function') {
    io.toUnit(unitId, 'dj_tracks_updated', payload);
  } else {
    io.emit('dj_tracks_updated', payload);
  }
}

export const inspectTrack = async (req, res) => {
  try {
    const result = await inspectYoutubeTrack({
      unitId: req.user.unitId,
      url: req.body?.url
    });
    return res.json(result);
  } catch (error) {
    if (error?.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('[DJ Track Inspect Error]', error);
    return res.status(500).json({ error: 'Erro interno ao consultar vídeo no YouTube.' });
  }
};

export const listTracks = async (req, res) => {
  try {
    const result = await listUnitTracks({
      unitId: req.user.unitId,
      filters: req.query
    });
    return res.json(result);
  } catch (error) {
    console.error('[DJ Track List Error]', error);
    return res.status(500).json({ error: 'Erro interno ao listar acervo de músicas.' });
  }
};

export const createTrack = async (req, res) => {
  try {
    const track = await createUnitTrack({
      unitId: req.user.unitId,
      actorId: req.user.id,
      payload: req.body
    });
    emitTracksUpdated(req, req.user.unitId, 'created', track.id);
    return res.status(201).json({ success: true, track });
  } catch (error) {
    if (error?.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('[DJ Track Create Error]', error);
    return res.status(500).json({ error: 'Erro interno ao cadastrar música.' });
  }
};

export const updateTrack = async (req, res) => {
  try {
    const track = await updateUnitTrack({
      unitId: req.user.unitId,
      actorId: req.user.id,
      trackId: req.params.id,
      payload: req.body
    });
    emitTracksUpdated(req, req.user.unitId, 'updated', track.id);
    await syncNextTrackAfterExternalChange(req.user.unitId, 'track_updated').catch(()=>{});

    if (req.body?.manualGainDb !== undefined) {
      emitToAllDjClients(req.user.unitId, 'dj_track_gain_updated', {
        trackId: track.id,
        manualGainDb: track.manualGainDb,
        loudnessDb: track.loudnessDb
      });
    }

    return res.json({ success: true, track });
  } catch (error) {
    if (error?.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('[DJ Track Update Error]', error);
    return res.status(500).json({ error: 'Erro interno ao atualizar música.' });
  }
};

export const deleteTrack = async (req, res) => {
  try {
    const deleted = await deleteUnitTrack({
      unitId: req.user.unitId,
      actorId: req.user.id,
      trackId: req.params.id
    });
    emitTracksUpdated(req, req.user.unitId, 'deleted', deleted.id);
    return res.json({ success: true, id: deleted.id });
  } catch (error) {
    if (error?.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('[DJ Track Delete Error]', error);
    return res.status(500).json({ error: 'Erro interno ao excluir música.' });
  }
};
