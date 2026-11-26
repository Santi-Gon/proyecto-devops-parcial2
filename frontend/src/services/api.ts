import type { ApiResponse, CreateUserInput, UpdateUserInput, User, UserFilters, UserListResponse } from '../types/user';
import type { UserRole, UserStatus } from '../types/user';

const API_BASE = '/api';

async function request<T>(url: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
  const response = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  const body = await response.json().catch(() => ({
    statusCode: response.status,
    data: null,
    error: response.statusText,
  }));

  if (!response.ok) {
    const error = new Error(body.error || `HTTP ${response.status}`);
    (error as Error & { statusCode?: number }).statusCode = body.statusCode || response.status;
    throw error;
  }

  return body as ApiResponse<T>;
}

export const authApi = {
  login: (email: string, password: string) =>
    request<{ user: User }>(`${API_BASE}/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  logout: () =>
    request<{ message: string }>(`${API_BASE}/auth/logout`, {
      method: 'POST',
    }),

  me: () =>
    request<{ user: User }>(`${API_BASE}/auth/me`, {
      method: 'GET',
    }),
};

function buildQueryString(filters: UserFilters): string {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.status) params.set('status', filters.status);
  if (filters.role) params.set('role', filters.role);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.limit) params.set('limit', String(filters.limit));
  const query = params.toString();
  return query ? `?${query}` : '';
}

export const usersApi = {
  list: (filters: UserFilters = {}) =>
    request<UserListResponse>(`${API_BASE}/users${buildQueryString(filters)}`, {
      method: 'GET',
    }),

  get: (id: number) =>
    request<{ user: User }>(`${API_BASE}/users/${id}`, {
      method: 'GET',
    }),

  create: (input: CreateUserInput) =>
    request<{ user: User }>(`${API_BASE}/users`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  update: (id: number, input: UpdateUserInput) =>
    request<{ user: User }>(`${API_BASE}/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  updateStatus: (id: number, status: UserStatus) =>
    request<{ user: User }>(`${API_BASE}/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  delete: (id: number) =>
    request<{ user: User }>(`${API_BASE}/users/${id}`, {
      method: 'DELETE',
    }),
};

export { UserRole, UserStatus };
