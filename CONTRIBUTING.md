# Contributing to Pillage First, Ask Questions Later

Thanks for considering contributing to **Pillage First, Ask Questions Later**!

## Feature proposals and fixes

Before starting work on a feature, agree on the proposed change with a maintainer in a
[GitHub issue](https://github.com/jurerotar/Pillage-First-Ask-Questions-Later/issues/new/choose) or on
[Discord](https://discord.gg/Ep7NKVXUZA). Link to that discussion in your pull request. Agreeing on features up front
reduces the review workload for maintainers.

You can open a pull request directly for fixes, including bug fixes and typos.

### License Agreement

This project is licensed under the GNU Affero General Public License v3.0. By contributing to this repository, you agree
that your contributions will be licensed under the terms of the project license.

See the [LICENSE.md](/LICENSE.md) or https://gnu.org/licenses/agpl-3.0 for details.

## 1. Quickstart

Use [Node.js](https://nodejs.org/en/download) `24.22.1` or newer and npm `12.0.1`.

Fork and clone the repository, then run these commands from the root of your clone.

```sh
npm ci
npm run inject-graphics
npx lefthook install
npm run dev --workspace=@pillage-first/web
```

Open [http://localhost:5173](http://localhost:5173). The graphics setup command copies assets from
`@pillage-first/graphics` into `apps/web/public`.

## 2. Repository

This repository is set up as a monorepo with [Turborepo](https://turborepo.com). It currently consists of the following
apps & packages:

- **apps**
-
- [web](/apps/web/README.md) (frontend client)
- [remote-api](/apps/remote-api/README.md) (API for bug reports and game world sharing)

* **packages**
*
* [api](/packages/api/README.md) (worker-based backend, database schemas, migrations & seeders)
*
* [game-assets](/packages/game-assets/README.md) (game object definitions (buildings, units, ...))
*
* [mocks](/packages/mocks/README.md) (mocks used in tests)
*
* [types](/packages/types/README.md) (shared types)
*
* [utils](/packages/utils/README.md) (shared helper functions)

The project follows a **colocation** principle, meaning files related to a feature (components, tests, hooks,... and
utilities) are kept close to each other within the same directory. This approach improves maintainability and makes it
easier to find and modify related code.

For database inspection, see the [SQL extraction scripts](./packages/api/README.md#sql-extraction).

## 3. Contributing

Before starting, please read through the [architecture documentation](./docs/ARCHITECTURE.md) to gain an understanding
on how the app works.

Begin your work from the `master` branch. Implement your changes, then create a pull request against the upstream
repository's `master` branch. Pull requests cannot be merged until all required checks are passing.

## 4. Before opening a PR

Use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages. The pre-commit hook runs Biome on
staged files and extracts and stages localization updates when you change web TypeScript files. The pre-push hook
checks linting and formatting. See [`lefthook.yml`](./lefthook.yml) for the hook configuration.

To regenerate localization files manually, run `npm run localize --workspace=@pillage-first/web`. Review and commit
the resulting locale changes.

Run these checks from the repository root before opening a PR. The first command generates the API route types used by
the checks.

```sh
npm run generate-api-route-types
npx turbo run type-check lint:check format:check test
npx --workspace="@pillage-first/web" i18next-cli extract --ci --dry-run
```

For the full set of CI checks, see the [GitHub Actions workflow](./.github/workflows/ci.yml).

If a Netlify deploy preview is available, use it to verify changes that affect the web app.
