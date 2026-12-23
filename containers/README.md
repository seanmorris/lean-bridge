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

[`nix/engine-images.nix`](../nix/engine-images.nix) defines one layered image per engine output the entrypoint accepts, as the flake outputs `<engine>-image`. An image holds the engine's runtime closure, busybox for the entrypoint's shell, and the entrypoint, with `LEAN_BRIDGE_ENGINE_PROGRAM` naming the engine program, so it builds without Nix and without network access. Nix writes it with fixed timestamps, so every build streams the same bytes.

The [engine images workflow](../.github/workflows/engine-images.yml) runs only when a maintainer starts it. For each engine it rebuilds every derivation the runner built and requires identical bytes, streams the image twice, compresses its layers once with the flake's pinned skopeo, and records the resulting registry digest. With `publish` set, it pushes to `ghcr.io/<owner>/lean-bridge-engine` with `--preserve-digests` and reads the manifest back by that digest. A new package starts private, so make it public once in its package settings.

[`engine-images.json`](engine-images.json) pins published images by digest. Each pin records the hash of every file that decides the engine, so the CLI uses a pin only when that hash matches the engine files it ships; an image of other engine sources is never run in their place. With a matching pin, the Docker backend runs `repository@digest` with no network access, and skips both the builder image and the in-container engine build. `LEAN_BRIDGE_ENGINE_IMAGES=off` builds every engine from source instead, and `LEAN_BRIDGE_ENGINE_IMAGE_PINS` names another pin file for trials. After a publishing run, `node scripts/pin-engine-images.mjs` with the workflow's image records writes the pins.

No image is pinned yet, so until the first publication a Docker build without host Nix still builds its engine inside a disposable container.

See the [Docker engine evidence](../docs/evidence/docker-component-engine.md), [native component engine evidence](../docs/evidence/native-component-engine.md), and [toolchain inventory](../docs/evidence/toolchain-inventory.md) for executed paths and pinned identities.
