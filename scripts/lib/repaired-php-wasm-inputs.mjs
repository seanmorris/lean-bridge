/** @file Reconstruct the embedded weak/strict PHP programs executed by the original wasm32 packages. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

export const phpWasmInputPins={
	aliases: "8d059f82aeff0c838f6b1f4eeb5b1f68ebd6a35719d486948ef65983b7e27ad3"
	, callables: "d5d38945d967ce90c79009f45ba7fb7b72b7628b3dabfe5135af5031477fbd31"
	, collections: "ed0692f82aa672fec1404c91fe7c796136e19e7715c4ca4ba2f55711048b7b42"
	, compounds: "246d3faa3cd6b43390a38907d2cf6d7c5fe2000baf6df95cda92e75ac9410117"
	, "structured-callables": "f8c3d27beca8727b08710938918acebdcb99342ed14d14bc1fb3518ce3fd5fd9"
	, variants: "78d0333235bcd14ef6c98e102beff4a008791f2990fc7347f4792e9ca956782e"
};
/**
 * Use the selected product's own source generator at its original working directory.
 *
 * @param slug - Which of the six release packages.
 * @param route - Exact Lean author selection.
 * @param git - Read a source blob from the selected immutable product.
 * @param helper - Load a fixture helper from that product.
 */
export async function embeddedPhpInputs(slug,route,git,helper)
{
	assert.ok(Object.hasOwn(phpWasmInputPins,slug));assert.ok(["ordinary-source","reviewed-ir"].includes(route));
	const label={aliases: "Alias",variants: "Variant",collections: "Collection",compounds: "Compound"}[slug];
	const files={};
	if(label)
	{
		const api=await helper("php-wasm-"+label.toLowerCase()+"-fixture");files["request-embedded.json"]=api["phpWasm"+label+"Request"]("embedded");
		for(const mode of ["weak","strict"])files[mode+".php"]=api["phpWasm"+label+"Consumer"](mode,route);
	}
	else
	{
		const raw=slug==="callables"?git("tests/fixtures/callable-consumers/php-wasm.php").toString().replace("const PARAMETER_PREFIX = 'arg';","const PARAMETER_PREFIX = '"+(route==="reviewed-ir"?"value":"arg")+"';"):await (await helper("php-wasm-structured-callable-fixture")).phpWasmStructuredCallableConsumer(route);
		const source=raw.replace("require 'vendor/autoload.php';","");
		for(const mode of ["weak","strict"])files[mode+".php"]=source.replace("declare(strict_types=0);","declare(strict_types="+Number(mode==="strict")+");");
	}
	assert.notEqual(files["weak.php"],files["strict.php"]);return files;
}
/**
 * Compare both original program hashes, each generated request and the test that drives them.
 *
 * @param slug - Selected suite.
 * @param test - Hash of its unmodified test program.
 * @param inputs - Filename to source hash for each author route.
 */
export function phpWasmInputDigest(slug,test,inputs)
{
	assert.ok(Object.hasOwn(phpWasmInputPins,slug));const id=sha256(canonicalJson({test,inputs}));assert.equal(id,phpWasmInputPins[slug]);return id;
}
