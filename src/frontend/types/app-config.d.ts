interface AppConfig {
  /** https URL of the WebSocket server, set at container startup from SERVER_URL. */
  serverUrl?: string;
}

interface Window {
  __APP_CONFIG__?: AppConfig;
}
