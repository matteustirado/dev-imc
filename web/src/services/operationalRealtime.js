const historyKeys = ['operational-summary', 'operational-history'];
const shiftKeys = ['current-shift', 'close-shift-data', 'operational-summary'];
const operationalReports = ['port_flow', 'port_return'];
const checkoutReports = ['fin_dre', 'fin_cupons', ...operationalReports];
const cashReports = ['fin_dre', 'fin_sangrias'];

const events = {
  new_checkin: [historyKeys, operationalReports],
  checkout_completed: [[...historyKeys, 'eligible-returns', 'close-shift-data'], checkoutReports],
  return_reopened: [[...historyKeys, 'eligible-returns'], operationalReports],
  consumption_updated: [historyKeys, []],
  returns_updated: [['eligible-returns', 'operational-summary'], ['port_return']],
  lockers_updated: [['lockers', 'operational-summary'], []],
  shift_opened: [shiftKeys, ['fin_auditoria']],
  shift_closed: [shiftKeys, ['fin_auditoria']],
  qa_closing_removed: [shiftKeys, ['fin_auditoria']],
  cash_movements_updated: [['close-shift-data'], cashReports]
};

const unitQueries = new Set([
  'operational-summary', 'operational-history', 'eligible-returns', 'close-shift-data'
]);

const recovery = [
  [...new Set(Object.values(events).flatMap(([queries]) => queries))],
  [...new Set(Object.values(events).flatMap(([, reports]) => reports))]
];

export const reportQueryKey = (unitId, reportId, ...params) => ['reports', unitId, reportId, ...params];

export function subscribeOperationalRealtime({ socket, queryClient, unitId, page = globalThis.document }) {
  const refresh = ([queries, reports]) => {
    for (const name of queries) {
      queryClient.invalidateQueries({ queryKey: unitQueries.has(name) ? [name, unitId] : [name] });
    }
    for (const reportId of reports) {
      queryClient.invalidateQueries({ queryKey: reportQueryKey(unitId, reportId) });
    }
  };

  const listeners = Object.entries(events).map(([event, targets]) => [
    event,
    (payload) => {
      if (payload?.unitId === unitId) refresh(targets);
    }
  ]);
  const resync = () => refresh(recovery);
  const onVisibilityChange = () => {
    if (page.visibilityState === 'visible') resync();
  };

  for (const [event, handler] of listeners) socket.on(event, handler);
  socket.on('connect', resync);
  page?.addEventListener('visibilitychange', onVisibilityChange);

  return () => {
    for (const [event, handler] of listeners) socket.off(event, handler);
    socket.off('connect', resync);
    page?.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
