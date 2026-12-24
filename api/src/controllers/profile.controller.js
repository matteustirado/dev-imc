import prisma from '../config/db.js';
import { parsePersonalContactPatch, personalProfileData, loadOwnSiteRegistration } from '../services/staffProfilePersonal.service.js';
import { loadGestaoDirectoryDisplays } from '../services/solidesSync.service.js';
import { staffCredential, provisionLimitedStaffHash } from '../services/staffPortalPolicy.js';

function rejectForeignMediaReference(incoming, existing) {
  if (typeof incoming !== 'string') return;
  const key = extractMediaKey(incoming);
  if (key && key !== extractMediaKey(existing)) throw { status: 400, message: 'Envie uma nova imagem ou mantenha a imagem atual.' };
}
import {
  syncImageField,
  extractMediaKey,
  deleteMediaKey
} from '../services/storage.service.js';

async function loadBcrypt() {
  try {
    const mod = await import('bcryptjs');
    return mod.default || mod;
  } catch {
    const mod = await import('bcrypt');
    return mod.default || mod;
  }
}

async function formatProfileResponse(userRecord, actor) {
  const directory = (await loadGestaoDirectoryDisplays({ prisma, actor, userIds: [userRecord.id] })).get(userRecord.id) || null;
  const staff = userRecord.staffProfile || {};
  const pref = userRecord.preference || {};

  return {
    user: {
      id: userRecord.id,
      name: userRecord.name,
      directory,
      username: userRecord.username,
      email: userRecord.email || '',
      role: userRecord.role,
      unitId: userRecord.unitId,
      unitName: userRecord.unit?.name || '',
      hasBadgeKey: Boolean(userRecord.badgeKey),
      sector: staff.sector || '',
      position: staff.position || '',
      schedule: staff.schedule || ''
    },
    profile: {
      nickname: staff.nickname || '',
      chatBio: staff.chatBio || '',
      chatInstagram: staff.chatInstagram || '',
      chatX: staff.chatX || '',
      chatBubbleColor: staff.chatBubbleColor || 'jade',
      whatsapp: staff.whatsapp || '',
      emergencyName: staff.emergencyName || '',
      emergencyPhone: staff.emergencyPhone || '',
      avatarBase64: staff.avatarBase64 || null
    },
    personal: personalProfileData(staff, actor),
    siteRegistration: await loadOwnSiteRegistration(prisma, actor, userRecord),
    preferences: {
      preferredTheme: pref.preferredTheme === 'day' ? 'day' : 'night',
      dayWallpaper: pref.dayWallpaper || null,
      nightWallpaper: pref.nightWallpaper || null,
      soundNotifications: pref.soundNotifications ?? true
    }
  };
}

export const getMyProfile = async (req, res) => {
  try {
    const userId = req.user.id;

    const userRecord = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        unit: { select: { id: true, name: true } },
        staffProfile: true,
        preference: true
      }
    });

    if (!userRecord) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    return res.json(await formatProfileResponse(userRecord, req.user));
  } catch (error) {
    console.error('Erro ao buscar perfil do usuário:', error);
    return res.status(500).json({ error: 'Erro interno ao carregar perfil pessoal.' });
  }
};

export const updateMyProfile = async (req, res) => {
  let avatarSync = null;

  try {
    const userId = req.user.id;
    const unitId = req.user.unitId;
    const { nickname, whatsapp, emergencyName, emergencyPhone, avatarBase64, chatBio, chatBubbleColor, chatInstagram, chatX } = req.body || {};

    const personalPatch = parsePersonalContactPatch(req.body || {}, req.user);

    if (chatBio != null && (typeof chatBio !== 'string' || chatBio.length > 180)) {
      return res.status(400).json({ error: 'A descrição do chat deve ter até 180 caracteres.' });
    }

    const socialHandles = [
      ['Instagram', 'chatInstagram', chatInstagram, /^[a-z0-9._]{1,30}$/i],
      ['X', 'chatX', chatX, /^[a-z0-9_]{1,30}$/i]
    ];
    const socialUpdate = {};
    for (const [label, field, value, pattern] of socialHandles) {
      if (value === undefined) continue;
      const handle = typeof value === 'string' ? value.trim().replace(/^@+/, '') : value;
      if (handle !== null && handle !== '' && (typeof handle !== 'string' || !pattern.test(handle))) {
        return res.status(400).json({ error: `Informe apenas o @ do ${label}.` });
      }
      socialUpdate[field] = handle || null;
    }
    if (chatBubbleColor !== undefined && !['jade', 'blue', 'lilac', 'graphite'].includes(chatBubbleColor)) {
      return res.status(400).json({ error: 'Escolha uma cor de conversa válida.' });
    }
    const chatUpdate = {
      ...(chatBio === undefined ? {} : { chatBio: chatBio?.trim() || null }),
      ...socialUpdate,
      ...(chatBubbleColor === undefined ? {} : { chatBubbleColor })
    };
    const cleanNickname = String(nickname || '').trim() || null;
    const cleanWhatsapp = String(whatsapp || '').trim() || null;
    const cleanEmergencyName = String(emergencyName || '').trim() || null;
    const cleanEmergencyPhone = String(emergencyPhone || '').trim() || null;

    if (avatarBase64 !== undefined) {
      const existingProfile = await prisma.staffProfile.findUnique({
        where: { userId },
        select: { avatarBase64: true }
      });

      if (req.user.role === 'NONE') rejectForeignMediaReference(avatarBase64, existingProfile?.avatarBase64);
      avatarSync = await syncImageField({
        incoming: avatarBase64,
        existing: existingProfile?.avatarBase64 || null,
        unitId,
        folder: 'team'
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.staffProfile.upsert({
        where: { userId },
        create: {
          userId,
          nickname: cleanNickname,
          ...chatUpdate,
          ...personalPatch,
          whatsapp: cleanWhatsapp,
          emergencyName: cleanEmergencyName,
          emergencyPhone: cleanEmergencyPhone,
          avatarBase64: avatarSync ? avatarSync.value : null
        },
        update: {
          ...chatUpdate,
          ...personalPatch,
          ...(nickname === undefined ? {} : { nickname: cleanNickname }),
          ...(whatsapp === undefined ? {} : { whatsapp: cleanWhatsapp }),
          ...(emergencyName === undefined ? {} : { emergencyName: cleanEmergencyName }),
          ...(emergencyPhone === undefined ? {} : { emergencyPhone: cleanEmergencyPhone }),
          ...(avatarSync ? { avatarBase64: avatarSync.value } : {})
        }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: userId,
          action: 'PROFILE_UPDATED',
          entityType: 'User',
          entityId: userId,
          details: { ...(nickname === undefined ? {} : { nicknameUpdated: true }), ...(Object.keys(chatUpdate).length ? { chatPreferencesUpdated: true } : {}), ...(Object.keys(personalPatch).length ? { personalFieldsUpdated: Object.keys(personalPatch) } : {}) }
        }
      });
    });

    if (avatarSync?.oldKeyToDelete) {
      await deleteMediaKey(avatarSync.oldKeyToDelete);
    }

    const updated = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        unit: { select: { id: true, name: true } },
        staffProfile: true,
        preference: true
      }
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('team_updated', { unitId });
    }

    return res.json({
      success: true,
      ...await formatProfileResponse(updated, req.user)
    });
  } catch (error) {
    if (avatarSync?.uploadedKey) {
      await deleteMediaKey(avatarSync.uploadedKey);
    }
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao atualizar perfil pessoal:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar dados do perfil.' });
  }
};

export const updateMyPreferences = async (req, res) => {
  let daySync = null;
  let nightSync = null;

  try {
    const userId = req.user.id;
    const unitId = req.user.unitId;
    const { preferredTheme, dayWallpaper, nightWallpaper, soundNotifications } = req.body || {};

    const existingPref = await prisma.userPreference.findUnique({
      where: { userId }
    });

    const updateData = {};

    if (preferredTheme !== undefined) {
      updateData.preferredTheme = preferredTheme === 'day' ? 'day' : 'night';
    }
    if (dayWallpaper !== undefined) {
      if (req.user.role === 'NONE') rejectForeignMediaReference(dayWallpaper, existingPref?.dayWallpaper);
      daySync = await syncImageField({
        incoming: dayWallpaper,
        existing: existingPref?.dayWallpaper || null,
        unitId,
        folder: 'wallpapers'
      });
      updateData.dayWallpaper = daySync.value;
    }
    if (nightWallpaper !== undefined) {
      if (req.user.role === 'NONE') rejectForeignMediaReference(nightWallpaper, existingPref?.nightWallpaper);
      nightSync = await syncImageField({
        incoming: nightWallpaper,
        existing: existingPref?.nightWallpaper || null,
        unitId,
        folder: 'wallpapers'
      });
      updateData.nightWallpaper = nightSync.value;
    }
    if (soundNotifications !== undefined) {
      updateData.soundNotifications = Boolean(soundNotifications);
    }

    await prisma.userPreference.upsert({
      where: { userId },
      create: {
        userId,
        preferredTheme: updateData.preferredTheme || 'night',
        dayWallpaper: updateData.dayWallpaper ?? null,
        nightWallpaper: updateData.nightWallpaper ?? null,
        soundNotifications: updateData.soundNotifications ?? true
      },
      update: updateData
    });

    const finalDayValue = daySync ? daySync.value : existingPref?.dayWallpaper;
    const finalNightValue = nightSync ? nightSync.value : existingPref?.nightWallpaper;
    const activeKeys = new Set(
      [extractMediaKey(finalDayValue, unitId), extractMediaKey(finalNightValue, unitId)].filter(Boolean)
    );

    const keysToDelete = new Set(
      [daySync?.oldKeyToDelete, nightSync?.oldKeyToDelete].filter((k) => k && !activeKeys.has(k))
    );

    for (const oldKey of keysToDelete) {
      await deleteMediaKey(oldKey);
    }

    const updated = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        unit: { select: { id: true, name: true } },
        staffProfile: true,
        preference: true
      }
    });

    return res.json({
      success: true,
      ...await formatProfileResponse(updated, req.user)
    });
  } catch (error) {
    if (daySync?.uploadedKey) await deleteMediaKey(daySync.uploadedKey);
    if (nightSync?.uploadedKey) await deleteMediaKey(nightSync.uploadedKey);
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao salvar preferências:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar preferências.' });
  }
};

export const changeMyPassword = async (req, res) => {
  try {
    const userId = req.user.id;
    const unitId = req.user.unitId;
    const { currentPassword, newPassword, confirmPassword } = req.body || {};

    const rawCurrent = String(currentPassword || '');
    const rawNew = String(newPassword || '');
    const rawConfirm = String(confirmPassword || '');

    if (!rawCurrent || !rawNew || !rawConfirm) {
      return res.status(400).json({ error: 'Preencha a senha atual, a nova senha e a confirmação.' });
    }

    if (rawNew.length < 8) {
      return res.status(400).json({ error: 'A nova senha deve ter pelo menos 8 caracteres.' });
    }

    if (rawNew.length > 200) {
      return res.status(400).json({ error: 'A nova senha excede o tamanho máximo permitido.' });
    }

    if (rawNew !== rawConfirm) {
      return res.status(400).json({ error: 'A confirmação de senha não confere.' });
    }

    if (rawCurrent === rawNew) {
      return res.status(400).json({ error: 'A nova senha deve ser diferente da senha atual.' });
    }

    const userRecord = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true, password: true, role: true }
    });

    if (!userRecord) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    if (userRecord.role === 'NONE' && Buffer.byteLength(rawNew, 'utf8') > 72) {
      return res.status(400).json({ error: 'A senha excede 72 bytes.' });
    }
    const bcrypt = await loadBcrypt();
    const hash = staffCredential(userRecord);
    const validCurrent = Boolean(hash && await bcrypt.compare(rawCurrent, hash));

    if (!validCurrent) {
      return res.status(401).json({ error: 'A senha atual informada está incorreta.' });
    }

    const digest = await bcrypt.hash(rawNew, 10);
    const newHash = userRecord.role === 'NONE' ? provisionLimitedStaffHash(digest) : digest;

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { password: newHash }
      });

      await tx.clientPortalSession.deleteMany({ where: { client: { mirrorStaffUserId: userId } } });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: userId,
          action: 'PASSWORD_CHANGED',
          entityType: 'User',
          entityId: userId
        }
      });
    });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao alterar senha:', error);
    return res.status(500).json({ error: 'Erro interno ao alterar senha.' });
  }
};
