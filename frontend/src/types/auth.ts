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
}

/** AuthResponse.java — Long fields serialize as numbers or null. */
export interface AuthResponse {
  accessToken: string;
  tokenType: string; // "Bearer"
  userId: number;
  email: string;
  role: BackendRole | string;
  organizationId: number | null;
  plan: BackendPlan | string | null;
}

/** In-memory session kept by the app after a real backend login/register. */
export interface AuthSession {
  accessToken: string;
  tokenType: string;
  userId: number;
  email: string;
  role: string;
  organizationId: number | null;
  plan: string | null;
}

export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_LENGTH = 72;
