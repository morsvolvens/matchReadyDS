/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_DEMO_MODE?: string;
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  readonly VITE_PROMOTIONS_ENABLED?: string;
  readonly VITE_FINANCE_ENABLED?: string;
  readonly VITE_JUDICIAL_ENABLED?: string;
  readonly VITE_PROMOTIONS_FEED_APP_ID?: string;
  readonly VITE_PROMOTIONS_FIREBASE_API_KEY?: string;
  readonly VITE_PROMOTIONS_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_PROMOTIONS_FIREBASE_PROJECT_ID?: string;
  readonly VITE_PROMOTIONS_FIREBASE_STORAGE_BUCKET?: string;
  readonly VITE_PROMOTIONS_FIREBASE_MESSAGING_SENDER_ID?: string;
  readonly VITE_PROMOTIONS_FIREBASE_APP_ID?: string;
  readonly VITE_DEFAULT_ORG_ID?: string;
  readonly VITE_RECAPTCHA_ENTERPRISE_SITE_KEY?: string;
  readonly VITE_APP_CHECK_DEBUG?: string;
  readonly VITE_APP_BUILD?: string;
  readonly VITE_APP_NAME?: string;
  readonly VITE_PUBLIC_CONTACT_EMAIL?: string;
  readonly VITE_BRAND_ICON_DIR?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
