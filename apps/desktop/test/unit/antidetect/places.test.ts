import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Place } from '@chord/core';
import { PLACE_AGE_MS, PLACE_WAIT_MS, Places } from '../../../src/main/antidetect/places';

const bogota: Place = { ip: '1.1.1.1', country: 'CO', city: 'Bogotá', timezone: 'America/Bogota', latitude: 4, longitude: -74 };
const tokyo: Place = { ...bogota, ip: '2.2.2.2', country: 'JP', city: 'Tokio', timezone: 'Asia/Tokyo' };

function setup() {
  const session = {};
  const box = { proxy: 'a', now: 1_000_000 };
  const asks: { resolve(place: Place | null): void; reject(error: Error): void }[] = [];
  const places = new Places<object>({ proxyOf: () => box.proxy, now: () => box.now, ask: () => new Promise((resolve, reject) => asks.push({ resolve, reject })) });
  return { session, box, asks, places };
}

describe('where an antidetect session goes out by', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('its first page waits for the answer, asked once however many pages wait', async () => {
    const { session, asks, places } = setup();
    const waiting = places.ready(session)!;
    expect(places.ready(session)).toBe(waiting);
    expect(asks).toHaveLength(1);
    asks[0]!.resolve(bogota);
    await waiting;
    expect(places.ready(session)).toBeNull();
    expect(places.last(session)).toEqual(bogota);
  });

  it('what waited first has it before the page goes on', async () => {
    const { session, asks, places } = setup();
    const order: string[] = [];
    const wait = places.ready(session)!;
    // As page-gate.ts wraps it, before or after the device waits.
    const gate = wait.then(() => undefined);
    void gate.then(() => order.push('load'));
    void wait.then(() => order.push('device'));
    asks[0]!.resolve(bogota);
    await gate;
    await Promise.resolve();
    expect(order).toEqual(['device', 'load']);
  });

  it('a page never waits forever, nor for an answer that fails', async () => {
    const { session, asks, places } = setup();
    const slow = places.ready(session)!;
    await vi.advanceTimersByTimeAsync(PLACE_WAIT_MS);
    await slow;
    expect(places.ready(session)).toBeNull();
    asks[0]!.reject(new Error('El proxy no respondió a tiempo.'));
    await vi.advanceTimersByTimeAsync(0);
    expect(places.last(session)).toBeNull();
    expect(places.problem(session)).toBe('El proxy no respondió a tiempo.');
  });

  it('an old answer is asked again behind the page’s back, and stays if that fails', async () => {
    const { session, box, asks, places } = setup();
    const first = places.ready(session)!;
    asks[0]!.resolve(bogota);
    await first;
    box.now += PLACE_AGE_MS + 1;
    expect(places.ready(session)).toBeNull();
    expect(asks).toHaveLength(2);
    asks[1]!.reject(new Error('x'));
    await vi.advanceTimersByTimeAsync(0);
    expect(places.last(session)).toEqual(bogota);
  });

  it('another proxy is another place: waited for again, and the last one’s is never shown', async () => {
    const { session, box, asks, places } = setup();
    const first = places.ready(session)!;
    asks[0]!.resolve(bogota);
    await first;
    box.proxy = 'b';
    expect(places.last(session)).toBeNull();
    const second = places.ready(session)!;
    asks[1]!.resolve(tokyo);
    await second;
    expect(places.last(session)).toEqual(tokyo);
  });
});
