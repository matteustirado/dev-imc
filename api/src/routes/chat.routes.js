import { Router } from 'express';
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

router.get('/contacts', getChatContacts);
router.get('/conversations', getChatConversations);
router.post('/conversations/direct', openDirectConversation);
router.get('/conversations/:id/messages', getConversationMessages);
router.patch('/conversations/:id/read', markConversationRead);
router.post('/conversations/:id/messages', sendConversationMessage);

router.get('/groups', listChatGroups);
router.post('/groups', createChatGroup);
router.patch('/group-invites/:inviteId', decideChatGroupInvite);
router.post('/groups/:groupId/invites', inviteToChatGroup);
router.get('/groups/:groupId/messages', getChatGroupMessages);
router.post('/groups/:groupId/messages', sendChatGroupMessage);
router.patch('/groups/:groupId/members/:userId', changeChatGroupMember);
router.post('/groups/:groupId/leave', leaveChatGroup);

export default router;