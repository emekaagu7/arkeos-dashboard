/**
 * Shared brand constants — single source of truth.
 * Import in any component that needs logo or brand identity.
 */

/** Canonical navbar / header logo (served from `public/`). */
export const PRIMARY_LOGO_URL = "/arkeos-logo.png";

/** Public URL fallback chain for the Arkeos logo image. */
export const LOGO_PUBLIC_URLS = [
  PRIMARY_LOGO_URL,
  "/arkeos_logo.jpg",
  "/arkeos-logo.jpg",
  "/Arkeos_LOGO.jpg",
] as const;

export type LogoUrl = (typeof LOGO_PUBLIC_URLS)[number];

export const BRAND_NAME = "Arkeos" as const;
export const BRAND_TAGLINE = "Institutional terminal" as const;
