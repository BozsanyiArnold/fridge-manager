import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  const apiRequests = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/api/')) apiRequests.push(path)
  })

  await page.goto('http://127.0.0.1:5500/')
  await page.waitForURL('**/landing', { timeout: 10000 })
  await page.getByRole('heading', { name: /fridge/i }).waitFor({ timeout: 10000 })
  assert.deepEqual(apiRequests, [], 'Static startup must not call the API')
} finally {
  await browser.close()
}
