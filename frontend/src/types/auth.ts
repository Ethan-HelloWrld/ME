/**
 * Types mirroring user-service DTOs
 * (DEE-Go/user-service/src/main/java/com/deego/user/dto).
 */

/** Roles accepted by AuthService (CUSTOMER | COURIER | MANAGER). */
export type BackendRole = 'CUSTOMER' | 'COURIER' | 'MANAGER';

/** Plans stored on organization (only SMALL is created by register today). */
export type BackendPlan = 'SMALL' | 'GROWING' | 'LARGER';

/** LoginRequest.java — email (@Email, @NotBlank), password (@NotBlank). */
export interface LoginRequest {
  email: string;
  password: string;
}

/** RegisterRequest.java */
export interface RegisterRequest {
  email: string;
  /** 6–72 characters (@Size(min = 6, max = 72)). */
  password: string;
  fullName: string;
  role: BackendRole;
  /** Optional: creates an organization with plan SMALL, user becomes OWNER. */
  organizationName?: string;
  turnstileToken?: string;
}

/** Wire response and per-tab session. Nullable scope is never replaced with sample IDs. */
export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  userId: number;
  email: string;
  role: BackendRole | 'STAFF' | string;
  organizationId: number | null;
  branchId: number | null;
  teamId: number | null;
  plan: BackendPlan | string | null;
  emailVerified: boolean | null;
}
export type AuthSession = AuthResponse;

export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_LENGTH = 72;
