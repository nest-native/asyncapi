# GUIDELINES_NEST_ASYNCAPI.md

## Core Philosophy — This library MUST feel native in NestJS projects

Every decision must follow NestJS philosophy as `@nestjs/swagger` does, while
staying faithful to AsyncAPI 3.0's channels/operations/messages model. The
bar is: feel like the AsyncAPI counterpart to `@nestjs/swagger`, generate
spec-compliant output, never hide AsyncAPI semantics.

### 1. Overall Architecture Assumptions (never break these)

- First-class NestJS integration, not a thin wrapper around AsyncAPI tooling.
- Decorator-first, OOP, heavy use of NestJS DI.
- Mirror the DX of `@nestjs/swagger` (decorator-based metadata +
  generate-on-build) for the event/message side.
- Documentation only — this is NOT a runtime transport. Use
  `@nestjs/microservices` or `@nest-native/kafka` for transport.
- Current stabilization support line:
  - Node.js `>=22` (`>=22.12` on the NestJS 12 end; `engines` stays `>=22` —
    see the Node floor entry under Accumulated Project Decisions)
  - NestJS `11.x` / `12.x` (peer `^11.0.0 || ^12.0.0`; see the NestJS 12
    entries under Accumulated Project Decisions)
  - AsyncAPI spec target 3.0 (2.x: best-effort conversion only)
- AsyncAPI viewer: `@asyncapi/react-component` rendered at a configurable
  route.
- Support both validation worlds for message payloads:
  - `class-validator` + DTOs (default; metadata-driven JSON Schema,
    mirroring `@nestjs/swagger`)
  - Zod (optional; via `z.toJSONSchema()`)

### 2. Public API Assumptions (this is what users will copy-paste)

- Module:
  - `AsyncApiModule.forRoot(options)`
  - `AsyncApiModule.forRootAsync(options)`
- Decorators (mirror `@nestjs/swagger` naming):
  - `@AsyncApiChannel('channel-id', options)` — class-level on a handler
  - `@AsyncApiPub({...})` / `@AsyncApiSub({...})` — method-level
  - `@AsyncApiMessage(MessageDto)` — payload metadata
  - `@AsyncApiHeaders(HeadersDto)` — headers metadata
  - `@AsyncApiServer(name, options)` — server declaration
- Function-level helpers:
  - `getAsyncApiDocument(app, config)` — analogous to
    `SwaggerModule.createDocument`
- Discovery uses NestJS metadata reflection exactly as `@nestjs/swagger`
  does for `@Controller`.

### 3. First-Version Scope Discipline

- v1 ships:
  - AsyncAPI 3.0 spec generation from decorated handlers
  - Hosted docs route with viewer
  - Bindings for Kafka, NATS, MQTT, AMQP (transport identifiers and
    connection metadata at minimum)
  - Integration with `@nestjs/microservices` handlers (`@MessagePattern`,
    `@EventPattern`)
  - Optional integration with `@nest-native/kafka` if shipped
  - DTO ↔ JSON Schema generation via the path `@nestjs/swagger` uses
- v1 does NOT ship:
  - Full AsyncAPI 2.x support (best-effort conversion or none)
  - Spec-driven scaffolding (spec → code)
  - Mock broker / contract testing
  - OpenAPI → AsyncAPI conversion

### 4. Sample Folder Rules

- `sample/00-showcase` demonstrates:
  - All five decorators end-to-end
  - Both class-validator and Zod validation paths
  - Multiple transport bindings (Kafka + NATS at minimum)
  - Docs route with live viewer
  - Generated spec validated against `@asyncapi/parser`
- Focused samples: one per binding, one per validation style, one for
  `forRootAsync`, one for migration from `nestjs-asyncapi`.
- The showcase must produce a valid AsyncAPI 3.0 spec on every run.
- Never simplify the showcase for brevity — richness proves the integration
  depth.

### 5. Implementation Rules

- Spec generator is metadata-driven; it walks NestJS `MetadataScanner`
  exactly as `@nestjs/swagger` does.
- Generated output must pass `@asyncapi/parser` validation. Treat parser
  errors as build failures.
- Viewer assets: bundled if reasonably small; otherwise via documented
  `peerDependencies` install.
- Output format: YAML default, JSON optional; document the convention.
- Never invent non-standard AsyncAPI extensions. Use spec primitives only.
- Schema generation reuses the `@nestjs/swagger` chain when class-validator
  is in play. Do not introduce a parallel schema reflector.
- Keep the package lean — `"dependencies": {}`. AsyncAPI parser, viewer,
  and Nest packages in `peerDependencies`.
- Never expose AsyncAPI tooling internals unless the user opts in via
  advanced config.

### 6. Non-Negotiable Style & Patterns

- NestJS naming conventions (`@nestjs/common` style).
- Constructor injection.
- Documentation and README follow Nest-style clarity without claiming
  official Nest or AsyncAPI status.
- Preserve clear API tiers: onboarding focuses on `AsyncApiModule` and the
  five decorators. Advanced features (custom bindings, custom servers,
  spec post-processing) stay in dedicated sections.

### 7. When In Doubt

- Ask: "Would this feel natural in `@nestjs/swagger` while still feeling
  like real AsyncAPI 3.0?"
- If the answer is no, redesign.

### 8. Differentiation Strategy

- AsyncAPI 3.0 only, with the class-level channel model. `nestjs-asyncapi`
  emits 3.0 too since its 2.0 (May 2026); describe the difference by shape and
  scope (zero runtime dependencies, Zod, NATS/MQTT bindings, parser-validated
  samples), never by calling it abandoned. Its strengths (WebSocket gateways,
  security-scheme helpers, older NestJS and Node) are stated in the migration
  guide, not hidden.
- Mirrors `@nestjs/swagger`'s familiar shape exactly — same mental model
  for any Nest user who has documented an HTTP API.
- Validated output: every generated spec passes the official parser.
- Documentation route comes with a working viewer; not a "wire it
  yourself" experience.

### 9. Security Review Requirements (MANDATORY)

- Every PR includes an explicit security pass.
- Supply-chain checks are NON-NEGOTIABLE:
  - Every dependency addition/update reviewed for legitimacy.
  - `packages/asyncapi/package.json` must keep `"dependencies": {}`.
  - Viewer asset bundling reviewed at every update for size and
    supply-chain risk.
  - Inspect lifecycle scripts on every dep change.
  - Flag unpinned Git/URL dependencies.
- Application security checks:
  - Docs route auth boundaries (the spec may leak schema details that
    aren't intended for unauthenticated readers).
  - XSS in the viewer's rendered content.
  - No secrets in generated example payloads.
  - URL-injection in `@AsyncApiServer` configurations.

### 10. Release Version Synchronization (MANDATORY)

- Version drift between `packages/asyncapi` and `sample/*` is a release
  blocker.
- When bumping `packages/asyncapi/package.json`, update all
  `sample/*/package.json` entries for `"@nest-native/asyncapi"` in the same
  change.
- Regenerate `package-lock.json`. Run `npm run release:check`. Run
  `npm run ci`.
- Post-publish: re-run full CI with samples pinned to the published version.
- **Prose version literals are release-blocking too.** The bolded `Status:` line
  in `README.md` and `packages/asyncapi/README.md`, the published release line in
  `CONTRIBUTING.md`, badges, and any compatibility table must state the version
  that is actually published. A stale literal is a documentation lie, not a
  cosmetic nit: it is the first thing a user reads and it silently contradicts
  npm. `release:check:readme-version`
  (`scripts/check-readme-version.mjs`) enforces this and fails the gate on drift.
- **Prefer dynamic badges over hardcoded ones.** Version and status badges must be
  generated (`img.shields.io/npm/v/@nest-native/asyncapi.svg`), never hand-written —
  a hardcoded badge is drift waiting to happen. `release:check:readme-version`
  rejects `img.shields.io/badge/version-…` and `img.shields.io/badge/status-…`
  literals outright.
- **Version-sync checks iterate, they do not hardcode.** Any check in `scripts/`
  that reasons about the published version must enumerate every non-private
  `packages/*/package.json` and read the version from there, rather than hardcoding
  a package name or a version string. The repo ships one package today; a check
  written to that assumption goes quietly blind the day a second one lands.

### 11. Cognitive Complexity Review

- When changes touch `packages/asyncapi/**/*.ts`, run
  `npm run complexity:check` and `npm run complexity:report`.
- CI enforces a cognitive-complexity threshold of `15`, with Biome (`complexity/noExcessiveCognitiveComplexity`, config in `biome.json`), per package
  source function.
- Do not reduce complexity by weakening generator correctness, public API
  clarity, or test coverage.

### 12. Accumulated Project Decisions

(Empty at v0; grows as the project lands decisions worth preserving. Append
entries here when an architectural call repeats or is non-obvious. Each
entry should be one short paragraph with rationale.)

- **Audit scope.** The `security:audit` release gate audits the *published*
  surface — `npm audit --omit=dev --audit-level=high`. Since the package
  publishes `"dependencies": {}`, this is exactly what consumers install.
  Advisories confined to dev/peer/build tooling or the docs `website/` are
  tracked and patched via Dependabot but do not block releases — they cannot
  reach consumers. Patch them in their own PRs.
- **The docs audit reports, it does not gate.** `security:audit` hard-fails only
  on the *published* surface; `security:audit:docs` still runs and prints, but
  cannot fail the build. This makes the gate match the rule above — website
  advisories cannot reach consumers, so they must not block every PR in the
  repo. Precedent: `@nest-native/cache` and `@nest-native/trpc` were already
  package-only. Trigger: `image-size` (GHSA-w3rx-r6r6-pgpr,
  GHSA-5p2g-fcmc-qvqq) has NO patched version — 2.0.2 is both the latest
  release and vulnerable — and arrives through `@docusaurus/mdx-loader`, so the
  gate was unfixable by any dependency change. Fix docs advisories when a fix
  exists, and find them in the `security:audit:docs` output — Dependabot
  will not surface them. Its alerts showed none of the 29 advisories an
  `npm audit` of `website/` found on 2026-09-29, and its version updates (the
  `/website` entry in `.github/dependabot.yml`) bump direct dependencies,
  never the transitive ones those advisories sat in. `audit fix` cleared the
  fixable ones; the rest came from `uuid` < 11.1.1 under `sockjs` (the dev
  server only), which `website/package.json` overrides to `^11.1.1` —
  `sockjs` calls only `uuid.v4()`, which 11.x keeps in CommonJS. Drop the
  override once Docusaurus's own chain moves past it.

- **When the only fix is a major the parent does not admit, the build proves
  the override first.** In 2026-10 two website advisories had no fix on the
  line their parent asks for: `tinypool` (GHSA-5gmw-xhrv-c9v3,
  GHSA-85c8-ppgw-ccpr; fixed in 2.1.2, while `@docusaurus/core` 3.10 asks for
  `^1`) and `postcss-selector-parser` (GHSA-rj75-hqrm-r3gf; fixed in 7.1.6,
  while cssnano 6's plugins ask for `^6`). `website/package.json` overrides
  both across the major, proven on a Docusaurus site build (nest-native/trpc,
  2026-10-11): with `postcss-selector-parser` 7 the built CSS and every asset
  except webpack's runtime chunk are byte-identical, and with
  `future.faster.ssgWorkerThreads` switched on (it is off here, so Docusaurus
  never loads `tinypool`) the site builds through a `tinypool` 2 worker pool.
  Drop the overrides once Docusaurus moves to
  those majors.
  In 2026-12 `domutils` (fixed in 4.1.0) and `parse5` (fixed in 8.1.1) joined
  them the same way: cheerio, css-select, htmlparser2 and renderkid ask for
  `domutils` 2 or 3, and `parse5` 7. With both overridden, and
  `postcss-selector-parser` at 7.2.1, the built site is byte-identical file by
  file (nest-native/kafka, 2026-12-24).

- **Strictness scope.** The non-negotiables (100% coverage,
  cognitive-complexity ≤ 15, zero published runtime deps, isolated
  major-version review) govern the *core* published package
  (`packages/asyncapi`). Non-core code — `sample/*`, the `website/`, and dev
  tooling — uses lighter rules: their dependency updates (including majors) may
  merge on green CI without the core's major-isolation ceremony.

- **Peer majors are widened, never swapped — applied to NestJS 12.** The
  published peer range is `@nestjs/common` / `@nestjs/core`
  `^11.0.0 || ^12.0.0`, plus the optional `@nestjs/swagger` peer at
  `^11.4.4 || ^12.0.0` (11.4.4 is the version the package was first built
  against and the one the samples exercised until the lockfile repair below).
  An optional peer must appear in `peerDependencies` as well as in
  `peerDependenciesMeta`: the meta block only carries the `optional` flag, so
  a peer listed there alone has no range for npm to validate at all. The
  devDependencies and the lockfile are on 12.x: that is what `npm ci` and the
  default jobs test. The `nestjs-compat` CI matrix is what keeps NestJS 11 a
  tested claim: each entry installs one 11.x on top of the lockfile with `npm install --no-save --workspaces
  --include-workspace-root` and re-runs the build, typecheck, the suite, and
  the whole sample matrix (build first: the samples import
  `@nest-native/asyncapi` through the workspace link, whose entry points live
  in `packages/asyncapi/dist`, so a fresh checkout cannot typecheck the
  samples before the package is built). The `11 floor` entry pins the
  framework at `11.0.1` and `@nestjs/swagger` at `11.4.4`, exactly, with the
  reasons next to the pins; the `11 latest` entry floats on `^11.0.0`. A floor is an
  install-graph fact, not a source fact: this package imports `@nestjs/*`
  roots only and uses nothing 11.x-added, but every `@nestjs/swagger@11.x`
  peers on `common`/`core` `^11.0.1`, so 11.0.1 is the oldest framework that
  installs next to any swagger 11 at all, and swagger — on its own version
  line — is pinned at the low end of this package's own optional peer range.
  Such pins are not peer-range corrections (no consumer can reach the
  versions below them), and the published range changes only if the suite
  actually fails at a floor. A change that
  drops an 11 entry is declined — it would stop testing the 11 end.
  Load-bearing details of a leg: `--workspaces --include-workspace-root`, not
  `--workspace-root`, because the samples pin `@nestjs/*` exactly and npm
  otherwise satisfies each sample's 12 pin with a nested 12 copy while the
  root reports the leg's version;
  `scripts/check-nestjs-resolution.mjs <spec> @nestjs/swagger@<spec>` runs in
  the leg and fails it on any version but the pinned one (a downgrade that
  silently no-ops leaves the lockfile's version in place), on any nested copy, and on any peer range in the NestJS
  ecosystem — every installed package at any depth that is `@nestjs/*` or
  peers on one, this package's own published ranges included — that the
  final tree does not satisfy, so a green leg is a claim about the pinned
  version only because of that check. It is the gate because npm gives you
  nothing better: a peer conflict npm can override is `npm warn ERESOLVE
  overriding peer dependency` plus exit 0, which neither `npm ls` nor
  `--strict-peer-deps` reports afterwards — and grepping the install log for
  that warning was tried and dropped, because npm also prints it for
  transitional states that end coherent (replacing `@nestjs/*` under a
  package whose peers admit both majors prints dozens in the sibling repos
  for a tree the check then proves clean). Every `@nestjs/*`
  package any workspace declares (`common`, `core`, `platform-express`,
  `testing`, `swagger`, `microservices`) goes in ONE install command:
  `--no-save` never persists the edges, so a second `npm install` reconciles
  the tree back to the lockfile, and `@nestjs/swagger` / `@nestjs/microservices`
  peer on common/core of their own major, so leaving either behind is an
  ERESOLVE. Never hide such a conflict with `--legacy-peer-deps` — a leg that
  needs it is reporting an unsupported combination, not a flaky install.
  Nothing may `require('@nestjs/<pkg>/package.json')` to read a version: the
  12 exports map does not expose it; read the manifest by path or walk up
  from `require.resolve`.
- Every `@nestjs/*` package a sample declares is also a root devDependency.
  One that only a sample declares is nested under that sample when Dependabot
  raises it, and the NestJS 11 jobs then fail to install.
- **The default install is on NestJS 12 since 2026-12-24.** The devDependencies
  and the lockfile moved from 11 to 12 together, with the grouped Dependabot
  update for the peer set. The published range did not change: NestJS 11 stays in
  it for as long as NestJS patches 11, and the `nestjs-compat` matrix tests
  `11 floor` and `11 latest` (`^11.0.0`) on every run. On that date 11 had 54% of
  `@nestjs/core`'s weekly downloads and 12 had 30%
  (`https://api.npmjs.org/versions/@nestjs%2Fcore/last-week`), so a red 11 leg
  blocks a release like any other job. The next major follows the same order:
  widen the published range, test the new end in a leg of its own, and move the
  default install later, as a separate decision.
- **The lockfile must resolve every workspace's `@nestjs/*` from the root.**
  Every sample pins exactly the versions the root resolves, so a copy nested
  under `sample/*/node_modules` is lockfile drift: the samples then exercise
  a different NestJS than the suite, and the nested copy's `^11` peer makes
  the other major's leg ERESOLVE before anything runs. This happened silently — grouped
  dependabot bumps rewrote the sample manifests to `@nestjs/swagger` 11.4.7
  and `@types/node` 26.2.0 while the lockfile kept nested 11.4.4 / 26.0.1
  entries under all seven samples, and `npm ci` accepted it because it only
  compares the manifests with the lockfile's recorded specs, not the nested
  nodes. `npm run release:check:nestjs-resolution` (part of `release:check`,
  so of `npm run ci`) now fails on any nested `@nestjs/*` copy or any major
  other than the range the repo declares for it. Fix drift by deleting
  the stale `sample/*/node_modules/*` lockfile entries and running
  `npm install --package-lock-only`; `npm install` and `npm dedupe` alone do
  not repair invalid nested nodes.
- **NestJS 12 is ESM-only.** `@nestjs/common` and `@nestjs/core` publish
  `"type": "module"` with an exports map of `.`, `./internal`, `./*.js`, and
  `./*` → `./*.js`. A deep import of a *file* (`@nestjs/core/injector/
  constants`) still resolves; a deep import of a *directory index*
  (`@nestjs/common/interfaces`) does not, because ESM never resolves a
  directory through `./*`. This package has no deep `@nestjs/*` imports and
  must keep it that way: import from the package roots only, exactly as the
  `@nestjs/swagger` chain is reached today. If an internal is ever genuinely
  needed, land it together with the test the kafka and trpc repos carry — one
  that scans the source for every `@nestjs/<pkg>/<subpath>` import and asserts
  the subpath resolves to a real file inside `node_modules/@nestjs/<pkg>`,
  never a directory — in the same PR, not after.
- **Lifecycle hook order changed in 12.** Hooks now run by component
  hierarchy level rather than registration order. Nothing in this package or
  its samples may assume a cross-provider order between `onModuleInit` /
  `onApplicationBootstrap` / shutdown hooks of different providers; document
  generation walks the finished container and does not participate in hooks,
  and no test asserts a hook order.
- **The Node floor stays `>=22`; NestJS 12 needs `>=22.12` of it.** This
  package publishes CommonJS, and a CommonJS application loads the ESM-only
  NestJS 12 through Node's `require(esm)`, which is behind a flag before Node
  22.12.0 (and 20.19.0 on the 20 line, below this package's floor);
  `@nestjs/swagger` 12 declares that same floor in its own `engines`
  (`^20.19.0 || >=22.12.0`). `engines.node` stays `>=22` because it describes
  the whole peer range — the NestJS 11 end runs on any Node 22 — but Node
  22.0–22.11 satisfies it and still cannot load NestJS 12, so every place that
  states the floor (the support line in section 1, both README compatibility
  tables, the support policy, both migration guides, the changelog) carries
  the `>=22.12` qualifier for 12 rather than leaving `>=22` to imply it.
  Raising `engines` to `>=22.12` would be a floor change for NestJS 11 users
  and is a separate decision, not part of widening the peer range.
- **Dual CommonJS/ESM publishing is a dated non-goal; revisit in 2027.**
  Every community NestJS library that supports 12 today (nestjs-cls,
  nestjs-pino, the OpenTelemetry and throttler packages) publishes CommonJS
  and loads 12 through `require(esm)` exactly as this package does, and no
  consumer has asked for ESM output. An ESM or dual build is a breaking
  change with a real cost and no demonstrated benefit, so do not start one
  "while at it". Revisit when a consumer cannot load the package, or when
  those community libraries move.

### 13. Mutation testing (Stryker — occasional targeted audit, local only, never in CI)

Everything here is **opt-in and local-only**. Plain `npm test` and CI are
unchanged; forks work out of the box. **CI never runs mutation testing** — it
is an on-demand, local-only gate.

- `npm run test:mutation` — **incremental** run (cache:
  `reports/stryker-incremental.json`; only re-tests what changed). This is the
  pre-PR ritual for changes to package source.
- `npm run test:mutation:full` — every mutant from scratch (`--force`).
- `STRYKER_MUTATE='packages/asyncapi/generator.ts,packages/asyncapi/schema/**'` —
  comma-separated globs to scope a run to the files a change touched.
- Report: `reports/mutation/mutation.html`. Thresholds are advisory
  (`break: null`) — the signal is *which mutants survive*, not the score.

**Occasional targeted audit, not a per-PR gate.** Run mutation testing
deliberately when you've reworked a file's logic — not on every PR. Scope
`STRYKER_MUTATE` to that one file, keep `--concurrency 2`, and verify a kill the
fast way: hand-apply the surviving mutation, run the plain suite, confirm your
new test fails, then `git checkout --` to revert. Full/unscoped runs re-test
every mutant against the whole suite and are slow to impractical — lean on
scoped runs plus hand-verification, and `kill -9` any leftover `stryker`
processes after a timeout. Treat survivors by the doctrine (add a test /
simplify redundant code / `// Stryker disable` a true equivalent / assert bounds
for timing). Keep CI fast — that is a deliberate contract.
