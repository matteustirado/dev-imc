import { z } from 'zod';
import {
  buildConductorSnapshot,
  startPlayback,
  pausePlayback,
  skipCurrentTrack,
  overrideQueueWithTrack,
  vetoQueueItem,
  switchActivePlaylist,
  setConductorMute,
  startGuestDj
} from '../../services/dj/conductor.service.js';

const overrideSchema = z.object({
  trackId: z.string().uuid('ID de faixa inválido.'),
  playNow: z.boolean().optional(),
  note: z.string().trim().max(255).nullable().optional()
});

const vetoSchema = z.object({
  reason: z.string().trim().max(200).nullable().optional()
});

const activatePlaylistSchema = z.object({
  playImmediately: z.boolean().optional()
});

export const getConductorState = async (req, res) => {
  try {
    const state = await buildConductorSnapshot(req.user.unitId, req);
    return res.json({ state });
  } catch (error) {
    console.error('[DJ Conductor State Error]', error);
    return res.status(500).json({ error: 'Erro ao carregar estado do Maestro.' });
  }
};

export const playConductor = async (req, res) => {
  try {
    const state = await startPlayback({
      unitId: req.user.unitId,
      actorId: req.user.id
    });
    return res.json({ success: true, state });
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message });
    console.error('[DJ Conductor Play Error]', error);
    return res.status(500).json({ error: 'Erro ao iniciar reprodução.' });
  }
};

export const pauseConductor = async (req, res) => {
  try {
    const state = await pausePlayback({
      unitId: req.user.unitId,
      actorId: req.user.id
    });
    return res.json({ success: true, state });
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message });
    console.error('[DJ Conductor Pause Error]', error);
    return res.status(500).json({ error: 'Erro ao pausar reprodução.' });
  }
};

export const skipConductor = async (req, res) => {
  try {
    const state = await skipCurrentTrack({
      unitId: req.user.unitId,
      actorId: req.user.id
    });
    return res.json({ success: true, state });
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message });
    console.error('[DJ Conductor Skip Error]', error);
    return res.status(500).json({ error: 'Erro ao pular faixa.' });
  }
};

export const overrideQueue = async (req, res) => {
  try {
    const parsed = overrideSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Parâmetros inválidos.'
      });
    }

    const state = await overrideQueueWithTrack({
      unitId: req.user.unitId,
      actorId: req.user.id,
      trackId: parsed.data.trackId,
      playNow: Boolean(parsed.data.playNow),
      note: parsed.data.note || null
    });
    return res.json({ success: true, state });
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message });
    console.error('[DJ Conductor Override Error]', error);
    return res.status(500).json({ error: 'Erro ao inserir faixa na fila.' });
  }
};

export const vetoQueue = async (req, res) => {
  try {
    const parsed = vetoSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Motivo inválido.'
      });
    }

    const state = await vetoQueueItem({
      unitId: req.user.unitId,
      actorId: req.user.id,
      queueItemId: req.params.id,
      reason: parsed.data.reason || null
    });
    return res.json({ success: true, state });
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message });
    console.error('[DJ Conductor Veto Error]', error);
    return res.status(500).json({ error: 'Erro ao vetar item da fila.' });
  }
};

export const activateConductorPlaylist = async (req, res) => {
  try {
    const parsed = activatePlaylistSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Parâmetros inválidos.' });
    }

    const state = await switchActivePlaylist({
      unitId: req.user.unitId,
      actorId: req.user.id,
      playlistId: req.params.id,
      playImmediately: Boolean(parsed.data.playImmediately)
    });
    return res.json({ success: true, state });
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message });
    console.error('[DJ Conductor Activate Playlist Error]', error);
    return res.status(500).json({ error: 'Erro ao trocar playlist ativa.' });
  }
};

export const muteConductor = async (req, res) => {
  const parsed = z.object({ muted: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Estado de áudio inválido.' });
  try {
    const state = await setConductorMute({ unitId: req.user.unitId, actorId: req.user.id, muted: parsed.data.muted });
    return res.json({ success: true, state });
  } catch (error) { return res.status(error?.status || 500).json({ error: error?.status ? error.message : 'Erro ao alterar áudio.' }); }
};

export const guestConductor = async (req, res) => {
  const parsed = z.object({ name: z.string().trim().min(1).max(120), hours: z.number().min(.5).max(24) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Nome ou duração inválidos.' });
  try {
    const state = await startGuestDj({ unitId: req.user.unitId, actorId: req.user.id, ...parsed.data });
    return res.json({ success: true, state });
  } catch (error) { return res.status(error?.status || 500).json({ error: error?.status ? error.message : 'Erro ao iniciar DJ.' }); }
};
