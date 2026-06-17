export interface LiveKitConfig {
  configured: boolean;
  url?: string;
  apiKey?: string;
  apiSecret?: string;
}

export function getLiveKitConfig(): LiveKitConfig {
  const url = process.env.LIVEKIT_URL;
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;

  return {
    configured: Boolean(url && apiKey && apiSecret),
    url,
    apiKey,
    apiSecret
  };
}
