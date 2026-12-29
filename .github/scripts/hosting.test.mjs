import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apiOrigin, checkRegistration } from './hosting.mjs'

test('accepts HTTPS origins with valid ports and rejects invalid ports and non-origin URLs', () => {
  assert.equal(
    apiOrigin('https://api.example.com:65535/'),
    'https://api.example.com:65535',
  )
  assert.equal(apiOrigin('https://api.example.com'), 'https://api.example.com')
  for (const value of [
    'https://api.example.com:65536',
    'https://api.example.com:0',
    'http://api.example.com',
    'https://user@example.com',
    'https://example.com/api',
    'https://example.com?q=1',
    'https://example.com#fragment',
    '',
  ]) {
    assert.throws(() => apiOrigin(value))
  }
})

test('checks credentialed JSON POST preflight for the specific preview without writing', async (t) => {
  const api = 'https://api.example.com'
  const origin = 'https://example--preview-123.web.app'
  const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST',
    'Access-Control-Allow-Headers': 'Content-Type, X-User-Activity',
  }
  const send = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(null, { status: 204, headers }),
  )
  assert.equal(await checkRegistration(api, origin), true)
  const [url, options] = send.mock.calls[0].arguments
  assert.equal(url, api + '/api/auth/registration')
  assert.equal(options.method, 'OPTIONS')
  assert.equal(options.headers.Origin, origin)
  assert.equal(options.redirect, 'manual')
  assert.equal(await checkRegistration(api, 'https://different.web.app'), false)
  for (const key of Object.keys(headers)) {
    const missing = new Headers(headers)
    missing.delete(key)
    send.mock.mockImplementation(
      async () => new Response(null, { status: 204, headers: missing }),
    )
    assert.equal(await checkRegistration(api, origin), false)
  }
  send.mock.mockImplementation(
    async () => new Response(null, { status: 403, headers }),
  )
  assert.equal(await checkRegistration(api, origin), false)
})
