# @lean-bridge/vite

Optional, build-only optimization for a fixed set of generated Lean Bridge npm packages. This is a local integration, not a published registry package.

**For a production Vite app that can list every Lean package it will load, we strongly recommend specialization.** The build keeps one shared runtime with the exports needed by the whole list. A lazy import still downloads its component on demand. The gallery's 19 components share about 624 KiB of compressed loader and Wasm, down from about 1,498 KiB with the universal runtime. These are gzip sizes for the shared files alone. Your savings depend on the functions your components import.

Keep the default universal runtime for plugins you discover after deployment, independently deployed components, or an open-ended package list. No configuration is needed for that behavior. Specialization is a consumer build option, not a new package format.

## Enable it in Vite

Install your normal prepared packages first. The optional plugin is available from a Lean Bridge checkout, not the public registry. With Node 22.22 or later and Vite 8.2, install a copy from a pinned checkout in your application:

```sh
npm install --save-dev --install-links /absolute/path/to/lean-bridge/integrations/vite
```

Add the plugin to your existing `vite.config.mjs`. Keep your other plugins, deployment base, and build settings. Replace these two fixture names with the names you import:

```js
import { defineConfig } from 'vite';
import { specializeLean } from '@lean-bridge/vite';

export default defineConfig({
  plugins: [specializeLean({ components: ['onboarding-small', 'onboarding-scalars'] })],
  build: { target: 'esnext', assetsInlineLimit: 0 },
});
```

Run `npm run build`, then `npm run preview`. Test each route, including the first visit to a lazy route. Check the network panel for one shared runtime and the expected component files. The development server uses the universal runtime, so a successful development session cannot validate the production list.

## Check the deployment boundaries

1. **List lazy dependencies too.** Include packages imported by libraries, routes, and feature flags. A missing component can fail the build or be rejected at load time. There is no automatic download of a second runtime. Rebuild when the list or a package version changes.
2. **Use one compatible installation.** Run `npm ls @lean-bridge/runtime`. All components must resolve to the same physical runtime with the exact identity they declare. Avoid aliases, externals, and overrides. Do not force incompatible versions together.
3. **Check the target.** The plugin supports generated `javascript-wasm-owned-v1` and `javascript-wasm-sync-io-v1` components with the side-lazy runtime. Other profiles, unfamiliar linker layouts, and unsupported imports fail the build. Use a clean client build, not SSR or watch mode. Workers and other bundles have their own module graphs and heaps. The page's plugin does not optimize them.
4. **Keep release verification separate.** Binaryen runs only at build time. It removes unused exports and unreachable code from the application copy. It does not remove proofs at startup, edit installed packages, or change Lean guarantees. Verify the original handoff first. The optimized assets have new hashes, so record and test those separately.
5. **Deploy the complete output together.** Serve the Wasm, loader, and lazy chunks from the configured base. Use HTTPS for Web Crypto. Retain old hashed assets for clients with cached HTML, and update service worker caches as a unit. To roll back, remove the plugin and rebuild the entire output with the default runtime.

## Maintainer checks

From the repository root, run `npm ci --prefix integrations/vite` and `npm test --prefix integrations/vite`. To include a production build with the gallery's installed Life and Dijkstra packages, use the absolute directory printed after `Bundling in` by `node demos/package-build.mjs --gallery`:

```sh
LEAN_BRIDGE_VITE_FIXTURE=/absolute/path/to/build/gallery/bundle-XXXXXX npm test --prefix integrations/vite
```

The integration test checks that omitting the lazy import fails and that including both packages emits a single main Wasm binary. The gallery additionally checks a compressed size budget and exercises the built workbenches in Chromium.
