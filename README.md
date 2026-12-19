# Backstage Games

A browser arcade for comedy fans. Play [Backstage Games](https://backstage.games/) or run your own copy. The games include Afterparty Royale, two fighting modes, co-op against hecklers, kart racing, wrestling, board games and short party games.

[Suggest a character](https://github.com/dSaulJameson/backstage-games/issues/new?template=character.yml) · [Change a special](https://github.com/dSaulJameson/backstage-games/issues/new?template=move.yml) · [Pitch a game](https://github.com/dSaulJameson/backstage-games/issues/new?template=game.yml) · [Improve a game](https://github.com/dSaulJameson/backstage-games/issues/new?template=improvement.yml) · [Report a bug](https://github.com/dSaulJameson/backstage-games/issues/new?template=bug.yml)

## Run locally

Use Node.js 24 and npm.

```sh
git clone https://github.com/dSaulJameson/backstage-games.git
cd backstage-games
npm ci --ignore-scripts
npm start
```

Open [the arcade](http://127.0.0.1:3100/) or [Comedy Combat](http://127.0.0.1:3100/combat). Duels require WebGL 2. Ranked & Teams supports up to four players and has a Canvas fallback. Pick two comics and press the play button next to a special to watch it. For a multiplayer test, open the invite in a second tab. Guest play works without a database, API keys or a cloud account.

[Afterparty Royale](http://127.0.0.1:3100/?game=royale) is a first-person street shooter for one to four connected players. Choose Midnight Metro (24 comics across 63 blocks), Neon City (12 comics) or Club Row (8 comics) and free-for-all or duos. CPUs fill out the match. Duos pair the first two seats and the next two. Move with arrows or WASD, turn with Q/E and hold Space for assisted fire. Click to capture the mouse and shoot, press Esc to release, or use twin sticks on touch. The left stick moves. The right stick aims and fires at its outer edge. Drag on the street for precision shots. On a controller, aim with the right stick and fire with the right trigger. Devices without WebGL 2 get the overhead view with directional fire. V dashes and B triggers a charged shockwave. Pick up guns, armor and health by running over them. The yellow radar dot marks the storm's destination. After a KO, watch your partner or the remaining opponents. Run `node scripts/check-royale.mjs` to exercise two clients and quick play.

This repository contains the game clients, multiplayer server, shared simulations, account and ranking code, migrations and tests. It uses an original robot practice kit. The same fighter IDs, moves and controls work with stand-in portraits, stages, a short musical loop and chimes in place of spoken names. The hosted site's recordings, portraits, artwork, private data and operational configuration are separate. [How to work on the games](CONTRIBUTING.md).

## Test a change

```sh
npm test
```

The database integration test runs when `TEST_DATABASE_URL` points at a disposable local PostgreSQL database. The pull request workflow supplies one. For optional browser tests, install Playwright's Chromium and run the relevant check.

```sh
npx playwright-core install chromium
npm run test:duel
npm run test:game
npm run test:arcade
```

For local account development, use a fresh database, run `npm run migrate` with `MIGRATION_DATABASE_URL` set, and supply `DATABASE_URL`, a random `BETTER_AUTH_SECRET` of at least 32 characters and `BETTER_AUTH_URL=http://127.0.0.1:3100`. The account tests inject a local mail sink. Never use production credentials or player data for tests.

## License and privacy

Copyright 2026 Backstage Games contributors. Original code and sample assets are licensed under the [GNU Affero General Public License version 3 only](LICENSE) (AGPL-3.0-only). If you run a modified version for other users over a network, prominently offer them the corresponding source of that version at no charge, including your changes. Point the source links in your deployment at your own source.

[Three.js](public/combat2/vendor/LICENSE), [Anton](public/fonts/anton-OFL.txt) and [Barlow Condensed](public/fonts/barlowcondensed-OFL.txt) retain their own licenses. Dependencies retain their upstream licenses. The project does not grant rights to third-party identities, marks or media. The presence of a reference link does not grant permission to redistribute its contents.

For sensitive reports, see [SECURITY.md](SECURITY.md). For private character or rights requests email [Saul](mailto:Saul@execution.associates).
