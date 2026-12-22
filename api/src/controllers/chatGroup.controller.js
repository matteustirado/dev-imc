import prisma from '../config/db.js';
import { formatNotificationRecord } from '../services/notification.service.js';
import { createChatGroupHandlers } from './chatGroupHandlers.js';

export const {
  listChatGroups, createChatGroup, inviteToChatGroup, decideChatGroupInvite,
  getChatGroupMessages, sendChatGroupMessage, changeChatGroupMember, leaveChatGroup
} = createChatGroupHandlers(prisma, formatNotificationRecord);
