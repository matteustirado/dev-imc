import test from 'node:test';
import assert from 'node:assert/strict';
import { staffDirectoryDisplay } from './staffDirectoryDisplay.js';

test('uses only directory name, position and sector in the display copy, preserving privileges and local records', () => {
  const person = { id: 'local', name: 'Nome local', role: 'SUPERVISOR', position: 'Supervisor', sector: 'Operação', directory: {
    name: 'Nome RH', position: 'Recepcionista', sector: 'Recepção', role: 'DEVELOPER', id: 'external'
  }};
  const display = staffDirectoryDisplay(person);
  assert.equal(display.name, 'Nome RH');
  assert.equal(display.position, 'Recepcionista');
  assert.equal(display.sector, 'Recepção');
  assert.equal(display.role, 'SUPERVISOR');
  assert.equal(display.id, 'local');
  assert.equal(person.position, 'Supervisor');
});

test('uses local presentation values only when directory data is unavailable', () => {
  const person = { name: 'Local', position: 'Supervisor', sector: 'Operação' };
  assert.equal(staffDirectoryDisplay(person), person);
  assert.equal(staffDirectoryDisplay({ ...person, directory: { name: '', position: null } }).name, 'Local');
  assert.equal(staffDirectoryDisplay({ ...person, directory: { name: 'RH' } }).position, 'Supervisor');
});
