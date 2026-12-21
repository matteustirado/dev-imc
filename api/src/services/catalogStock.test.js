import test from 'node:test';
import assert from 'node:assert/strict';
import { getCatalogStockLimits } from './stockLedger.service.js';

const now = new Date('2026-12-21T04:00:00.000Z');
const link = (inventoryItemId, quantity) => ({ inventoryItemId, quantity });
const product = (id, components = [], recipes = []) => ({
  id, productStockComponentRecords: components, recipeRecords: recipes
});
const stock = (id, currentStock, reservedStock = 0, extras = {}) => ({ id, currentStock, reservedStock, ...extras });
const lot = (inventoryItemId, remainingQty, expiresAt) => ({ inventoryItemId, remainingQty, expiresAt });

function db(items, lots = []) {
  return {
    inventoryItem: { findMany: async ({ where }) => {
      assert.equal(where.unitId, 'ka'); assert.equal(where.isActive, true); assert.equal(where.isDraft, false);
      return items.filter((item) => where.id.in.includes(item.id));
    }},
    inventoryLot: { findMany: async ({ where }) => {
      assert.equal(where.unitId, 'ka'); assert.equal(where.status, 'ACTIVE');
      return lots.filter((entry) => where.inventoryItemId.in.includes(entry.inventoryItemId));
    }}
  };
}

test('catalog hides last reserved unit, then showable limit returns when replenished', async () => {
  const items = [stock('can', 2, 1)];
  const products = [product('coca', [link('can', 1)]), product('service')];
  const check = () => getCatalogStockLimits(db(items), { unitId: 'ka', products, now });
  assert.deepEqual([...await check()], [['coca', 1]]);
  items[0].reservedStock = 2;
  assert.deepEqual([...await check()], [['coca', 0]]);
  items[0].currentStock = 4;
  assert.deepEqual([...await check()], [['coca', 2]]);
});

test('quantity per serving aggregates repeated components and missing stock rows are unavailable', async () => {
  const products = [product('shot', [link('tequila', 35), link('tequila', 15)]), product('missing', [link('inactive', 1)])];
  const limits = await getCatalogStockLimits(db([stock('tequila', 49.9)]), { unitId: 'ka', products, now });
  assert.deepEqual([...limits], [['shot', 0], ['missing', 0]]);
});

test('active drink recipe uses its prepared output stock and ignores expired lots', async () => {
  const batch = { id: 'base', measureUnit: 'ML', baseUnit: 'ml' };
  const recipe = { versions: [{ id: 'v1', yieldQty: 2, components: [
    { quantity: 270, subRecipe: { outputInventoryItem: batch } }
  ] }] };
  const products = [product('drink', [link('fallback', 1)], [recipe])];
  const items = [stock('base', 500, 50, { isPreparedItem: true }), stock('fallback', 99)];
  const lots = [lot('base', 300, '2026-12-20'), lot('base', 200, '2026-12-22')];
  const limits = await getCatalogStockLimits(db(items, lots), { unitId: 'ka', products, now });
  assert.deepEqual([...limits], [['drink', 1]]);
  items[0].reservedStock = 70;
  assert.deepEqual([...await getCatalogStockLimits(db(items, lots), { unitId: 'ka', products, now })], [['drink', 0]]);
});
