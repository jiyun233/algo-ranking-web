/**
 * 接口地址：优先读取 VITE_API_BASE_URL；
 * 开发态走 vite 代理的相对路径 /api，生产构建（静态托管）直接请求线上后端。
 */
const PROD_API_BASE = 'https://algo-api.moeneko.cc/api';
const BASE_URL = (
  import.meta.env.VITE_API_BASE_URL?.trim() || (import.meta.env.DEV ? '/api' : PROD_API_BASE)
).replace(/\/+$/, '');

export const apiBaseUrl = BASE_URL;

export const clientId =
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `client-${Math.random().toString(36).slice(2)}-${Date.now()}`;

export class ApiError extends Error {
  readonly status: number;
  readonly details?: string[];

  constructor(status: number, message: string, details?: string[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

interface ErrorPayload {
  error?: { message?: string; details?: string[] };
}

type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Client-Id': clientId,
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth')) {
      unauthorizedHandler?.();
    }
    let message = `请求失败 (${response.status})`;
    let details: string[] | undefined;
    try {
      const payload = (await response.json()) as ErrorPayload;
      message = payload.error?.message ?? message;
      details = payload.error?.details;
    } catch {
      // 响应体不是 JSON 时保留默认提示
    }
    throw new ApiError(response.status, message, details);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export const http = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'PUT', body: JSON.stringify(body) }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};

export function toErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.details?.length ? `${error.message}（${error.details.join('；')}）` : error.message;
  }
  if (error instanceof Error) return error.message;
  return '未知错误';
}

export function buildQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}