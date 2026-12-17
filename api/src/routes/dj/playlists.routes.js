import { Router } from 'express';
import {
  listPlaylists,
  createPlaylist,
  updatePlaylist,
  deletePlaylist,
  addPlaylistItems,
  removePlaylistItem,
  reorderPlaylist,
  activatePlaylist
} from '../../controllers/dj/playlists.controller.js';
import { requireRole } from '../../middlewares/authMiddleware.js';

const router = Router();

router.use(requireRole(['DJ', 'ADMIN', 'DEVELOPER']));

router.get('/', listPlaylists);
router.post('/', createPlaylist);
router.patch('/:id', updatePlaylist);
router.delete('/:id', deletePlaylist);

router.post('/:id/items', addPlaylistItems);
router.delete('/:id/items/:trackId', removePlaylistItem);
router.put('/:id/items/reorder', reorderPlaylist);
router.post('/:id/activate', activatePlaylist);

export default router;
