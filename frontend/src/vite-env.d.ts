/// <reference types="vite/client" />

/** Build-time instance settings (root `.env`, see `.env.example`). */
interface ImportMetaEnv {
  readonly VITE_THEME?: string
  readonly VITE_RECOMMENDED_FORM?: string
}
