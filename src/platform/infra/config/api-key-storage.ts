import { ApiKeyStore } from '../../domain/config/api-key-store';

const STORAGE_KEY = 'cr_api_key';

export class ChromeApiKeyStorage implements ApiKeyStore {
  async getKey(): Promise<string | null> {
    const result = await chrome.storage.local.get(STORAGE_KEY);
    return (result[STORAGE_KEY] as string) ?? null;
  }

  async saveKey(key: string): Promise<void> {
    await chrome.storage.local.set({ [STORAGE_KEY]: key });
  }

  async removeKey(): Promise<void> {
    await chrome.storage.local.remove(STORAGE_KEY);
  }
}
