import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'lwp.accessToken';

type Listener = () => void;

/**
 * Holds the JWT. It is persisted in the iOS Keychain / Android Keystore through expo-secure-store (never AsyncStorage)
 * and mirrored in memory, so the API client can read it synchronously on every request.
 */
class SessionStore {
  private current: string | null = null;
  private readonly expiryListeners = new Set<Listener>();

  get token(): string | null {
    return this.current;
  }

  async restore(): Promise<string | null> {
    this.current = await SecureStore.getItemAsync(TOKEN_KEY);
    return this.current;
  }

  async save(token: string): Promise<void> {
    this.current = token;
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  }

  async clear(): Promise<void> {
    this.current = null;
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }

  /** The API rejected the token (expired or revoked): forget it and let the auth provider send the user to sign-in. */
  expire(): void {
    if (!this.current) return;
    void this.clear();
    this.expiryListeners.forEach((listener) => listener());
  }

  onExpire(listener: Listener): () => void {
    this.expiryListeners.add(listener);
    return () => {
      this.expiryListeners.delete(listener);
    };
  }
}

export const session = new SessionStore();
