import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';

export function useLockerHold(shiftId, onExpire) {
  const queryClient = useQueryClient();
  const draftRef = useRef(null);
  const savedDrafts = useRef(new Map());
  const mounted = useRef(true);
  const busy = useRef(false);
  const version = useRef(0);
  const expires = useRef(onExpire);
  expires.current = onExpire;
  const [pending, setPending] = useState(false);
  const [hold, setHold] = useState(null);

  const refresh = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['lockers'] });
    queryClient.invalidateQueries({ queryKey: ['operational-summary'] });
  }, [queryClient]);

  const remove = useCallback(async (draftId) => {
    if (!draftId) return;
    try {
      await api.delete(`/lockers/hold/${draftId}`, { skipGlobalErrorBanner: true });
    } catch {
      return;
    } finally {
      refresh();
    }
  }, [refresh]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      version.current++;
      if (!busy.current) void remove(draftRef.current);
      for (const id of savedDrafts.current.keys()) void remove(id);
      savedDrafts.current.clear();
    };
  }, [remove]);

  const release = useCallback(async () => {
    version.current++;
    if (mounted.current) setHold(null);
    if (busy.current || !draftRef.current) return;
    busy.current = true;
    if (mounted.current) setPending(true);
    try {
      await remove(draftRef.current);
      draftRef.current = null;
    } finally {
      busy.current = false;
      if (mounted.current) setPending(false);
    }
  }, [remove]);

  const reserve = useCallback(async (locker) => {
    if (!locker?.id || !shiftId || busy.current) return false;
    if (!draftRef.current) draftRef.current = crypto.randomUUID();
    const draftId = draftRef.current;
    const generation = ++version.current;
    busy.current = true;
    setPending(true);
    try {
      const { data } = await api.put(`/lockers/hold/${draftId}`, { shiftId, lockerId: locker.id });
      if (!mounted.current || generation !== version.current) return false;
      const next = { draftId, lockerId: locker.id, expiresAt: data.expiresAt };
      setHold(next);
      return true;
    } catch (err) {
      if (!mounted.current || generation !== version.current) return false;
      throw err;
    } finally {
      if (!mounted.current || generation !== version.current) {
        await remove(draftId);
        draftRef.current = null;
      }
      busy.current = false;
      if (mounted.current) setPending(false);
      refresh();
    }
  }, [refresh, remove, shiftId]);

  useEffect(() => {
    if (!hold) return;
    const finish = () => {
      if (Date.now() < Date.parse(hold.expiresAt)) return;
      setHold(null);
      expires.current?.();
      refresh();
    };
    const timer = setTimeout(finish, Math.max(0, Date.parse(hold.expiresAt) - Date.now()) + 25);
    document.addEventListener('visibilitychange', finish);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', finish);
    };
  }, [hold, refresh]);

  const park = () => {
    if (!hold || busy.current) return false;
    savedDrafts.current.set(hold.draftId, hold);
    version.current++;
    draftRef.current = null;
    setHold(null);
    return true;
  };

  const releaseParked = useCallback(async (keep) => {
    const ids = [...savedDrafts.current.keys()].filter((id) => id !== keep);
    for (const id of ids) savedDrafts.current.delete(id);
    await Promise.all(ids.map(remove));
  }, [remove]);

  const restoreParked = async (snapshot) => {
    if (!snapshot || !savedDrafts.current.has(snapshot.draftId) || busy.current) return false;
    savedDrafts.current.delete(snapshot.draftId);
    draftRef.current = snapshot.draftId;
    setHold(null);
    try {
      return await reserve({ id: snapshot.lockerId });
    } catch {
      await release();
      return false;
    }
  };

  const refreshParked = async () => {
    for (const item of savedDrafts.current.values()) {
      const { data } = await api.put(`/lockers/hold/${item.draftId}`, { shiftId, lockerId: item.lockerId });
      item.expiresAt = data.expiresAt;
    }
  };

  return { hold, pending, release, reserve, park, releaseParked, restoreParked, refreshParked };
}
