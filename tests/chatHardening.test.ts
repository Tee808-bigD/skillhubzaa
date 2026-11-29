import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { isTokenExpired, refreshAccessToken, setTokens, clearTokens } from '../src/api/client';
import { mergeAndSortMessages } from '../src/hooks/useWebSocket';
import type { ChatMessage } from '../src/api/types';

// Minimal localStorage/sessionStorage polyfill for Node environment
const createMemoryStorage = () => {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  };
};

if (typeof (globalThis as any).window === 'undefined') {
  (globalThis as any).window = {
    location: { hostname: 'localhost', protocol: 'http:', host: 'localhost:3000' },
    dispatchEvent: () => true,
  };
  (globalThis as any).localStorage = createMemoryStorage();
  (globalThis as any).sessionStorage = createMemoryStorage();
}

const makeJwtWithExp = (expSeconds: number): string => {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ user_id: 1, exp: expSeconds })).toString('base64url');
  return `${header}.${payload}.signature`;
};

test('isTokenExpired detects expired and valid JWTs accurately', () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const expiredToken = makeJwtWithExp(nowSec - 60);
  const nearExpiryToken = makeJwtWithExp(nowSec + 10); // within 30s buffer
  const validToken = makeJwtWithExp(nowSec + 300);

  assert.equal(isTokenExpired(expiredToken, 30), true);
  assert.equal(isTokenExpired(nearExpiryToken, 30), true);
  assert.equal(isTokenExpired(validToken, 30), false);
  assert.equal(isTokenExpired(null, 30), true);
});

test('refreshAccessToken enforces single-flight lock under concurrent calls', async () => {
  clearTokens();
  setTokens('old_access', 'old_refresh', true);

  let postCalls = 0;
  const originalPost = axios.post;

  (axios as any).post = async () => {
    postCalls += 1;
    await new Promise((resolve) => setTimeout(resolve, 25));
    return {
      data: {
        access: 'fresh_access_token_123',
        refresh: 'fresh_refresh_token_456',
      },
    };
  };

  try {
    // Simulate two concurrent 4001 WebSocket closes / HTTP 401s triggering refresh simultaneously
    const [res1, res2] = await Promise.all([refreshAccessToken(), refreshAccessToken()]);

    assert.equal(postCalls, 1, 'Expected exactly one refresh HTTP request for concurrent calls');
    assert.equal(res1, 'fresh_access_token_123');
    assert.equal(res2, 'fresh_access_token_123');
  } finally {
    (axios as any).post = originalPost;
    clearTokens();
  }
});

test('mergeAndSortMessages deduplicates by ID and orders chronologically', () => {
  const makeMsg = (id: string, timestamp: string, status: 'sent' | 'delivered' | 'read'): ChatMessage => ({
    id,
    room_id: 'chat_1',
    content: `msg ${id}`,
    delivery_status: status,
    sender: { id: 'u1', username: 'alice' },
    timestamp,
  });

  const existing = [
    makeMsg('2', '2026-11-24T10:05:00.000Z', 'delivered'),
    makeMsg('1', '2026-11-24T10:00:00.000Z', 'sent'),
  ];
  const incoming = [
    makeMsg('3', '2026-11-24T10:10:00.000Z', 'delivered'),
    makeMsg('1', '2026-11-24T10:00:00.000Z', 'read'), // duplicate ID with updated status
  ];

  const merged = mergeAndSortMessages(existing, incoming);

  assert.equal(merged.length, 3);
  assert.deepEqual(
    merged.map((m) => m.id),
    ['1', '2', '3']
  );
  assert.equal(merged[0].delivery_status, 'read');
});
