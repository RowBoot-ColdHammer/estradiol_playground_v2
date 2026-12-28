# Estradiol Playground simulator

Self-contained browser interface for an educational estradiol pharmacokinetics
simulator. It plots concentration-time curves for injectable estradiol esters,
transdermal patches and gel, oral estradiol, and exploratory sublingual
estradiol, with presets, custom schedules, uncertainty bands, unit switching,
and CSV export.

> **Educational and research use only.** This is not medical advice, not a
> dosing tool, and not a prediction of an individual blood test. Models are
> low-confidence; injectable and patch parameters are inherited from
> estrannaise.js with unverified or incomplete provenance, and no output is
> externally validated.

## Package contents

- `index.html` — source entry page; loads the classic payloads and the
  `src/ui/main.js` ES-module entry point.
- `src/` — ES-module browser runtime and its assets. `src/pk/` contains the calculation
  modules (`core.js`, route models `injection.js`, `oral.js`, `sublingual.js`,
  `transdermal.js`, and `api.js` for the unified schedule API). `src/ui/`
  contains the browser layer (`main.js`, `context.js`, `controls.js`,
  `tables.js`, `results.js`, `chart.js`, `bootstrap.js`). `styles.css` stays
  in `src/`. The opt-in
  reference/test panel lives in `src/reference/panel.js`; model and preset
  payloads live in `src/assets/`.
- `src/vendor/` — fixed third-party code kept for the offline single-file
  build, currently `chart.umd.min.js`. This directory is excluded from ESLint.
  Prefer an npm dependency when practical; vendor a file only when its version
  is effectively fixed and the minimal standalone build needs it inlined.
- `tools/` — the Node builders `build_legacy_presets.mjs` and
  `build_single.js`.
- `.prettierrc.json` — Prettier settings used by the ESLint integration.
- `tests/` — the self-contained JavaScript math tests and their local fixture data.
  The browser-controller characterization test lives outside the public package
  at `build_inputs/ui-test/app.test.mjs`.
- `doc/` — the [documentation index](doc/README.md) and the five mathematical
  reports for the injection, transdermal, oral, sublingual and Superimposition
  views.
- `build/standalone-app.html` — the offline single-file build.
- [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Run

From this directory:

```sh
npm start
```

Then open <http://localhost:8000/>. The optional static server uses Python 3's
standard library; it installs no npm dependencies.

Alternatively:

- open [build/standalone-app.html](build/standalone-app.html) directly for the
  offline single-file build;
- serve this directory with any static web server and open the local URL.

## Develop and check

```sh
npm install
npm run build
npm run lint
npm test
```

`npm run build` regenerates `src/assets/preset-library.js` from
`src/assets/legacy/estrannaise.js/src/presets.js` and then rebuilds
`build/standalone-app.html` from `index.html` and `src/` with the two scripts
in `tools/`. The HTML builder bundles the `src/ui/main.js` ES-module entry and
its imports with esbuild, inlines the bundle as a `<script type="module">`,
and inlines the directly referenced classic scripts and stylesheet as
`<script>`/`<style>` blocks. It fails if a runtime module is unreachable from
the entry, a runtime file is not included, or any `./src/` reference remains.
The build-only `src/assets/legacy/` preset input is excluded.

`npm run lint` runs Prettier through `eslint-plugin-prettier`. Prettier formats
with a 100-character print width, two-space indentation, and wraps long
imports with one binding per line; commas count toward that width. ESLint also
requires braces for every control-flow block. Protected assets and vendor code
are excluded from linting and formatting.

`npm test` runs the self-contained JavaScript math tests: the engine test
(`tests/engine.test.mjs`) and the four-route suite parity check
(`tests/four_route_suite_parity.mjs`) against its local copy of the known
scenario matrix, summaries and scenario CSVs under `tests/data/four_route/`.
The test scripts use only Node.js built-ins; `npm install` is needed for the
ESLint tooling and the esbuild bundler used by `npm run build`. The build, lint
and test scripts require Node.js `^20.19.0 || ^22.13.0 || >=24`; Python 3 is
required only for the optional `npm start` static server.

## Model notes and provenance limits

The simulator is a static JavaScript implementation. Its runtime equations are
in `src/pk/core.js`, the route modules
`src/pk/{injection,oral,sublingual,transdermal}.js`, and the unified schedule
API `src/pk/api.js`; the parameter payload, stored draws and exploratory
sublingual anchor grid are in `src/assets/model-data.js`; and the generated
preset library is in `src/assets/preset-library.js`.

The injectable ester models and the transdermal patch models are inherited from
estrannaise.js and have incomplete or unverified provenance. The oral and gel
models are summary-statistic fits, and sublingual estradiol is an exploratory
low-confidence model. Stored parameter draws and their plotted bands are not
calibrated confidence intervals or between-person variability. None of these
models is clinically validated or suitable for dosing advice. The
[injectable estradiol mathematics report](doc/researches/injection_mathematics.md)
records the injection equations, their derivation, the stored parameter limits
and a worked example. Additional route reports are listed in the
[documentation index](doc/README.md) as they become available.

The browser also includes a closed-by-default reference/test panel for separate
placeholder prototypes. It does not change the production calculation path and
is not validated.

## Acknowledgements

- [Transfeminine Science](https://transfemscience.org/) — the project that provided the starting point for our research and the knowledge base used while developing this simulator.
- [estrannaise.js](https://github.com/WHSAH/estrannaise.js.git) — the inspiring, long-running project whose work informed this simulator. The source snapshot is pinned to upstream commit `47198c4e0738849e9ac5b51605a477a5a6a1e814` (2025-12-13T14:19:02-05:00).
- [Chart.js](https://www.chartjs.org/) 4.4.1 — the vendored browser plotting library.

## License

The project code is MIT licensed, Copyright (c) 2026 NetBiosP139. See
[LICENSE](LICENSE). Required third-party MIT notices for Chart.js and
estrannaise.js are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
