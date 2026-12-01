import 'server-only';

export function withoutLineToken<T extends object>(settings: T & { channelAccessToken?: unknown }) {
  const { channelAccessToken, ...safeSettings } = settings;
  return safeSettings;
}
