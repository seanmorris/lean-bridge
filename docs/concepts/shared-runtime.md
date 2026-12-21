# Combine Lean packages

JavaScript users install and import the prepared component package. npm resolves its exact runtime dependency, and module loading initializes the runtime before the component's functions become available. Application code does not create a Lean heap or link the component manually.

This page explains that behavior for ordinary generated npm components. Start with [the installation guide](../javascript-typescript.md) if you have not yet received a package.

## Let the package own initialization

For the tutorial package, normal application code is:

```js
import { add, isEmpty } from 'onboarding-small';

console.log(add(20n, 22n)); // 42n
console.log(isEmpty('Lean')); // false
```

For a screen that loads the feature on demand, use a dynamic import:

```js
const { add } = await import('onboarding-small');
console.log(add(20n, 22n)); // 42n
```

Importing is asynchronous; the pure `add` call is synchronous after import. Catch import failures separately from invalid call arguments. The [React and worker examples](../javascript-typescript.md) use these same public imports.

## Share a compatible runtime instance

If you also receive the `onboarding-scalars` fixture release with the same runtime dependency, both packages can be used together:

```js
import { add } from 'onboarding-small';
import { mixed } from 'onboarding-scalars';

console.log(add(20n, 22n)); // 42n
console.log(mixed(true, 2, 'Lean', 40n)); // 46n
```

These are the two prepared fixture packages described in the [generated API reference](../reference/package-api.md). Their names are examples, not a requirement imposed on an application's libraries.

Each component archive declares an exact `@lean-bridge/runtime` dependency derived from the runtime package's identity. Components resolved to the same installed runtime module in one JavaScript realm use that module's initialized heap and loader. Do not replace the exact dependency with a guessed version.

The loader deduplicates identical component loads. If two requests use the same component ID with different identities, it rejects the conflict. It verifies component bytes before linking and serializes linking so overlapping imports cannot interleave initialization unsafely.

The [runtime loader tests](../../tests/component-runtime.test.mjs) cover concurrent identical loads, identity conflicts, changed descriptors, and failed initialization. The [npm package tests](../../tests/component-npm-package.test.mjs) check the generated package boundary.

## Know when there are separate heaps

A browser worker has its own JavaScript realm. Importing the package in both a page and a worker initializes separate runtime instances. Send copied values or application messages between them, not a resource from one heap for use in another.

Different installed runtime versions, duplicated module URLs, or separate bundles can also create separate instances. Sharing is a property of module resolution and compatible package identities, not a global singleton spanning the whole browser.

The [gallery adapters](../reference/algorithms.md) import components built against the same loader and Wasm runtime in `demos/shared/`. When Dijkstra and flood fill load in the same document, the browser can reuse that module. Navigating to another demo loads a new document with its own runtime instance.

## Specialize a browser build

**For a production Vite app that can list every Lean package it will load, we strongly recommend specialization.** The build keeps one shared runtime with the exports needed by the whole list. A lazy import still downloads its component on demand. The gallery's 19 components share about 624 KiB of compressed loader and Wasm, down from about 1,498 KiB with the universal runtime. These are gzip sizes for the shared files alone. Your savings depend on the functions your components import.

Keep the default universal runtime for plugins you discover after deployment, independently deployed components, or an open-ended package list. No configuration is needed for that behavior. Specialization is a consumer build option, not a new package format.

### Enable it in Vite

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

### Check the deployment boundaries

1. **List lazy dependencies too.** Include packages imported by libraries, routes, and feature flags. A missing component can fail the build or be rejected at load time. There is no automatic download of a second runtime. Rebuild when the list or a package version changes.
2. **Use one compatible installation.** Run `npm ls @lean-bridge/runtime`. All components must resolve to the same physical runtime with the exact identity they declare. Avoid aliases, externals, and overrides. Do not force incompatible versions together.
3. **Check the target.** The plugin supports generated `javascript-wasm-owned-v1` and `javascript-wasm-sync-io-v1` components with the side-lazy runtime. Other profiles, unfamiliar linker layouts, and unsupported imports fail the build. Use a clean client build, not SSR or watch mode. Workers and other bundles have their own module graphs and heaps. The page's plugin does not optimize them.
4. **Keep release verification separate.** Binaryen runs only at build time. It removes unused exports and the code only those exports need from the application copy. It does not remove proofs at startup, edit installed packages, or change Lean guarantees. Verify the original handoff first. The optimized assets have new hashes, so record and test those separately.
5. **Deploy the complete output together.** Serve the Wasm, loader, and lazy chunks from the configured base. Use HTTPS for Web Crypto. Retain old hashed assets for clients with cached HTML, and update service worker caches as a unit. To roll back, remove the plugin and rebuild the entire output with the default runtime.

## Package and operate it

The publisher must make the exact runtime dependency available wherever consumers resolve packages. For a local offline handoff, supply both runtime and component archives. A registry consumer installs the component and the package manager resolves the dependency.

The bundler must emit the loader's referenced binary assets. Follow the [browser configuration](../javascript-typescript.md#use-the-package-in-a-browser); moving only an entry module without its referenced files breaks loading.

Disposing a prepared solver or resource does not unload the module-wide runtime. The loader keeps successfully linked components for that instance's lifetime. Ending a worker or closing its owning realm releases that whole instance.

Next, read [Ownership and cleanup](ownership.md) or the [prepared package API](../reference/package-api.md).
