/** @file Resolve the current checkout's compiler without rewriting historical receipts. */
import { readFileSync } from "node:fs";
import { javascriptWasmOwnedPins as pins } from "../../src/build/javascript-wasm-toolchain.mjs";

export const leanToolchain = readFileSync(new URL("../../lean-toolchain", import.meta.url), "utf8").trim();
export const fixtureLeanVersion = leanToolchain.split(":v")[1];
export const fixtureLeanCommit = pins.leanCommit;
export const browserRuntimeStamp = [pins.leanCommit, pins.patchSetSha256, "browser"].join(" ");
export const browserRuntimePath = "build/lean-runtime/" + browserRuntimeStamp.replaceAll(" ", "-");
// Elan encodes the slash and colon in owner/repository:tag. Keep this
// relative: some tests select a separate, isolated build-engine root.
export const leanToolchainPrefix = ".toolchains/elan/toolchains/" + leanToolchain.replace("/", "--").replace(":", "---");
