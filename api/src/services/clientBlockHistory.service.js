import { CLIENT_BLOCK_APPROVAL, CLIENT_BLOCK_MANAGER } from './clientBlockReview.service.js';

const REVIEW_STATUSES = new Set(['ALL', 'PENDING', 'APPROVED', 'REJECTED']);
const PAGE_SIZE = 20;
const MAX_PAGE = 1000;

export function canListClientBlockHistory(actor) {
  return Boolean(actor?.id && actor.unitId && actor.role === CLIENT_BLOCK_MANAGER && actor.effectiveRole !== 'SYSTEM');
}

export function parseHistoryListInput(body = {}) {
  const { query = '', status = 'ALL', page = 0 } = body || {};
  if (typeof query !== 'string' || query.length > 100 || !REVIEW_STATUSES.has(status) ||
      !Number.isInteger(page) || page < 0 || page > MAX_PAGE) {
    throw { status: 400, message: 'Confira os filtros e a página informada.' };
  }
  return { query: query.trim().toLowerCase().replace(/^@+/, ''), status, page };
}

export async function listClientBlockHistory(db, actor, body) {
  if (!canListClientBlockHistory(actor)) throw { status: 403, message: 'Somente a gerência pode consultar estas ocorrências.' };
  const { query, status, page } = parseHistoryListInput(body);
  // A aprovação permanece vinculada aos destinatários da notificação original, sem ampliar o acesso ao relato.
  const rows = await db.$queryRaw`
    SELECT i.id, i.subjectName AS name, i.subjectUsername AS username,
           i.subjectClientAccountId IS NOT NULL AS account,
           i.incidentKind AS kind, i.blockReason AS reason, i.occurredAt, i.createdAt,
           i.reviewStatus AS status, i.reviewedAt, i.blockDurationDays, i.blockExpiresAt
      FROM Incident i
      INNER JOIN Notification n ON n.id = i.approvalNotificationId AND n.unitId = i.unitId
      INNER JOIN NotificationRecipient nr ON nr.notificationId = n.id AND nr.userId = ${actor.id}
     WHERE i.unitId = ${actor.unitId} AND i.category = ${CLIENT_BLOCK_APPROVAL}
       AND i.userId <> ${actor.id}
       AND i.reviewStatus IN ('PENDING', 'APPROVED', 'REJECTED')
       AND (${status} = 'ALL' OR i.reviewStatus = ${status})
       AND (${query} = '' OR LOCATE(${query}, LOWER(COALESCE(i.subjectName, ''))) > 0
                         OR LOCATE(${query}, LOWER(COALESCE(i.subjectUsername, ''))) > 0
                         OR LOCATE(${query}, LOWER(COALESCE(i.blockReason, ''))) > 0)
     ORDER BY i.createdAt DESC, i.id DESC
     LIMIT ${PAGE_SIZE + 1} OFFSET ${page * PAGE_SIZE}
  `;
  return {
    items: rows.slice(0, PAGE_SIZE).map(({ id, name, username, account, kind, reason, occurredAt, createdAt,
      status, reviewedAt, blockDurationDays, blockExpiresAt }) => ({
      id, name, username, account: Boolean(account), kind, reason, occurredAt, createdAt,
      status, reviewedAt, blockDurationDays, blockExpiresAt
    })),
    hasNext: rows.length > PAGE_SIZE && page < MAX_PAGE
  };
}
