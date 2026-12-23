import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canAccessEmployeePortal, employeePortalStatus } from './EmployeePortalModel.js';

test('employees with genuine session may open the personal portal, but terminals and clients may not', () => {
  for (const role of ['NONE', 'RECEPTION', 'CONSUMPTION', 'ATTENDANT', 'BARMAN', 'SUPERVISOR', 'ADMIN', 'MARKETING', 'DEVELOPER']) {
    assert.equal(canAccessEmployeePortal({ id: 'staff', role }), true);
  }
  for (const user of [null, {}, { id: 'staff' }, { id: 'staff', role: 'UNKNOWN' }, { id: 'staff', role: 'CLIENT' }, { id: 'staff', role: 'SYSTEM' },
    { id: 'staff', role: 'DEVELOPER', position: 'Sistema' }, { id: 'staff', effectiveRole: 'SYSTEM' }]) {
    assert.equal(canAccessEmployeePortal(user), false);
  }
});

test('integration presentation fails closed without a known server status', () => {
  assert.equal(employeePortalStatus({ pending: true }), 'checking');
  assert.equal(employeePortalStatus({ data: { status: 'link_required' } }), 'link_required');
  assert.equal(employeePortalStatus({ data: { status: 'linked', livePunchSupported: false } }), 'linked');
  assert.equal(employeePortalStatus({ data: { status: 'unconfigured' } }), 'unconfigured');
  assert.equal(employeePortalStatus({ data: { status: 'connected', livePunchSupported: true } }), 'unavailable');
  assert.equal(employeePortalStatus({ data: null }), 'unavailable');
  assert.equal(employeePortalStatus({ error: { response: { status: 403 } } }), 'forbidden');
  assert.equal(employeePortalStatus({ error: { response: { status: 401 } } }), 'forbidden');
  assert.equal(employeePortalStatus({ error: { response: { status: 500 } } }), 'unavailable');
});
