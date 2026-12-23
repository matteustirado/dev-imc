import { z } from 'zod';
import {
  buildConductorSnapshot,
  handleDisplayHeartbeat,
  handleDisplayTrackEnded,
  handleDisplayFailure,
  reportTrackLoudness
} from '../../services/dj/conductor.service.js';

const trackEndedSchema = z.object({
  trackId: z.string().uuid('ID de faixa inválido.'),
  startedAt: z.string().datetime().optional()
});

const heartbeatSchema = z.object({
  playback: z.object({
    trackId: z.string().uuid(),
    startedAt: z.string().datetime(),
    currentTime: z.number().min(0).max(86400),
    duration: z.number().positive().max(86400),
    paused: z.boolean()
  }).optional()
});

const reportFailureSchema = z.object({
  trackId: z.string().uuid('ID de faixa inválido.'),
  queueItemId: z.string().uuid().nullable().optional(),
  isPreload: z.boolean().optional(),
  startedAt: z.string().datetime().nullable().optional(),
  errorCode: z.union([z.string(), z.number()]).nullable().optional(),
  errorMessage: z.string().max(240).nullable().optional()
});

const reportLoudnessSchema = z.object({
  trackId: z.string().uuid('ID de faixa inválido.'),
  loudnessDb: z.number().min(-40).max(20)
});

export const getDisplayBootstrap = async (req, res) => {
  try {
    const state = await buildConductorSnapshot(req.user.unitId, req);
    return res.json({ state });
  } catch (error) {
    console.error('[DJ Display Bootstrap Error]', error);
    return res.status(500).json({ error: 'Erro ao inicializar estado do telão.' });
  }
};

export const postDisplayHeartbeat = async (req, res) => {
  try {
    const parsed = heartbeatSchema.safeParse(req.body ?? {});
    if (!parsed.success) return res.status(400).json({ error: 'Telemetria de reprodução inválida.' });
    const state = await handleDisplayHeartbeat(req.user.unitId, req, parsed.data.playback ?? null);
    return res.json({ ok: true, state });
  } catch (error) {
    console.error('[DJ Display Heartbeat Error]', error);
    return res.status(500).json({ error: 'Erro ao registrar heartbeat do telão.' });
  }
};

export const postDisplayTrackEnded = async (req, res) => {
  try {
    const parsed = trackEndedSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'trackId inválido.' });
    }

    const state = await handleDisplayTrackEnded({
      unitId: req.user.unitId,
      trackId: parsed.data.trackId,
      startedAt: parsed.data.startedAt
    });
    return res.json({ success: true, state });
  } catch (error) {
    console.error('[DJ Display TrackEnded Error]', error);
    return res.status(500).json({ error: 'Erro ao avançar faixa no Maestro.' });
  }
};

export const postDisplayFailure = async (req, res) => {
  try {
    const parsed = reportFailureSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Payload de falha inválido.' });
    }

    const state = await handleDisplayFailure({
      unitId: req.user.unitId,
      trackId: parsed.data.trackId,
      queueItemId: parsed.data.queueItemId || null,
      isPreload: Boolean(parsed.data.isPreload),
      startedAt: parsed.data.startedAt ?? null,
      errorCode: parsed.data.errorCode ?? null,
      errorMessage: parsed.data.errorMessage || null
    });
    return res.json({ success: true, state });
  } catch (error) {
    console.error('[DJ Display ReportFailure Error]', error);
    return res.status(500).json({ error: 'Erro ao processar falha de reprodução.' });
  }
};

export const postDisplayLoudness = async (req, res) => {
  try {
    const parsed = reportLoudnessSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'loudnessDb inválido.' });
    }

    const result = await reportTrackLoudness({
      unitId: req.user.unitId,
      trackId: parsed.data.trackId,
      loudnessDb: parsed.data.loudnessDb
    });
    return res.json({ success: true, ...result });
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message });
    console.error('[DJ Display ReportLoudness Error]', error);
    return res.status(500).json({ error: 'Erro ao salvar medição de volume.' });
  }
};
