import test from 'node:test';
import assert from 'node:assert/strict';
import { logisticsApi } from '../src/services/logisticsApi';
import { createSampleProofPhotoSvg, DEMO_ACCOUNTS } from '../src/data/seedData';

test('professor walkthrough uses local storage only, from intake through recovery approval', () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const previousFetch = globalThis.fetch;
  const values = new Map<string, string>();
  let networkCalls = 0;
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  } } });
  globalThis.fetch = async () => { networkCalls++; throw Error('Demo must not need a network'); };
  try {
    const seed = logisticsApi.resetDemoData();
    const created = logisticsApi.createShipment(seed, {
      branchId: seed.branches[0].id, senderName: 'Synthetic sender', recipientName: 'Synthetic recipient',
      deliveryAddress: 'Local demonstration destination', parcelDescription: 'Demo parcel', weightKg: 1,
      deliveryDate: '2026-11-26', deliveryWindow: '12:00–15:00', urgency: 'High',
    });
    const id = created.createdShipment.id;
    let state = logisticsApi.scanWarehouseItem(created.state, id, 'At warehouse');
    assert.equal(state.shipments.find(row => row.id === id)?.status, 'At warehouse');
    state = logisticsApi.scanWarehouseItem(state, id, 'Sorted');
    assert.equal(state.shipments.find(row => row.id === id)?.status, 'Sorted');
    state = logisticsApi.assignWarehouseItemToRoute(state, id, 'c-2');
    assert.equal(state.shipments.find(row => row.id === id)?.assignedCourierId, 'c-2');

    const route = state.routes.find(row => row.courierId === 'c-1')!;
    const deliveryId = route.stops.find(stop => stop.status === 'In progress' || stop.status === 'Pending')!.shipmentIds[0];
    state = logisticsApi.courierAcceptCustodyScan(state, 'c-1', deliveryId).state;
    const parcel = state.shipments.find(row => row.id === deliveryId)!;
    state = logisticsApi.courierMarkDeliveryResult(state, 'c-1', deliveryId, 'Delivered', 'Synthetic proof',
      createSampleProofPhotoSvg(parcel.trackingNumber, parcel.deliveryAddress, state.simulatedClock));
    assert.equal(state.shipments.find(row => row.id === deliveryId)?.status, 'Delivered');
    assert.ok(state.shipments.find(row => row.id === deliveryId)?.proofPhotoUrl?.startsWith('data:image/svg+xml'));

    state = logisticsApi.triggerProblemScenario(state, 'breakdown', 'c-2', 'Local regression test');
    const problem = state.problems.find(row => row.status === 'Open' && row.scenarioType === 'breakdown')!;
    assert.ok(problem.rankedParcels.length > 0);
    const beforeApproval = state.notificationsLog.length;
    state = logisticsApi.resolveProblem(state, problem.id, 'Approved');
    assert.equal(state.problems.find(row => row.id === problem.id)?.status, 'Approved');
    assert.ok(state.notificationsLog.length > beforeApproval);
    assert.ok(state.notificationsLog.every(row => row.simulated));
    assert.deepEqual(logisticsApi.loadState(), JSON.parse(JSON.stringify(state)));
    assert.equal(logisticsApi.resetDemoData().shipments.length, seed.shipments.length);
    assert.equal(networkCalls, 0);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});

test('all built-in demo accounts reference existing synthetic roles and assignments', () => {
  const state = logisticsApi.loadState();
  assert.deepEqual([...new Set(DEMO_ACCOUNTS.map(account => account.role))].sort(), ['courier', 'manager']);
  for (const account of DEMO_ACCOUNTS) {
    assert.match(account.email, /@saharadeliveries\.demo$/);
    if (account.role === 'courier') assert.ok(state.couriers.some(courier => courier.id === account.courierId));
    if (account.role === 'manager') assert.ok(state.branches.some(branch => branch.id === account.branchId));
  }
});
