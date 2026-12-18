/** @file Reject reused build directories and incomplete Perl ownership installations. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,rm,stat,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkPerlOwnerBuild,perlOwnerReference,sharePerlOwnerRuntime} from "../../scripts/lib/repaired-perl-owned-records.mjs";
import {ownedCheckedRecordNativeSelection as select,ownedCheckedRecordNativeRoutes as routes} from "./owned-checked-record-native-fixture.mjs";
const sum=x=>sha256(canonicalJson(x));
test("Perl ownership refuses reused build directories, partial ABIs and the wrong public record model",async()=>{
	const ref=await perlOwnerReference(),roots=new Set();
	for(const [i,row] of ref.sites.rows.entries())
{
		const {route}=row,archives=ref.build.routes[i].archives,f=select(route,["cpan"]);
		const abis=Object.values(row.clients.perl.xs.images).map(x=>x.abi).sort();
		const c={
			route
			, tree: row.tree
			, model: row.model
			, binding: row.binding
			, native: row.runtime
			, cpan: sha256("cpan")
			, receipt: row.receipt
			, cache: {policy: "off",directory: null}
			, config: sum(f.configuration)
			, review: f.authorRoute==="reviewed"?sum(f.reviewedIr):null
			, packs: {component: {archive: archives[0],abis},runtime: {archive: archives[1],abis}}
			, author: sha256(route+"author")
			, output: sha256(route+"output")};
		const check=(v,r=row,s=new Set())=>checkPerlOwnerBuild(v,r,row,archives,s);
		check(c,row,roots);assert.throws(()=>check(c,row,roots));
		for(const edit of [x=>x.cache.policy="on",x=>x.tree=x.model,x=>x.packs.runtime.abis.pop(),x=>x.receipt=x.binding,x=>x.author=x.output])
{
			const x=structuredClone(c);edit(x);assert.throws(()=>check(x));
}
		const other=structuredClone(row);delete other.clients.perl.matrix[Object.keys(other.clients.perl.matrix)[0]];assert.throws(()=>check(c,other));
}assert.equal(roots.size,8);
});
test("only byte-identical runtime copies may be shared, and each original receipt is restored",async()=>{
	const dir=await mkdtemp(join(tmpdir(),"lb-owner-cpan-test-")),data=Buffer.from("runtime"),a={path: "archives/LeanBridge-Runtime-1.0.tar.gz",sha256: sha256(data),bytes: data.length};
	try
{
		const files=[];for(const r of routes)
{
			const target=join(dir,"evidence",r,"handoff");await mkdir(join(target,"archives"),{recursive: true});
			await writeFile(join(target,"package-set-receipt.json"),canonicalJson({packages: [{role: "runtime",artifacts: [a]}]}));
			files.push(join(target,a.path));await writeFile(files.at(-1),data);
}
		await writeFile(files[1],"changed");await assert.rejects(sharePerlOwnerRuntime(dir,false));
		await writeFile(files[1],data);await sharePerlOwnerRuntime(dir,false);
		for(const p of files.slice(1))await assert.rejects(stat(p),{code: "ENOENT"});
		await sharePerlOwnerRuntime(dir,true);for(const p of files)assert.deepEqual(await readFile(p),data);
}finally
{await rm(dir,{recursive: true});}
});
