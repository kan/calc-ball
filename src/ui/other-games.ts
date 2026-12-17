import { GAMES, iconUrl } from "kan-game/games";
import { isProductionHost } from "./portal";

/**
 * The other games on kan-game.app, for 「ほかのゲーム」 (DESIGN.md chapter 9).
 * The list comes from the `kan-game` package and is not copied here: a game
 * added to kan-game.app shows up once the package is upgraded.
 */
export interface OtherGameLink {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  /** The game's top page, in the environment of this page. */
  readonly href: string;
  /** A data: URL: no other origin is read, so it shows offline too. */
  readonly icon: string;
}

/**
 * calc ball itself is not in the package's list until it is released there,
 * so it is left out by name rather than with the package's `otherGames`,
 * which takes listed games only.
 */
const OWN_ID: string = "calc-ball";

/**
 * The games other than calc ball, in the portal's order. A page on a
 * production host links to production; dev and local pages link to dev. The
 * package tells them apart by its list, which does not have calc ball's host
 * yet, so the host is judged here.
 */
export function otherGameLinks(
  host = new URL(window.location.href).hostname,
): readonly OtherGameLink[] {
  return GAMES.filter((game) => game.id !== OWN_ID).map((game) => ({
    id: game.id,
    title: game.title,
    description: game.description,
    href: `https://${isProductionHost(host) ? game.hosts.production : game.hosts.development}/`,
    icon: iconUrl(game),
  }));
}
