# Development guide

## Prerequisites

- [Node.js](https://nodejs.org/) 22.17 or later
- npm
- Optional: a local Kustainer instance for executing Kusto queries
- Optional: the .NET 10 SDK and `wasm-tools` workload for rebuilding the KQL translator

## Use the dev container

The repository includes a VS Code dev container with Node.js, the .NET SDK, the GitHub CLI, Terraform, and Playwright's Chromium. Open the folder in VS Code and choose **Dev Containers: Reopen in Container**; `.devcontainer/post-create.sh` restores the submodule and dependencies on creation.

Rebuilds reuse large downloads. Chromium's system libraries are an image layer in `.devcontainer/Dockerfile`, and Playwright browsers, the npm cache, and NuGet packages live in the `kite-playwright-browsers`, `kite-npm-cache`, and `kite-nuget-packages` Docker volumes, which survive rebuilds. To start from empty caches, remove those volumes with `docker volume rm` while the container is stopped.

## Run the development server

```bash
git clone https://github.com/Jiayang-Lai/Kite.git
cd Kite
npm ci
npm run dev
```

Open the URL printed by Vite, usually <http://localhost:5173>. Kite initially selects its built-in **Mock cluster**, which supports schema browsing and editor language features but does not execute queries.

Development mode remains available for Mock and local Kustainer connections without a locally generated translator artifact.

## Build the KQL translator

The translator source is pinned as a Git submodule, and its generated output is ignored by Git. Initialize the submodule and build the bridge before using browser emulation locally or creating a production build:

```bash
git submodule update --init --recursive
dotnet workload restore vendor/kql-to-sql/src/KqlWasmBridge/KqlWasmBridge.csproj
npm run build:kql-wasm
```

`npm run build` verifies that the generated framework files are present before producing a deployable application. After Vite finishes, its `postbuild` step (`scripts/generate-csp-headers.mjs`) hashes the inline scripts in the prerendered pages and writes the `Content-Security-Policy-Report-Only` header for the selected build target. `npm run preview` serves that header, and the end-to-end tests fail on any policy violation. See [Security headers and Content Security Policy](architecture.md#security-headers-and-content-security-policy).

## Validate a change

Run the checks relevant to the change, or use the complete local CI suite:

```bash
npm run check
npm run lint
npm run test:unit:run
npm run test:coverage
npm run build
npm run test:e2e:run
```

```bash
npm run test:ci
```

Install Playwright's Chromium browser and system dependencies before the first end-to-end test run:

```bash
npm run test:e2e:install
```

## Available scripts

| Command                           | Description                                           |
| --------------------------------- | ----------------------------------------------------- |
| `npm run dev`                     | Start the development server                          |
| `npm run build`                   | Generate sources, build, and write the CSP header     |
| `npm run build:container`         | Create the static production build for a container    |
| `npm run build:kql-wasm`          | Build the vendored KQL translator bridge              |
| `npm run preview`                 | Preview the production build locally                  |
| `npm run check`                   | Run Svelte and TypeScript checks                      |
| `npm run lint`                    | Check formatting with Prettier                        |
| `npm run lint:ci`                 | Check formatting for the whole repository, as CI does |
| `npm run test:unit:run`           | Run unit tests once                                   |
| `npm run test:coverage`           | Run unit tests and write text and LCOV coverage       |
| `npm run coverage:patch`          | List changed lines that the last coverage run missed  |
| `npm run test:e2e:install`        | Install Playwright Chromium and system dependencies   |
| `npm run test:e2e`                | Build the app and run end-to-end tests                |
| `npm run test:e2e:run`            | Run end-to-end tests against an existing build        |
| `npm run test:ci`                 | Run the complete local CI validation suite            |
| `npm run security:audit`          | Audit production dependencies                         |
| `npm run generate`                | Regenerate committed TypeScript from committed inputs |
| `npm run check:generated`         | Verify that committed generated TypeScript is current |
| `npm run download:kusto-docs`     | Download missing Markdown from the committed index    |
| `npm run update:kusto-docs-index` | Refresh the reviewed Kusto index snapshot             |

For details about the documentation index, downloader retries, and generated Markdown, see the [Kusto documentation pipeline](kusto-documentation.md). For deployment and release behavior, see the [CI/CD strategy](ci-cd.md).
