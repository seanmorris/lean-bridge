/** @file Run the original PHP-Wasm clients with the verifier's browser diagnostics through shutdown. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const clients=new Set([
	"tests/helpers/php-wasm-task-browser.mjs"
	, "tests/helpers/php-wasm-recursive-callable-hosts.mjs"
	, "tests/helpers/owned-php-wasm-browser.mjs"
	, "tests/helpers/owned-checked-record-php-wasm-contexts.mjs"
]);

/**
 * Only redirect a client when it is byte-identical to the product Git blob.
 * Its relative imports then select the guarded Chromium harness. Package
 * inspection, generation, authoring and installer helpers stay on the product.
 *
 * @param load - Original checkout module loader.
 * @param blob - Read an exact Git blob at the pinned product revision.
 */
export function guardedZendLoader(load,blob)
{
	return async path=>{
		if(!clients.has(path))return load(path);
		const verifier=new URL("../../"+path,import.meta.url);
		assert.deepEqual(await readFile(verifier),blob(path),path+" changed since the product build");
		return import(verifier.href);
	};
}
