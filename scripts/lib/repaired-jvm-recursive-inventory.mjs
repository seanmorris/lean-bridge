/** Require the installed Java and Kotlin programs, not just a matching Maven publication. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {sha256} from "../../src/capsule/node.mjs";
import {jvmRecursiveCallableRejections} from "../../tests/helpers/jvm-recursive-callable-types.mjs";
import {addJvmRecursiveCells,addJvmNestedAliasCells} from "./candidate-jvm-recursive-cells.mjs";
import {checkRepairedMavenResolution} from "./repaired-jvm-resolution.mjs";
import {recursiveJvmRuntimeImage} from "./repaired-jvm-recursive-installs.mjs";
const read=f=>readFile(new URL("../../docs/evidence/"+f,import.meta.url));
export function checkRecursiveJvmInstalls(rows){
	assert.deepEqual(rows.map(r=>r.route),["ordinary","reviewed"]);
	for(const row of rows){
		assert.deepEqual(Object.keys(row.installs).sort(),["java","kotlin"]);
		for(const profile of ["java","kotlin"]){
			const a=row.installs[profile],c=row.callers[profile],alias=row.aliases[profile];
			assert.deepEqual([a.image,a.profile,c.profile],[recursiveJvmRuntimeImage,profile,profile]);
			checkRepairedMavenResolution("structured-callables",a.resolution,row.archive,row.pom);
			assert.deepEqual(a.sources,{Consumer:c.structured,RecursiveChecks:c.program,RecursiveExample:c.guide,Wire:"0cca83e8133a0ee25e3ca8a83f7826d20768e7aaf5f64dd046d62d8965746b2c"});
			const negatives=jvmRecursiveCallableRejections(profile);
			assert.deepEqual(a.refusals.map(f=>[f.id,f.source,f.diagnostics.map(d=>d.code)]),negatives.map(v=>[v.id,sha256(v.source),[v.expectation.diagnostic].flat()]));
			for(const f of a.refusals)for(const d of f.diagnostics){
				assert.equal(d.file,"src/reject-"+f.id.split("/")[1]+(profile==="java"?".java":".kt"));
				assert.ok(d.line>0&&d.column>0);
			}
			assert.equal(alias.rejection,a.refusals.find(f=>f.id==="recursive/alias-callback").source);
			assert.deepEqual([alias.program,alias.archive,alias.api],[c.program,row.archive,c.classes.Api]);
			assert.deepEqual(a.stages.map(s=>s.stage),["installed","relocated"]);
			for(const s of a.stages){
				assert.deepEqual([s.apiLocation,s.recursive,s.guide,s.libs],["/work/"+s.stage+"/package.jar",{profile,recursiveChecks:c.recursiveChecks},"42\n20\n42\n",c.libs]);
				assert.equal(alias.stdout,JSON.stringify(s.recursive)+"\n");
				assert.match(s.observed,/^[a-f0-9]{64}$/u);assert.equal(s.observed,a.stages[0].observed);
			}
		}
	}
}
export async function recursiveJvmInstallerControl(){
	const base="candidate-226b7fe8/",files={};
	for(const key of ["jvm-recursive","jvm-nested-alias"])files[key]=await read(base+key+".json");
	const bytes=await read("package-repair-f3376a0/jvm-recursive-install-control.json");assert.equal(sha256(bytes),"0bc41382669415093ebe1f8e27d64a769fc8a0d64dd41145c410801f0eca484b");
	const {scope,routes,...head}=JSON.parse(bytes),old=JSON.parse(files["jvm-nested-alias"]);
	assert.equal(scope,"historical-recursive-jvm-installer-control");
	assert.deepEqual({...head,scope:old.scope,routes:routes.map(({installs,...v})=>v)},old);checkRecursiveJvmInstalls(routes);
	const ledger=JSON.parse(await read(base+"ledger.json")),exact=new Map();
	assert.equal(addJvmRecursiveCells(exact,ledger,n=>files[n]),16);assert.equal(addJvmNestedAliasCells(exact,ledger,n=>files[n]),8);
	return {routes,old,ids:[...exact.keys()]};
}
