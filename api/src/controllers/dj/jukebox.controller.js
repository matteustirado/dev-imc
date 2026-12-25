import prisma from '../../config/db.js';
import { recordReportMetric } from '../../services/reportMetrics.service.js';
import {
  getJukeboxBootstrap,
  lookupJukeboxCustomer,
  submitJukeboxRequest,
  submitJukeboxSuggestion
} from '../../services/dj/jukebox.service.js';

export const getBootstrap = async (req, res) => {
  try {
    const data = await getJukeboxBootstrap(req.user.unitId, req);
    return res.json(data);
  } catch (error) {
    console.error('[DJ Jukebox Bootstrap Error]', error);
    return res.status(500).json({ error: 'Erro interno ao carregar catálogo da Jukebox.' });
  }
};

export const lookupCustomer = async (req, res) => {
  try {
    const customer = await lookupJukeboxCustomer({
      unitId: req.user.unitId,
      rawIdentifier: req.params.identifier
    });
    return res.json(customer);
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message });
    console.error('[DJ Jukebox Lookup Error]', error);
    return res.status(500).json({ error: 'Erro interno ao identificar comanda.' });
  }
};

export const createRequest = async (req, res) => {
  try {
    const result = await submitJukeboxRequest({
      unitId: req.user.unitId,
      actorId: req.user.id,
      payload: req.body
    });
    return res.status(201).json({ success: true, ...result });
  } catch (error) {
    if (error?.status) {
      void recordReportMetric(prisma, {unitId:req.user.unitId,kind:'JUKEBOX_REFUSED',dimension:String(error.status)}).catch(()=>{});
      return res.status(error.status).json({error:error.message});
    }
    console.error('[DJ Jukebox Request Error]', error);
    return res.status(500).json({ error: 'Erro interno ao registrar pedido na Jukebox.' });
  }
};

export const createSuggestion = async (req, res) => {
  try {
    const suggestion = await submitJukeboxSuggestion({
      unitId: req.user.unitId,
      payload: req.body
    });
    return res.status(201).json({ success: true, suggestion });
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message });
    console.error('[DJ Jukebox Suggestion Error]', error);
    return res.status(500).json({ error: 'Erro interno ao enviar sugestão.' });
  }
};
