# Container build path

This directory defines the pinned Docker execution path for canonical component builds. The container provides isolation around the same Nix toolchain and build request used by the native engine.

## Directory layout

| Path | Responsibility |
|---|---|
| [`builder/Dockerfile`](builder/Dockerfile) | Creates the minimal builder image from the pinned base and copies the reviewed entrypoint and Nix configuration. |
| [`builder/entrypoint.sh`](builder/entrypoint.sh) | Validates mounted paths and invokes the authorized flake output for a closed engine request. |
| [`builder/manifest.json`](builder/manifest.json) | Records base-image identity, copied-file hashes, mounts, locale, timezone, network posture, and allowed flake outputs. |
| [`builder/nix.conf`](builder/nix.conf) | Configures the Nix behavior available inside the image. |
| [`builder/.dockerignore`](builder/.dockerignore) | Restricts the Docker build context to reviewed inputs. |

## Execution model

```text
closed engine request + read-only project source
                         |
                         v
                 pinned builder image
                         |
                         v
                 locked Nix flake output
                         |
                         v
               declared writable output mount
```

The image does not maintain a second compiler definition. Its entrypoint delegates compilation to the locked Nix closure, which keeps native and Docker engines aligned. The builder manifest makes the remaining container-specific choices reviewable.

Source mounts are read-only. Build output uses an explicit writable mount. Locale, timezone, working directory, user, and permitted environment inputs are fixed because they can otherwise change archive metadata or diagnostics.

## Trust boundary

Only files admitted by the Docker build context and builder manifest become part of the image identity. Project sources enter later through the execution request and declared mount. Registry credentials and publication code do not belong in this image.

The container may isolate a build, but isolation alone does not establish reproducibility. CI compares the complete output inventory from authorized engines and records any byte difference.

## Building and testing

`npm run build:builder-image` validates the manifest and builds the pinned image. Component commands select it through the engine request rather than invoking the Dockerfile directly. The Docker engine tests exercise mount validation, manifest identity, and equivalence with the native request path.

When changing a base image, copied file, mount, or environment setting, update `builder/manifest.json`, regenerate its reviewed hashes, rebuild through the repository command, and compare the complete component output against the native engine.

After building the image, `npm run test:builder-ownership` exercises its entrypoint with real Nix and foreign-owned disposable Git fixtures. It requires the selected repository to work, unrelated repositories to remain rejected, ignored files to stay outside the source closure, and the host Git configuration to remain unchanged. The check runs without network access.

Before invoking Nix on a Git checkout, the entrypoint adds an exact source-path trust entry to the disposable container's Git configuration. Nix uses libgit2, so an environment-only `GIT_CONFIG_COUNT` override does not resolve this ownership mismatch. The cached component engine runs directly without Git or Nix; its read-only store mount can hide those executables from the image. The ownership check covers both paths and rejects missing or non-executable cached programs. Source mounts remain read-only; the entrypoint does not change host source ownership or trust settings.

## Prebuilt engine images

No images are pinned in [the CLI’s pin file](engine-images.json) yet. Docker still uses the source builder by default. A pin names an engine, its Nix store path, the hash of its inputs, and the registry digest. Docker pulls a matching image by digest and runs it without a network. A missing or outdated pin selects the source builder; a failed image run stops the build.

Use `LEAN_BRIDGE_ENGINE_IMAGES=off` to test the source builder. A custom builder image or an explicit cache policy of `off` or `refresh` also bypasses prebuilt images. The test harness uses `LEAN_BRIDGE_ENGINE_IMAGE_PINS` for a temporary loopback registry. This setting chooses code that runs the compiler. Only use a pin file you trust.

### Qualify a change

[Engine images](../.github/workflows/engine-images.yml) runs manually or on the dedicated `codex/locked-engines-2523` and `codex/owned-publication-qualification` branches. It has no registry write permission. One job prepares a CLI archive. Every runner verifies its checksum before installation.

1. Test the component, base native, PHP-Wasm, and npm effects engines first.
2. Run the managed, JVM, Rust, WIT, and full native engines, plus a mixed-target control using the ordinary builder.
3. Check all ten reports against the same Git revision, CLI, engine inputs, and run ID. A missing report, a skipped client, or an unsuccessful stage blocks qualification.

The image jobs rebuild locally built derivations, compare two image streams, and check the digest in a loopback registry. Each scenario calls the installed CLI’s `publish --dry-run` with Docker and Nix, compares both pairs of clean builds, verifies the receipt, installs the archives, and runs the consumer. Host publication and a damaged archive must fail. The reports distinguish first engine compilation, loopback image transfer, local image inspection, each dry run, and each clean build. Loopback transfer time is not an estimate of internet download speed.

The owned npm build checks the transport on the raw engine report. Its release manifest, archived report and provenance identify the compiler as `locked-nix` so both routes produce identical files. The build result and run evidence retain the actual transport. Existing releases with matching transport-specific metadata remain verifiable.

### Release review

The [release template](engine-images-release.yml.disabled) cannot run in its current location. Enabling it requires a separate review, explicit approval, and a protected `engine-release` environment. Use a successful manual qualification of the exact protected master commit. Independently review the SHA-256 of `qualification.json`. The release job must reproduce each stream and digest before it can push and read the manifest back anonymously. A new private package will fail anonymous readback.

Only after that review, on a clean checkout of the qualified commit, collect all nine publication records and run:

```sh
node scripts/pin-engine-images.mjs qualification.json "$APPROVED_SHA256" published/*.json
git diff -- containers/engine-images.json
```

The importer validates local records against the approved evidence. It does not contact the registry or establish who supplied those files. Review the change separately before committing any pins.

See the [Docker engine evidence](../docs/evidence/docker-component-engine.md), [native component engine evidence](../docs/evidence/native-component-engine.md), and [toolchain inventory](../docs/evidence/toolchain-inventory.md) for executed paths and pinned identities.
