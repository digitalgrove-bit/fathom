export interface ApiKeyStore {
  getKey(): Promise<string | null>;
  saveKey(key: string): Promise<void>;
  removeKey(): Promise<void>;
}
