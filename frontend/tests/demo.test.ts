import test from 'node:test';
import assert from 'node:assert/strict';
import { logisticsApi } from '../src/services/logisticsApi';
import { createSampleProofPhotoSvg, DEMO_ACCOUNTS } from '../src/data/seedData';

test('a local workspace starts empty and can take in one parcel', () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const previousFetch = globalThis.fetch;
  const values = new Map<string, string>();
  let networkCalls = 0;
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  } } });
  globalThis.fetch = async () => { networkCalls++; throw Error('The local workspace must not need a network'); };
  try {
    const empty = logisticsApi.resetDemoData();
    assert.equal(empty.shipments.length, 0);
    assert.equal(empty.branches.length, 0);
    assert.equal(empty.couriers.length, 0);
    const saved = logisticsApi.saveBranch(empty, {
      name: 'Test Hub',
      code: 'HUB',
      address: '1 Dock St',
      defaultBufferMinutes: 10,
    });
    const created = logisticsApi.createShipment(saved.state, {
      branchId: saved.branch.id,
      senderName: 'Synthetic sender',
      recipientName: 'Synthetic recipient',
      deliveryAddress: '20 Market St',
      parcelDescription: 'Local parcel',
      weightKg: 1,
      deliveryDate: '2026-11-26',
      deliveryWindow: '12:00–15:00',
      urgency: 'High',
    });
    const id = created.createdShipment.id;
    let state = logisticsApi.scanWarehouseItem(created.state, id, 'At warehouse');
    assert.equal(state.shipments.find(row => row.id === id)?.status, 'At warehouse');
    state = logisticsApi.scanWarehouseItem(state, id, 'Sorted');
    assert.equal(state.shipments.find(row => row.id === id)?.status, 'Sorted');
    assert.equal(logisticsApi.resetDemoData().shipments.length, 0);
    assert.equal(networkCalls, 0);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});

test('there are no built-in accounts or proof photos tied to a sample parcel', () => {
  assert.deepEqual(DEMO_ACCOUNTS, []);
  const photo = createSampleProofPhotoSvg('DG20990101-0001', '20 Market St', '09:00');
  assert.match(photo, /^data:image\/svg\+xml/);
  assert.match(photo, /DG20990101-0001/);
});
