// Leave the origin empty for the local Vite proxy and same-origin deployments.
export function apiFetch(path: `/api/${string}`, options: RequestInit) {
  const origin =
    import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/$/, '') ?? ''
  return fetch(origin + path, { ...options, credentials: 'include' })
}
