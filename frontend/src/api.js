const BASE = import.meta.env.VITE_API_URL || '/api'

async function req(path, opts = {}) {
  const res = await fetch(BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const detail = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail || data)
    throw new Error(detail || res.statusText)
  }
  return data
}

export const api = {
  health: () => req('/health'),
  incidents: () => req('/incidents'),
  incident: (id) => req(`/incidents/${id}`),
  triage: (id, mode) => req(`/incidents/${id}/triage`, { method: 'POST', body: { mode } }),
  compare: (id) => req(`/incidents/${id}/compare`, { method: 'POST' }),
  resolve: (id, body) => req(`/incidents/${id}/resolve`, { method: 'POST', body }),
  timeline: () => req('/memory/timeline'),
  rules: () => req('/rules'),
  metrics: () => req('/metrics'),
  reset: () => req('/admin/reset', { method: 'POST' }),
}
