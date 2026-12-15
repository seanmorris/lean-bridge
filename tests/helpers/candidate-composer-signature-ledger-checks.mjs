/** @file Count distinct installed PHP signatures across repeated Composer installations. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {addComposerSignatureCells,composerSignatureKeys} from "../../scripts/lib/candidate-composer-signature-cells.mjs";
const read=id=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+id+".json",import.meta.url)),r=JSON.parse(read("composer-signatures")),ledger=JSON.parse(read("ledger"));
test("admit ten PHP-native signatures, not ten checks per installation; a duplicate cannot partially enter",()=>{
	const cells=new Map(),keys=["ordinary-source","reviewed-ir"].flatMap(route=>["optional-parameter","dependent","generic","implicit","instance"].map(shape=>"php-native/"+shape+"/"+route+"/signature"));
	assert.equal(addComposerSignatureCells(cells,ledger,read),10);assert.deepEqual([...cells.keys()].sort(),keys.sort());
	const dupe=new Map([[composerSignatureKeys(r).at(-1),"prior"]]);assert.throws(()=>addComposerSignatureCells(dupe,ledger,read));assert.equal(dupe.size,1);
});
test("a changed PHP calculation, missing strict move, swapped checked package or orphaned feed cannot count",()=>{
	for(const change of [
		x=>{x.suites.dependent["reviewed-ir"].trials.second.clients["php-native"].observations[1].relocated.strict="accepted";}
		, x=>{delete x.suites.defaults["ordinary-source"].trials.first.clients["php-native"].observations[0].cold.weak;}
		, x=>{x.suites.specializations["reviewed-ir"].pkg=x.suites.specializations["ordinary-source"].pkg;}
		, x=>{x.suites.defaults["reviewed-ir"].trials.second.release.contract.authenticatedDefaults=6;}
		, x=>{x.suites.specializations["ordinary-source"].trials.first.release.contract.applications.chooseWord="zero";}
		, x=>{x.pool["a".repeat(64)]={};}
		, x=>{x.hosted.uploads["defaults-ordinary-source"]=x.hosted.uploads["dependent-ordinary-source"];}
	]){
		const bad=structuredClone(r);change(bad);assert.throws(()=>composerSignatureKeys(bad));
	}
});
