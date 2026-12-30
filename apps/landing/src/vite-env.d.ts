/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_LIVE?: string;
  readonly VITE_APP_STORE_URL?: string;
  readonly VITE_PLAY_STORE_URL?: string;
  readonly VITE_FORM_ENDPOINT?: string;
  readonly VITE_WHATSAPP_NUMBER?: string;
  readonly VITE_CONTACT_EMAIL?: string;
  readonly VITE_SITE_URL?: string;
  readonly VITE_APPLE_TEAM_ID?: string;
  readonly VITE_ANDROID_FINGERPRINTS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
