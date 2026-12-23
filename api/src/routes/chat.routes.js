import { Router } from 'express';
import { chatWriteLimiter, staffUploadLimiter } from '../middlewares/rateLimitMiddleware.js';
import {
  getChatContacts,
  getChatConversations,
  openDirectConversation,
  getConversationMessages,
  markConversationRead,
  sendConversationMessage
} from '../controllers/chat.controller.js';
import {
  listChatGroups, createChatGroup, inviteToChatGroup, decideChatGroupInvite,
  getChatGroupMessages, sendChatGroupMessage, changeChatGroupMember, leaveChatGroup
} from '../controllers/chatGroup.controller.js';
import { requireAuth } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);
router.use((req, res, next) => req.user.effectiveRole === 'SYSTEM'
  ? res.status(403).json({ error: 'Chat indisponível para terminal de clientes.' }) : next());

router.get('/contacts', getChatContacts);
router.get('/conversations', getChatConversations);
router.post('/conversations/direct', chatWriteLimiter, openDirectConversation);
router.get('/conversations/:id/messages', getConversationMessages);
router.patch('/conversations/:id/read', markConversationRead);
router.post('/conversations/:id/messages', chatWriteLimiter, sendConversationMessage);

router.get('/groups', listChatGroups);
router.post('/groups', staffUploadLimiter, createChatGroup);
router.patch('/group-invites/:inviteId', decideChatGroupInvite);
router.post('/groups/:groupId/invites', chatWriteLimiter, inviteToChatGroup);
router.get('/groups/:groupId/messages', getChatGroupMessages);
router.post('/groups/:groupId/messages', chatWriteLimiter, sendChatGroupMessage);
router.patch('/groups/:groupId/members/:userId', changeChatGroupMember);
router.post('/groups/:groupId/leave', leaveChatGroup);

export default router;