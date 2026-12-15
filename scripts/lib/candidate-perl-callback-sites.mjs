/** @file Scope the original CPAN caller precisely; a Lean-produced return doesn't validate a host-supplied Fin reply. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {languageFinContract} from "./candidate-language-fin.mjs";
import {managedCallbackSubtypeContract} from "./candidate-managed-callback-fin.mjs";
import {perlCallbackPins} from "./candidate-perl-checked-callbacks.mjs";

/**
 * Locate the public CPAN sites exercised by checked callbacks.
 *
 * @param kind - Checked callback family under review.
 * @param ir - Public binding IR for this author route.
 * @param bytes - Original archive or receipt bytes.
 */
export function perlCheckedCallbackSites(kind,ir,bytes)
{
	assert.ok(Object.hasOwn(perlCallbackPins,kind));const caller=sha256(bytes);assert.equal(caller,perlCallbackPins[kind].caller);
	const app=bytes.toString();let sites;
	if(kind==="fin")
	{
		const c=languageFinContract(ir);
		for(const s of ["$scaler->call(n(4))","$scaler->call(n(10))","$scaler->call(n(9))","$calls == 5","$tiles->call([$tile])","digit => n(5)","$made->digit->bstr eq '2'"])assert.ok(app.includes(s),s);
		sites={"callback-parameter": {boundedClosure: c.scaler,hostCallback: c.visit,bounds: [c.bounds.scaler,c.bounds.visit]},field: {record: c.tile,member: "digit",bound: c.bounds.tileDigit}};
	}else
	{
		const c=managedCallbackSubtypeContract(ir);
		for(const s of ["$closure->call(n(0))","$closure->call(n(3))","$invalid_result = descriptor(sub { ++$calls; n(0) }","invoke('call_host', $invalid_result)","$calls == $before + 1","invoke('call_host', $increment)->bstr eq '2'"])assert.ok(app.includes(s),s);
		sites=Object.fromEntries(c.callback.positions.map(p=>[p,{constructor: c.callback.constructor}]));
		sites.result=c.exportResult;
	}
	return {caller,sites};
}
