/**
 * Central app definition. This is the ONLY file you normally need to edit to
 * rebrand a new tool (name, subtitle, ids, defaults). Everything else
 * (sidebar, login, document title, storage keys) reads from here.
 *
 * Runtime overrides come from .env (see .env.example):
 *   VITE_API_URL         -> main backend URL
 *   VITE_API_BACKUP_URL  -> backup backend URL(s), comma-separated, tried when the main fails twice and is down; the order comes from /api/v1/health/espelhos (src/lib/espelhos.ts)
 *   VITE_APP_ID    -> app id registered on the portal / API
 *   VITE_BASEPATH  -> sub-path where the app is served (e.g. /meu-app). Empty = root.
 */
export const APP_CONFIG = {
  /** Shown in sidebar header, login and <title>. */
  name: "J-One Forge",
  /** Small line under the name in the sidebar. */
  subtitle: "Template de ferramentas",
  /** Login screen big title / tagline. */
  loginTitle: "Ruah Indústria",
  loginTagline: "Nova Ferramenta",
  loginDescription: "Plataforma moderna, integrada e confiável para o dia a dia da Ruah.",
  /** localStorage key for the session. Make it unique per tool. */
  storageKey: "ruah_j_one_forge_token",
  /** App id used by the portal J-One / API token exchange (fallback when VITE_APP_ID is unset). */
  defaultAppId: 1,
  /** API addresses (main first, then backups) used ONLY when neither
   * VITE_API_URL nor VITE_API_BACKUP_URL is set. The first one is the main API; the mirrors list (/api/v1/health/espelhos) decides which are ready. */
  apiUrls: [
    "https://apiruah.roxel.dev",
    "https://apiprojetos.roxel.dev",
    "https://api2.jacmov.com.br",
  ],
  /** Where "Voltar ao Portal" goes when NOT inside the portal iframe. */
  portalUrl: "https://j-one.ia.br",
} as const;
