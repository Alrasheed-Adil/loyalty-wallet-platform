/**
 * Expo inlines EXPO_PUBLIC_* variables at build time (see apps/mobile/.env.example).
 * On a physical phone "localhost" is the phone itself, so point this at your computer's LAN address.
 */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';
