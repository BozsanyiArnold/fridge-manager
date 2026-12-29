import { readFileSync } from 'node:fs'

export function apiOrigin(value) {
  const url = new URL(value)
  if (
    !/^https:\/\/[a-zA-Z0-9.-]+(:[0-9]+)?\/?$/.test(value) ||
    url.port === '0'
  ) {
    throw new Error(
      'Expected an HTTPS API origin without credentials, path, query or fragment',
    )
  }
  return url.origin
}

export async function checkRegistration(api, origin) {
  const response = await fetch(apiOrigin(api) + '/api/auth/registration', {
    method: 'OPTIONS',
    redirect: 'manual',
    signal: AbortSignal.timeout(10000),
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type',
    },
  })
  const allows = (header, value) =>
    response.headers
      .get(header)
      ?.split(',')
      .some((item) => item.trim().toLowerCase() === value) ?? false
  return (
    response.ok &&
    response.headers.get('access-control-allow-origin') === origin &&
    response.headers.get('access-control-allow-credentials') === 'true' &&
    allows('access-control-allow-methods', 'post') &&
    allows('access-control-allow-headers', 'content-type')
  )
}

if (import.meta.main) {
  const [command, api, file] = process.argv.slice(2)
  if (command === 'origin') {
    console.log(apiOrigin(api))
  } else if (command === 'preview') {
    const { result } = JSON.parse(readFileSync(file, 'utf8'))
    const origin = new URL(result['fridge-manager-frontend'].url).origin
    console.log('Preview:', origin)
    if (await checkRegistration(api, origin)) {
      console.log(
        'Registration preflight passed. Confirm this is a staging API before testing writes.',
      )
    } else {
      console.log(
        '::warning::Static preview only. Set APP_ORIGIN on the staging API to ' +
          origin +
          ' and repeat the preflight before testing registration.',
      )
    }
  }
}
