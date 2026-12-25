import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';
import { TUTORIALS } from './catalog';

function config(account) {
  return { headers: { 'X-Vortice-Tutorial-Account': account }, skipGlobalErrorBanner: true, timeout: 8000 };
}

export function useModuleTutorials({ user, mode, ready, autoReady }) {
  const account = user?.id || null;
  const profileKey = JSON.stringify([account, user?.role, user?.effectiveRole, user?.position, user?.consumptionStation]);
  const [listing, setListing] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [replaying, setReplaying] = useState(false);
  const [revision, setRevision] = useState(0);
  const current = useRef({ account, profileKey, mode, ready, autoReady });
  current.current = { account, profileKey, mode, ready, autoReady };
  const requests = useRef(new Map());
  const shown = useRef(new Set());
  const manual = useRef(false);
  const known = listing?.profileKey === profileKey ? listing : null;
  const visible = dialog?.profileKey === profileKey && ready ? dialog : null;
  const replayLoading = replaying && ready;
  const retry = useCallback(() => setRevision(n => n + 1), []);

  useEffect(() => {
    requests.current.clear();
    shown.current.clear();
    manual.current = false;
    setDialog(null);
    setListing(null);
    setReplaying(false);
  }, [profileKey]);

  useEffect(() => {
    if (!ready || !account) return;
    if (known?.data && !revision) return;
    let live = true;
    let retryTimer;
    const read = async (attempt = 0) => {
      try {
        const { data } = await api.get('/profile/tutorials', config(account));
        if (!live || current.current.profileKey !== profileKey) return;
        if (!Array.isArray(data?.modes) || !Array.isArray(data?.records)) throw new Error('Invalid tutorial status');
        setListing({ account, profileKey, data, error: false });
      } catch {
        if (!live) return;
        if (!attempt) retryTimer = setTimeout(() => read(1), 1500);
        else setListing({ account, profileKey, data: null, error: true });
      }
    };
    read();
    return () => { live = false; clearTimeout(retryTimer); };
  }, [account, profileKey, ready, mode, revision]); // Avoid refetching on each view render.

  function remember(accountId, record) {
    if (!record || current.current.profileKey !== profileKey || current.current.account !== accountId) return;
    setListing(previous => previous?.profileKey === profileKey && previous.account === accountId && previous.data
      ? { ...previous, data: { ...previous.data, records: [...previous.data.records.filter(r => r.moduleKey !== record.moduleKey), record] } }
      : previous);
  }

  const available = known?.data?.modes?.filter(key => Object.hasOwn(TUTORIALS, key)) || [];
  useEffect(() => {
    if (!account || !ready || !autoReady || !mode || visible || replayLoading || manual.current || !known?.data || !available.includes(mode)) return;
    const key = profileKey + ':' + mode;
    if (shown.current.has(key)) return;
    const existing = known.data.records.find(record => record.moduleKey === mode);
    if (existing && !requests.current.has(key)) return;
    let live = true;
    let timer;
    let retryTimer;
    function run(attempt = 0) {
      if (!live || current.current.profileKey !== profileKey || current.current.mode !== mode || !current.current.autoReady || manual.current) return;
      if (!requests.current.has(key)) {
        requests.current.set(key, api.post('/profile/tutorials/' + mode + '/start', {}, config(account)).then(response => response.data));
      }
      const request = requests.current.get(key);
      request.then(result => {
        if (!live || current.current.profileKey !== profileKey || current.current.mode !== mode || manual.current) return;
        shown.current.add(key);
        remember(account, result.record);
        if (result?.claimed === true) setDialog({ account, profileKey, mode, claimed: true, manual: false });
      }).catch(() => {
        if (requests.current.get(key) === request) requests.current.delete(key);
        if (live && !attempt) retryTimer = setTimeout(() => run(1), 1800);
      });
    }
    timer = setTimeout(run, 300);
    return () => { live = false; clearTimeout(timer); clearTimeout(retryTimer); };
  }, [account, profileKey, mode, ready, autoReady, known?.data, Boolean(visible), replayLoading]);

  async function replay(key, beforeOpen) {
    if (!ready || !account || !available.includes(key) || manual.current || visible) return false;
    manual.current = true;
    setReplaying(true);
    try {
      const { data } = await api.post('/profile/tutorials/' + key + '/replay', {}, config(account));
      if (current.current.profileKey !== profileKey || !current.current.ready || data?.replay !== true) return false;
      shown.current.add(profileKey + ':' + key);
      remember(account, data.record);
      beforeOpen?.(key);
      setDialog({ account, profileKey, mode: key, claimed: data.record?.finishedAt == null, manual: true });
      return true;
    } catch {
      return false;
    } finally {
      if (current.current.profileKey === profileKey) {
        manual.current = false;
        setReplaying(false);
      }
    }
  }

  function finish(disposition) {
    const entry = visible;
    setDialog(null);
    if (!entry?.claimed || current.current.profileKey !== entry.profileKey) return;
    const save = async (retryOnce = true) => {
      if (current.current.profileKey !== entry.profileKey) return;
      try {
        const { data } = await api.post('/profile/tutorials/' + entry.mode + '/finish', { disposition }, config(entry.account));
        remember(entry.account, data.record);
      } catch {
        if (retryOnce && current.current.profileKey === entry.profileKey) setTimeout(() => save(false), 1500);
      }
    };
    save();
  }

  return { available, records: known?.data?.records || [], loading: !known && ready, error: known?.error, retry, replay, replayLoading, dialog: visible, finish };
}
