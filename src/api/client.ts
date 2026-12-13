export const API_BASE = 'http://localhost:4000/api/v1';

export class ApiError extends Error {
  code: string;
  status: number;
  details?: any;

  constructor(message: string, code: string, status: number, details?: any) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

async function request(endpoint: string, options: RequestInit = {}, token?: string) {
  const headers = new Headers(options.headers);
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (isFormData) {
    headers.delete('Content-Type');
  } else if (options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
    credentials: 'include'
  });

  const json = await res.json().catch(() => null);

  if (!res.ok) {
    const errorMsg = json?.error?.message || json?.message || 'Network request failed';
    const errorCode = json?.error?.code || json?.code || 'API_ERROR';
    throw new ApiError(errorMsg, errorCode, res.status, json?.error?.details);
  }

  return json;
}

export const apiClient = {
  get: (endpoint: string, token?: string) => request(endpoint, { method: 'GET' }, token),
  post: (endpoint: string, body: any, token?: string) =>
    request(endpoint, { method: 'POST', body: typeof FormData !== 'undefined' && body instanceof FormData ? body : JSON.stringify(body) }, token),
  put: (endpoint: string, body: any, token?: string) =>
    request(endpoint, { method: 'PUT', body: JSON.stringify(body) }, token),
  patch: (endpoint: string, body: any, token?: string) =>
    request(endpoint, { method: 'PATCH', body: JSON.stringify(body) }, token),
  delete: (endpoint: string, token?: string, body?: any) =>
    request(endpoint, { method: 'DELETE', ...(body ? { body: JSON.stringify(body) } : {}) }, token)
};
