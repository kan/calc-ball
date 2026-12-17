import { GAMES } from "kan-game/games";
import { describe, expect, it } from "vitest";
import { otherGameLinks } from "../src/ui/other-games";
import { portalUrl } from "../src/ui/portal";

// Derived from the package, so that upgrading `kan-game` with a new game (or
// with calc ball itself) does not need this test changed.
const others = GAMES.filter((game) => (game.id as string) !== "calc-ball");

describe("otherGameLinks", () => {
  it("lists the other games in the portal's order", () => {
    const ids = otherGameLinks("calc.kan-game.app").map((game) => game.id);
    expect(ids).toEqual(others.map((game) => game.id));
    expect(ids).toContain("nyoro-rin");
  });

  it("links to production from the production host", () => {
    expect(otherGameLinks("calc.kan-game.app").map((g) => g.href)).toEqual(
      others.map((game) => `https://${game.hosts.production}/`),
    );
    expect(portalUrl("/terms", "calc.kan-game.app")).toBe(
      "https://kan-game.app/terms",
    );
  });

  it.each(["calc-dev.kan-game.app", "localhost", "calc-ball.roji.localhost"])(
    "links to dev from %s",
    (host) => {
      expect(otherGameLinks(host).map((g) => g.href)).toEqual(
        others.map((game) => `https://${game.hosts.development}/`),
      );
      expect(portalUrl("/", host)).toBe("https://dev.kan-game.app/");
    },
  );

  it("gives each icon as a data URL, so no other origin is read", () => {
    for (const game of otherGameLinks("calc.kan-game.app")) {
      expect(game.icon).toMatch(/^data:image\/svg\+xml,/);
    }
  });
});
