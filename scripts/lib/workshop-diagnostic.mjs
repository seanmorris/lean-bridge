/** @file Keep only the observed WIT error contract, not scheduler frames or host addresses. */
import assert from "node:assert/strict";
/**
 * Extract the ordered diagnostic text from the loader or the failing guest frame.
 *
 * @param id - Immediate consumer refusal or provider trap.
 * @param stderr - Original unmodified launcher error.
 */
export function workshopDiagnostic(id,stderr)
{
	assert.ok(["wrong-import","wrong-message","wrong-io-message","provider-trap"].includes(id));
	if(id==="provider-trap")assert.match(stderr,/0:\s*0x[0-9a-f]+ - <unknown>!read\n/u);
	if(id.includes("message"))assert.match(stderr,/code!eq\n[^\n]*code!string/u);
	const markers=id==="wrong-import"?["type mismatch in instance export `mapped`","expected primitive `u64` found primitive `string`"]
		:[...id==="provider-trap"?["<unknown>!read"]:["code!eq","code!string"],"wasm trap: wasm `unreachable` instruction executed"];
	let rest=stderr;
	return markers.map(marker=>{
		const i=rest.indexOf(marker);assert.notEqual(i,-1,stderr);
		const observed=rest.slice(i,i+marker.length);rest=rest.slice(i+marker.length);return observed;
	});
}
