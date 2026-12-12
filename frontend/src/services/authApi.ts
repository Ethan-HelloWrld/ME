import type { AuthResponse, LoginRequest, RegisterRequest } from '../types/auth';
import { ApiError, httpClient } from './httpClient';
import { isSession } from './session';
export { ApiError as AuthApiError } from './httpClient';

async function authenticate(path: string, body: LoginRequest | RegisterRequest): Promise<AuthResponse> {
  const result = await httpClient.request<unknown>(path, { method: 'POST', body, authenticated: false });
  if (!isSession(result)) throw new ApiError('The server returned an incomplete session.', 200, 'invalid-response');
  return result;
}
export const authApi = {
  login: (body: LoginRequest) => authenticate('/api/auth/login', body),
  register: (body: RegisterRequest) => authenticate('/api/auth/register', body),
  refresh: () => httpClient.refresh(),
  logout: () => httpClient.logout(),
};
