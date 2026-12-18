/** @file Recover the two original PHP callers and requests for each Composer component. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusShapes} from "./candidate-callable-positions.mjs";

export const composerInputPins={
	aliases: "29ec5ec764600aff221a51361f01e28fdbcd07777efdf17c58c7504fc61b8ad0"
	, callables: "d82eb497f959718c8f564294ac36645f8dc152d28abc3c646e510e1e56cbc361"
	, collections: "3a28e5bd2d07a0672601553e9a7eb6ac88364e00a501446b21963787288edb13"
	, compounds: "9a3528e498f7b673d8445864bd3dfbe902393402f05fc19105ff2b1083fc3a39"
	, "structured-callables": "6549e08423dfe22ed9c4ea8c36705d21c42ae999c97d969814132aa1dbf1d3ef"
	, variants: "4314da48d0b9cfd7ab14122e2573beecca004906741b64be7a89e30a5609ce7e"
};
/**
 * Bind the unmodified tests, two PHP lexical modes, and both author routes to earlier observed inputs.
 * The collection helper reads the product's documented PHP example relative to its working directory.
 *
 * @param cwd - Exact product checkout, also the working directory.
 * @param slug - Original suite without the php- prefix.
 */
export async function composerInputs(cwd,slug)
{
	assert.equal(process.cwd(),cwd);assert.ok(Object.hasOwn(composerInputPins,slug));
	const type={aliases: "alias",variants: "variant",callables: "callable",compounds: "compound",collections: "collection","structured-callables": "structured-callable"}[slug];
	const raw=await readFile(join(cwd,"tests/fixtures",type+"-consumers/php.php"),"utf8");
	const test=sha256(await readFile(join(cwd,"tests/php-"+slug+".test.mjs")));
	const helper=slug!=="structured-callables"?await import(pathToFileURL(join(cwd,"tests/helpers/php-"+type+"-fixture.mjs"))):null;
	const name="php"+type[0].toUpperCase()+type.slice(1),routes=[],clients={};
	for(const path of ["ordinary-source","reviewed-ir"])
	{
		const request=slug==="structured-callables"?canonicalJson({schemaVersion: 1,sourcePath: path,shapes: corpusShapes}):slug==="variants"?canonicalJson({signatures: helper.phpVariantSignatures,types: helper.phpVariantReviewedIr().types}):helper[name+"Request"](path);
		const source=mode=>slug==="structured-callables"||slug==="variants"?raw.replace("declare(strict_types=0);","declare(strict_types="+Number(mode==="strict")+");").replace("const PARAMETER_PREFIX = 'arg';","const PARAMETER_PREFIX = '"+(path==="reviewed-ir"?"value":"arg")+"';"):helper[name+"Consumer"](mode,path);
		const callers={weak: source("weak"),strict: source("strict")};
		routes.push({path,sources: {weak: sha256(callers.weak),strict: sha256(callers.strict)},request: sha256(request)});clients[path]={request,callers};
	}
	const identity=sha256(canonicalJson({test,source: sha256(raw),routes}));assert.equal(identity,composerInputPins[slug]);return {identity,clients};
}
