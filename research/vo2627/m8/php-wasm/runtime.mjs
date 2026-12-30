/**
 * Build the Lean runtime side module that the wasm32 package links, with the
 * product's own function. The arguments are LEAN_TARGET, EMSDK and OUTPUT.
 *
 * LEAN_TARGET is a Lean 4.37.1 runtime built for PHP-Wasm by
 * scripts/build-lean-runtime.sh: it holds libInit.a, libleanrt.a and their
 * headers. EMSDK is PHP-Wasm's pinned Emscripten SDK. OUTPUT must not exist.
 *
 * @file
 */
import { buildPhpWasmCopiedRuntime } from "../../../../src/build/php-wasm-copied-component.mjs";

const [leanRuntimeRoot, emsdkRoot, outputRoot] = process.argv.slice(2);
const result = await buildPhpWasmCopiedRuntime({ outputRoot, leanRuntimeRoot, emsdkRoot });
console.log(JSON.stringify({ identity: result.identity, library: result.manifest.library }));
