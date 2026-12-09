import { Router } from 'express';
import {
  getChatContacts,
  getChatConversations,
  openDirectConversation,
  getConversationMessages,
  markConversationRead,
  sendConversationMessage
} from '../controllers/chat.controller.js';
import { requireAuth } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/contacts', getChatContacts);
router.get('/conversations', getChatConversations);
router.post('/conversations/direct', openDirectConversation);
router.get('/conversations/:id/messages', getConversationMessages);
router.patch('/conversations/:id/read', markConversationRead);
router.post('/conversations/:id/messages', sendConversationMessage);

export default router;