/** @file Require the installed Java and Kotlin programs, not just a matching Maven publication. */
import assert from "node:assert/strict";
import {withoutEvidenceFields} from "./evidence-comparison.mjs";
import {readFile} from "node:fs/promises";
import {sha256} from "../../src/capsule/node.mjs";
import {jvmRecursiveCallableRejections} from "../../tests/helpers/jvm-recursive-callable-types.mjs";
import {nativeRecursiveCallableExports,nativeRecursiveCallableArities} from "../../tests/helpers/native-recursive-callable-fixture.mjs";
import {checkRecursiveJvmBuilds} from "./repaired-jvm-recursive-builds.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {addJvmRecursiveCells,addJvmNestedAliasCells} from "./candidate-jvm-recursive-cells.mjs";
import {checkRepairedMavenResolution} from "./repaired-jvm-resolution.mjs";
import {recursiveJvmRuntimeImage} from "./repaired-jvm-recursive-installs.mjs";
const read=f=>readFile(new URL("../../docs/evidence/"+f,import.meta.url));
/**
 * Validate recursive Java and Kotlin installations across both author routes.
 *
 * @param rows - Recorded observations by author route.
 */
export function checkRecursiveJvmInstalls(rows)
{
	assert.deepEqual(rows.map(r=>r.route),["ordinary","reviewed"]);
	for(const row of rows)
	{
		assert.deepEqual(Object.keys(row.installs).sort(),["java","kotlin"]);
		for(const profile of ["java","kotlin"])
		{
			const a=row.installs[profile],c=row.callers[profile],alias=row.aliases[profile];
			assert.deepEqual([a.image,a.profile,c.profile],[recursiveJvmRuntimeImage,profile,profile]);
			checkRepairedMavenResolution("structured-callables",a.resolution,row.archive,row.pom);
			assert.deepEqual(a.sources,{Consumer: c.structured,RecursiveChecks: c.program,RecursiveExample: c.guide,Wire: "0cca83e8133a0ee25e3ca8a83f7826d20768e7aaf5f64dd046d62d8965746b2c"});
			const negatives=jvmRecursiveCallableRejections(profile);
			assert.deepEqual(a.refusals.map(f=>[f.id,f.source,f.diagnostics.map(d=>d.code)]),negatives.map(v=>[v.id,sha256(v.source),[v.expectation.diagnostic].flat()]));
			for(const f of a.refusals)for(const d of f.diagnostics)
			{
				assert.equal(d.file,"src/reject-"+f.id.split("/")[1]+(profile==="java"?".java":".kt"));
				assert.ok(d.line>0&&d.column>0);
			}
			assert.equal(alias.rejection,a.refusals.find(f=>f.id==="recursive/alias-callback").source);
			assert.deepEqual([alias.program,alias.archive,alias.api],[c.program,row.archive,c.classes.Api]);
			assert.deepEqual(a.stages.map(s=>s.stage),["installed","relocated"]);
			for(const s of a.stages)
			{
				assert.deepEqual([s.apiLocation,s.recursive,s.guide,s.libs],["/work/"+s.stage+"/package.jar",{profile,recursiveChecks: c.recursiveChecks},"42\n20\n42\n",c.libs]);
				assert.equal(alias.stdout,JSON.stringify(s.recursive)+"\n");
				assert.match(s.observed,/^[a-f0-9]{64}$/u);assert.equal(s.observed,a.stages[0].observed);
			}
		}
	}
}
/**
 * Read the original recursive JVM installer control.
 */
export async function recursiveJvmInstallerControl()
{
	const base="candidate-226b7fe8/",files={};
	for(const key of ["jvm-recursive","jvm-nested-alias"])files[key]=await read(base+key+".json");
	const bytes=await read("package-repair-f3376a0/jvm-recursive-install-control.json");assert.equal(sha256(bytes),"0bc41382669415093ebe1f8e27d64a769fc8a0d64dd41145c410801f0eca484b");
	const {scope,routes,...head}=JSON.parse(bytes),old=JSON.parse(files["jvm-nested-alias"]);
	assert.equal(scope,"historical-recursive-jvm-installer-control");
	assert.deepEqual({...head,scope: old.scope,routes: routes.map(v=>withoutEvidenceFields(v,"installs"))},old);checkRecursiveJvmInstalls(routes);
	const ledger=JSON.parse(await read(base+"ledger.json")),exact=new Map();
	assert.equal(addJvmRecursiveCells(exact,ledger,n=>files[n]),16);assert.equal(addJvmNestedAliasCells(exact,ledger,n=>files[n]),8);
	return {routes,old,ids: [...exact.keys()]};
}
/**
 * Verify the repaired JVM application results and return distinct positions.
 *
 * @param r - Recorded evidence for the selected release.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export async function repairedRecursiveJvmPositions(r,occupied)
{
	const {routes,old,ids}=await recursiveJvmInstallerControl(),roots=new Set(),uploads=[
		[16645043741,52710888,"sha256:73fd23b37a34c33dc13ad01dcb6891a0fde9c9b29aab83c0d66703352b8427d8"]
		, [16645113312,52968903,"sha256:9ce53234d4ebb905bec316d338cd21d0ff01f2943324343f042c13e22ed01861"]
	];
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.run,r.job,r.attempt,r.log,r.inputs,r.reviewSha],
		[1,"repaired-installed-recursive-jvm",workshopPackageProduct,"f52e24c246538d4bb70c0d1b602bf8166332c32e",49041337721,150848223931,1,"96e34d65973849ed64f87f4a1b534d428b0585ea16d849b79dd957c5f84eeabb",old.inputs,old.reviewSha]);
	checkRecursiveJvmInstalls(r.routes);
	for(const [i,row] of r.routes.entries())
	{
		const config={schemaVersion: 1,modules: ["Structured"],targets: {maven: {name: "org.leanbridge:structured",version: "1.0.0"}},...i?{}:{exports: nativeRecursiveCallableExports,arities: nativeRecursiveCallableArities}};
		checkRecursiveJvmBuilds(row.captures,row,old,config,roots);
		assert.deepEqual([row.upload,row.bytes,row.digest],uploads[i]);
		for(const key of ["route","tree","binding","runtime","model","pom","archive","manifest","receipt","callers","aliases","installs"])
			assert.deepEqual(row[key],routes[i][key],key);
		assert.notEqual(row.comparison,routes[i].comparison);
	}
	assert.equal(roots.size,8);for(const id of ids)assert.ok(!occupied.has(id),id);return ids;
}
/**
 * Authenticate the recursive JVM receipt and identify its installed positions.
 *
 * @param raw - Raw bytes of the installed release receipt.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export async function installedRecursiveJvmInventory(raw,occupied)
{
	assert.equal(sha256(raw),"64d8719c2df7ceaf223c966bf70e343adc6dad88ae338114de0e283a75208825");
	return repairedRecursiveJvmPositions(JSON.parse(raw),occupied);
}
