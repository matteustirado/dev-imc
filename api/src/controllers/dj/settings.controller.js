import {
  formatDjSettings,
  getOrCreateDjSettings,
  updateUnitDjSettings,
  listUnitJukeboxProducts
} from '../../services/dj/settings.service.js';

import { invalidateNowPlayingCache, syncNextTrackAfterExternalChange } from '../../services/dj/conductor.service.js';

function emitDjSettingsUpdated(req, unitId, settings) {
  const io = req.app.get('io');
  if (!io) return;
  const payload = {
    unitId,
    djEnabled: settings.djEnabled,
    jukeboxEnabled: settings.jukeboxEnabled,
    screenBannerEnabled: settings.screenBannerEnabled,
    screenBannerUrl: settings.screenBannerUrl,
    screenBannerPosition: settings.screenBannerPosition
  };
  if (typeof io.toUnit === 'function') {
    io.toUnit(unitId, 'dj_settings_updated', payload);
  } else {
    io.emit('dj_settings_updated', payload);
  }
}

export const getDjSettings = async (req, res) => {
  try {
    const record = await getOrCreateDjSettings(req.user.unitId);
    return res.json({ settings: formatDjSettings(record, req) });
  } catch (error) {
    console.error('[DJ Settings Get Error]', error);
    return res.status(500).json({ error: 'Erro ao carregar configurações do Modo DJ.' });
  }
};

export const updateDjSettings = async (req, res) => {
  try {
    const updated = await updateUnitDjSettings({
      unitId: req.user.unitId,
      actorId: req.user.id,
      payload: req.body
    });

    const formatted = formatDjSettings(updated, req);
    emitDjSettingsUpdated(req, req.user.unitId, formatted);
    invalidateNowPlayingCache(req.user.unitId);
    await syncNextTrackAfterExternalChange(req.user.unitId, 'settings_updated').catch(()=>{});

    return res.json({ success: true, settings: formatted });
  } catch (error) {
    if (error?.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('[DJ Settings Update Error]', error);
    return res.status(500).json({ error: 'Erro ao salvar configurações do Modo DJ.' });
  }
};

export const getJukeboxProducts = async (req, res) => {
  try {
    const products = await listUnitJukeboxProducts(req.user.unitId);
    return res.json({ products });
  } catch (error) {
    console.error('[DJ Jukebox Products Error]', error);
    return res.status(500).json({ error: 'Erro ao listar produtos disponíveis para a Jukebox.' });
  }
};
