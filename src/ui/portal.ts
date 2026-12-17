/** kan-game.app or a game on it, and not one of the development hosts. */
export function isProductionHost(host: string): boolean {
  if (host === "kan-game.app") return true;
  const [name, ...domain] = host.split(".");
  return (
    domain.join(".") === "kan-game.app" &&
    name !== "dev" &&
    !name.endsWith("-dev")
  );
}

/**
 * A page of the kan-game.app portal: the terms and the privacy policy live
 * there, not in each game. The portal follows this page's host
 * (calc-dev.kan-game.app → dev.kan-game.app), as in NYORO-RIN's src/ui/auth.ts.
 * Local pages link to the development portal.
 */
export function portalUrl(
  path: "/" | "/privacy" | "/terms" | "/favicon.svg",
  host = new URL(window.location.href).hostname,
): string {
  const portal = isProductionHost(host) ? "kan-game.app" : "dev.kan-game.app";
  return `https://${portal}${path}`;
}
