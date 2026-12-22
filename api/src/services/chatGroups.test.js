import assert from 'node:assert/strict';
import test from 'node:test';
import { createChatGroupHandlers } from '../controllers/chatGroupHandlers.js';
import { canChangeGroupMember, groupInviteTargets, groupText } from './chatGroupPolicy.js';

const owner = { id: 'alice', name: 'Alice', isActive: true, unitId: 'unitA', role: 'ADMIN' };
const col = { id: 'bob', name: 'Bob', isActive: true, unitId: 'unitA', role: 'RECEPTION' };
const recipient = { id: 'carol', name: 'Carol', isActive: true, unitId: 'unitA', role: 'RECEPTION' };
const stranger = { id: 'eve', name: 'Eve', isActive: true, unitId: 'unitB', role: 'DEVELOPER' };
const group = {
  id: 'group1', name: 'Equipe', unitId: 'unitA', description: null, photo: null, invites: [],
  members: [{ userId: 'alice', role: 'OWNER', user: { name: 'Alice' } },
    { userId: 'bob', role: 'MEMBER', user: { name: 'Bob' } }]
};
const format = (row) => ({ id: row.notification.id, metadata: row.notification.metadata, isRead: Boolean(row.readAt) });

function fixture() {
  const ops = [];
  const socket = [];
  const tx = {
    chatGroup: {
      findFirst: async ({ where }) => {
        ops.push(['findGroup', where]);
        return where.id === group.id && where.unitId === group.unitId &&
          group.members.some((m) => m.userId === where.members.some.userId) ? group : null;
      },
      create: async ({ data }) => {
        ops.push(['createGroup', data]);
        return { ...group, name: data.name, members: [{ userId: data.members.create.userId, role: 'OWNER' }] };
      },
      update: async (data) => ops.push(['groupUpdate', data])
    },
    chatGroupMember: {
      create: async (data) => ops.push(['join', data]),
      update: async (data) => ops.push(['memberUpdate', data]),
      delete: async (data) => ops.push(['memberDelete', data])
    },
    chatGroupInvite: {
      findFirst: async ({ where }) => {
        ops.push(['findInvite', where]);
        if (where.id !== 'invite1' || where.userId !== 'carol' || where.group.unitId !== 'unitA') return null;
        return { id: 'invite1', groupId: 'group1', userId: 'carol', notificationId: 'notice1', group };
      },
      create: async ({ data }) => {
        ops.push(['createInvite', data]);
        return { id: 'invite1' };
      },
      update: async (data) => ops.push(['linkNotification', data]),
      delete: async (data) => ops.push(['deleteInvite', data])
    },
    chatGroupMessage: {
      create: async ({ data }) => {
        ops.push(['createMessage', data]);
        return { id: 'message1', ...data, sender: { name: 'Bob' }, createdAt: new Date() };
      }
    },
    user: {
      count: async ({ where }) => {
        ops.push(['eligible', where]);
        return [owner, col, recipient, stranger].filter((u) =>
          u.unitId === where.unitId && u.isActive === where.isActive && where.id.in.includes(u.id)).length;
      }
    },
    notification: {
      create: async ({ data }) => {
        ops.push(['notify'], ['notifyData', data]);
        return { id: 'notice1', metadata: data.metadata, recipients: [{ userId: data.recipients.create.userId }] };
      },
      update: async ({ data }) => {
        ops.push(['resolveNotice', data]);
        return { id: 'notice1', metadata: data.metadata, recipients: [{ userId: 'carol', readAt: new Date() }] };
      }
    }
  };
  const prisma = {
    $transaction: async (run, options) => {
      assert.equal(options.isolationLevel, 'Serializable');
      return run(tx);
    }
  };
  const handlers = createChatGroupHandlers(prisma, format);
  const req = (user, body, params = {}) => ({ user, body, params, query: {}, app: { get: () => ({
    toUser: (...args) => socket.push(args)
  }) } });
  const task = async (name, request) => {
    const response = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(payload) { this.data = payload; return this; } };
    await handlers[name](request, response);
    return { status: response.statusCode, data: response.data };
  };
  return { ops, req, task, socket };
}

test('group message length and invitation selection use bounded validation', () => {
  assert.equal(groupText('a'.repeat(220), 220, 'Mensagem', true).length, 220);
  assert.throws(() => groupText('a'.repeat(221), 220, 'Mensagem', true), { status: 400 });
  assert.throws(() => groupText(' ', 220, 'Mensagem', true), { status: 400 });
  assert.throws(() => groupText({ body: 'not a string' }, 220, 'Mensagem', true), { status: 400 });
  assert.deepEqual(groupInviteTargets(['bob', 'bob']), ['bob']);
  assert.throws(() => groupInviteTargets(Array.from({ length: 21 }, (_, n) => String(n))), { status: 400 });
});

test('owner, administrator and member powers remain distinct', () => {
  assert.equal(canChangeGroupMember('promote', 'OWNER', 'MEMBER'), true);
  assert.equal(canChangeGroupMember('promote', 'ADMIN', 'MEMBER'), false);
  assert.equal(canChangeGroupMember('transfer', 'OWNER', 'ADMIN'), true);
  assert.equal(canChangeGroupMember('transfer', 'OWNER', 'MEMBER'), false);
  assert.equal(canChangeGroupMember('remove', 'ADMIN', 'ADMIN'), false);
  assert.equal(canChangeGroupMember('remove', 'ADMIN', 'OWNER'), false);
  assert.equal(canChangeGroupMember('remove', 'ADMIN', 'MEMBER'), true);
  assert.equal(canChangeGroupMember('remove', 'MEMBER', 'MEMBER'), false);
  assert.equal(canChangeGroupMember('remove', 'OWNER', 'ADMIN', true), false);
});

test('authorized participant sends 220, payload above limit never touches DB', async () => {
  const { ops, req, task, socket } = fixture();
  const bad = await task('sendChatGroupMessage', req(col, { body: 'a'.repeat(221) }, { groupId: group.id }));
  assert.equal(bad.status, 400);
  assert.equal(ops.length, 0);
  const ok = await task('sendChatGroupMessage', req(col, { body: 'a'.repeat(220) }, { groupId: group.id }));
  assert.equal(ok.status, 201);
  assert.equal(ok.data.message.body.length, 220);
  assert.deepEqual(socket.map(([id, event]) => [id, event]), [['alice', 'chat_group_updated'], ['bob', 'chat_group_updated']]);
});

test('non-member and staff from another unit cannot read or write group contents', async () => {
  const { ops, req, task, socket } = fixture();
  for (const who of [recipient, stranger]) {
    assert.equal((await task('getChatGroupMessages', req(who, {}, { groupId: group.id }))).status, 404);
    assert.equal((await task('sendChatGroupMessage', req(who, { body: 'oi' }, { groupId: group.id }))).status, 404);
  }
  assert.ok(ops.every(([operation]) => operation === 'findGroup'));
  assert.equal(socket.length, 0);
});

test('ordinary participant may invite same unit, cannot remove or invite cross-unit', async () => {
  const { ops, req, task, socket } = fixture();
  const bad = await task('inviteToChatGroup', req(col, { userIds: ['eve'] }, { groupId: group.id }));
  const removal = await task('changeChatGroupMember', req(col, { action: 'remove' }, { groupId: group.id, userId: owner.id }));
  assert.equal(bad.status, 400);
  assert.equal(removal.status, 403);
  assert.equal(socket.length, 0);
  const ok = await task('inviteToChatGroup', req(col, { userIds: ['carol', 'carol'] }, { groupId: group.id }));
  assert.equal(ok.data.invited, 1);
  const notify = ops.find(([operation]) => operation === 'notifyData')[1];
  assert.equal(notify.unitId, 'unitA');
  assert.deepEqual(notify.recipients, { create: { userId: 'carol' } });
  assert.deepEqual(socket.filter(([, event]) => event === 'notification_new').map(([id]) => id), ['carol']);
});

test('only recipient can accept, membership and notification change are in one transaction', async () => {
  const { ops, req, task, socket } = fixture();
  const blocked = await task('decideChatGroupInvite', req(col, { decision: 'accept' }, { inviteId: 'invite1' }));
  assert.equal(blocked.status, 404);
  const accepted = await task('decideChatGroupInvite', req(recipient, { decision: 'accept' }, { inviteId: 'invite1' }));
  assert.deepEqual(accepted, { status: 200, data: { groupId: 'group1' } });
  assert.deepEqual(ops.find(([operation]) => operation === 'join')[1].data, { groupId: 'group1', userId: 'carol' });
  assert.equal(ops.find(([operation]) => operation === 'resolveNotice')[1].metadata.status, 'ACCEPTED');
  assert.deepEqual(socket.filter(([, event]) => event === 'notification_updated').map(([id]) => id), ['carol']);
});

test('owner may promote but must transfer ownership before leaving a nonempty group', async () => {
  const { ops, req, task } = fixture();
  const cannotLeave = await task('leaveChatGroup', req(owner, {}, { groupId: group.id }));
  assert.equal(cannotLeave.status, 409);
  const promoted = await task('changeChatGroupMember', req(owner, { action: 'promote' }, { groupId: group.id, userId: col.id }));
  assert.equal(promoted.status, 200);
  assert.equal(ops.find(([operation]) => operation === 'memberUpdate')[1].data.role, 'ADMIN');
});
