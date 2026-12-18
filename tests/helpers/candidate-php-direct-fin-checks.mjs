/** @file Neither strictness modes nor the co-produced C release create additional native PHP Fin credits. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addPhpDirectFinCells} from "../../scripts/lib/candidate-php-direct-fin-cells.mjs";
import {comparePhpFinLibraries} from "../../scripts/lib/candidate-php-direct-fin-replay.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
test("native PHP receipts add only four direct Fin cells; the two C-only GMP files are not PHP dependencies",()=>{
	const ledger=JSON.parse(read("ledger")),base=JSON.parse(read("php-direct-fin")),exact=new Map(),want=[];
	for(const r of ["ordinary-source","reviewed-ir"])for(const p of ["parameter","result"])want.push("php-native/fin/"+r+"/"+p);
	assert.equal(addPhpDirectFinCells(exact,ledger,read),4);assert.deepEqual([...exact.keys()].sort(),want.sort());assert.throws(()=>addPhpDirectFinCells(exact,ledger,read));
	const {c,php}=base.routes["ordinary-source"].packages;comparePhpFinLibraries(c.libraries,php.libraries);
	const other=structuredClone(php.libraries);delete other["lib/libnative_fin.so"];assert.throws(()=>comparePhpFinLibraries(c.libraries,other));
	assert.throws(()=>comparePhpFinLibraries(c.libraries,{...php.libraries,"lib/libgmp.so.10": c.libraries["lib/libgmp.so.10"]}));
});
test("rehashed PHP evidence cannot skip strict relocation, replace the dependency feed or substitute the wrong host",()=>{
	const ledger=JSON.parse(read("ledger")),base=JSON.parse(read("php-direct-fin"));
	for(const edit of [
		v=>{v.originals.pop();}
		, v=>{v.originals[1]=v.originals[0];}
		, v=>{delete v.originals[0].clients["php-native"].observations[0].relocated.strict;}
		, v=>{v.originals[0].clients["php-native"].observations[1].closure.dependencyFilesSha256="0".repeat(64);}
		, v=>{v.originals[1].clients["php-native"].observations[0].feed["brick-math-1.0.0.zip"].bytes++;}
		, v=>{v.group.tools.php=v.group.tools.composer;}
		, v=>{v.packages.php.libraries["lib/libnative_fin.so"].sha256="0".repeat(64);}
		, v=>{v.packages.php.api=v.packages.php.source;}]){
		const r=structuredClone(base);edit(r.routes["ordinary-source"]);const raw=Buffer.from(canonicalJson(r)),exact=new Map();
		assert.throws(()=>addPhpDirectFinCells(exact,{...ledger,phpDirectFin: {...ledger.phpDirectFin,receipt: sha256(raw)}},()=>raw));assert.equal(exact.size,0);
		}
});
