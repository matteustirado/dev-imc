import {
  listUnitSuggestions,
  updateUnitSuggestionStatus,
  deleteUnitSuggestion
} from '../../services/dj/suggestions.service.js';
import { emitToDjControllers } from '../../services/dj/djNotifier.service.js';

export const listSuggestions = async (req, res) => {
  try {
    const result = await listUnitSuggestions({
      unitId: req.user.unitId,
      status: req.query?.status || null
    });
    return res.json(result);
  } catch (error) {
    console.error('[DJ Suggestions List Error]', error);
    return res.status(500).json({ error: 'Erro interno ao listar sugestões.' });
  }
};

export const updateSuggestion = async (req, res) => {
  try {
    const suggestion = await updateUnitSuggestionStatus({
      unitId: req.user.unitId,
      actorId: req.user.id,
      suggestionId: req.params.id,
      payload: req.body
    });
    emitToDjControllers(req.user.unitId, 'dj_suggestions_updated', {
      action: 'updated',
      suggestionId: suggestion.id
    });
    return res.json({ success: true, suggestion });
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message });
    console.error('[DJ Suggestion Update Error]', error);
    return res.status(500).json({ error: 'Erro interno ao atualizar sugestão.' });
  }
};

export const deleteSuggestion = async (req, res) => {
  try {
    const deleted = await deleteUnitSuggestion({
      unitId: req.user.unitId,
      actorId: req.user.id,
      suggestionId: req.params.id
    });
    emitToDjControllers(req.user.unitId, 'dj_suggestions_updated', {
      action: 'deleted',
      suggestionId: deleted.id
    });
    return res.json({ success: true, id: deleted.id });
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message });
    console.error('[DJ Suggestion Delete Error]', error);
    return res.status(500).json({ error: 'Erro interno ao excluir sugestão.' });
  }
};
