import prisma from '../config/db.js';
import {
  getPrivateResumeObject,
  deletePrivateResumeKey
} from '../services/storage.service.js';

const VALID_STATUSES = new Set([
  'RECEIVED',
  'REVIEWING',
  'INTERVIEW',
  'HIRED',
  'ARCHIVED'
]);

function formatApplication(app) {
  return {
    id: app.id,
    protocol: app.protocol,
    fullName: app.fullName,
    email: app.email,
    ddi: app.ddi || '',
    phone: app.phone || '',
    fullPhone: app.fullPhone || '',
    area: app.area,
    message: app.message || '',
    locale: app.locale || 'pt',
    clientId: app.clientId || null,
    username: app.username || null,
    resumeOriginalName: app.resumeOriginalName || 'curriculo.pdf',
    resumeSize: app.resumeSize || 0,
    status: app.status,
    internalNotes: app.internalNotes || '',
    reviewedBy: app.reviewedBy
      ? { id: app.reviewedBy.id, name: app.reviewedBy.name }
      : null,
    createdAt: app.createdAt,
    updatedAt: app.updatedAt
  };
}

export const getRecruitmentApplications = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const rawArea = String(req.query.area || '').trim();
    const rawStatus = String(req.query.status || '').trim().toUpperCase();
    const rawSearch = String(req.query.search || '').trim();

    const where = {
      unitId,
      ...(rawArea && rawArea !== 'ALL' ? { area: rawArea } : {}),
      ...(rawStatus && VALID_STATUSES.has(rawStatus) ? { status: rawStatus } : {}),
      ...(rawSearch
        ? {
            OR: [
              { fullName: { contains: rawSearch } },
              { email: { contains: rawSearch } },
              { protocol: { contains: rawSearch } },
              { username: { contains: rawSearch } },
              { area: { contains: rawSearch } }
            ]
          }
        : {})
    };

    const [applications, allMeta] = await Promise.all([
      prisma.careerApplication.findMany({
        where,
        include: {
          reviewedBy: { select: { id: true, name: true } }
        },
        orderBy: [{ createdAt: 'desc' }]
      }),
      prisma.careerApplication.findMany({
        where: { unitId },
        select: { area: true, status: true }
      })
    ]);

    const areasSet = new Set();
    const statusCounts = {
      ALL: allMeta.length,
      RECEIVED: 0,
      REVIEWING: 0,
      INTERVIEW: 0,
      HIRED: 0,
      ARCHIVED: 0
    };

    for (const row of allMeta) {
      if (row.area) areasSet.add(row.area);
      if (statusCounts[row.status] !== undefined) {
        statusCounts[row.status] += 1;
      }
    }

    return res.json({
      applications: applications.map(formatApplication),
      areas: Array.from(areasSet).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      counts: statusCounts
    });
  } catch (error) {
    console.error('[Recruitment List Error]', error);
    return res.status(500).json({ error: 'Erro interno ao listar candidaturas.' });
  }
};

export const updateRecruitmentApplication = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const { id } = req.params;
    const body = req.body || {};

    const existing = await prisma.careerApplication.findFirst({
      where: { id, unitId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Candidatura não encontrada.' });
    }

    const nextStatus = body.status ? String(body.status).trim().toUpperCase() : existing.status;
    if (!VALID_STATUSES.has(nextStatus)) {
      return res.status(400).json({ error: 'Status de recrutamento inválido.' });
    }

    const nextNotes =
      body.internalNotes !== undefined
        ? String(body.internalNotes || '').trim().slice(0, 3000) || null
        : existing.internalNotes;

    const updated = await prisma.$transaction(async (tx) => {
      const record = await tx.careerApplication.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          internalNotes: nextNotes,
          reviewedById: actor.id
        },
        include: {
          reviewedBy: { select: { id: true, name: true } }
        }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: actor.id,
          action: 'RECRUITMENT_APPLICATION_UPDATED',
          entityType: 'CareerApplication',
          entityId: record.id,
          details: {
            protocol: record.protocol,
            previousStatus: existing.status,
            nextStatus
          }
        }
      });

      return record;
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('recruitment_updated', { unitId, id: updated.id });
    }

    return res.json({
      success: true,
      application: formatApplication(updated)
    });
  } catch (error) {
    console.error('[Recruitment Update Error]', error);
    return res.status(500).json({ error: 'Erro interno ao atualizar candidatura.' });
  }
};

export const downloadApplicationResume = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { id } = req.params;

    const application = await prisma.careerApplication.findFirst({
      where: { id, unitId },
      select: {
        id: true,
        protocol: true,
        fullName: true,
        resumeKey: true,
        resumeOriginalName: true
      }
    });

    if (!application) {
      return res.status(404).json({ error: 'Candidatura não encontrada.' });
    }

    const fileObj = await getPrivateResumeObject(application.resumeKey, unitId);

    const safeSlug = String(application.fullName || 'candidato')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 40) || 'candidato';

    const downloadFilename = `curriculo_${application.protocol}_${safeSlug}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${downloadFilename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    if (fileObj.contentLength) {
      res.setHeader('Content-Length', String(fileObj.contentLength));
    }

    if (fileObj.kind === 'buffer') {
      return res.send(fileObj.body);
    }

    if (fileObj.body && typeof fileObj.body.pipe === 'function') {
      fileObj.body.on('error', () => {
        if (!res.headersSent) res.status(500).end();
        else res.end();
      });
      return fileObj.body.pipe(res);
    }

    const bytes = await fileObj.body.transformToByteArray();
    return res.send(Buffer.from(bytes));
  } catch (error) {
    if (error?.name === 'NoSuchKey' || error?.code === 'ENOENT' || error?.$metadata?.httpStatusCode === 404) {
      return res.status(404).json({ error: 'Arquivo de currículo não encontrado no armazenamento.' });
    }
    if (error?.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('[Recruitment Resume Download Error]', error);
    return res.status(500).json({ error: 'Erro interno ao baixar currículo.' });
  }
};

export const deleteRecruitmentApplication = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const { id } = req.params;

    const existing = await prisma.careerApplication.findFirst({
      where: { id, unitId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Candidatura não encontrada.' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.careerApplication.delete({ where: { id: existing.id } });
      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: actor.id,
          action: 'RECRUITMENT_APPLICATION_DELETED',
          entityType: 'CareerApplication',
          entityId: existing.id,
          details: {
            protocol: existing.protocol,
            fullName: existing.fullName,
            area: existing.area
          }
        }
      });
    });

    await deletePrivateResumeKey(existing.resumeKey);

    const io = req.app.get('io');
    if (io) {
      io.emit('recruitment_updated', { unitId, id: existing.id, deleted: true });
    }

    return res.json({ success: true });
  } catch (error) {
    console.error('[Recruitment Delete Error]', error);
    return res.status(500).json({ error: 'Erro interno ao excluir candidatura.' });
  }
};