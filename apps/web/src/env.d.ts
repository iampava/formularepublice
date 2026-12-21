/// <reference types="astro/client" />

interface ImportMetaEnv {
  /** Where form suggestions are POSTed as JSON, e.g. a Formspree address. */
  readonly PUBLIC_SUGGEST_ENDPOINT?: string;
}
