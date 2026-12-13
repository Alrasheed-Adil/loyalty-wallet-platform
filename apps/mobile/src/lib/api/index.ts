import { randomUUID } from 'expo-crypto';
import { API_URL } from '../config';
import { session } from '../session';
import { createApiClient } from './client';

export { ApiError } from './client';
export type { ApiClient } from './client';
export type * from './types';

/** The app's single API client: the token comes from the secure session, and every checkout tap gets a new UUID. */
export const api = createApiClient({
  baseUrl: API_URL,
  getToken: () => session.token,
  onUnauthorized: () => session.expire(),
  newIdempotencyKey: randomUUID,
});

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
