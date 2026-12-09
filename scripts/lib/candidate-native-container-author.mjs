/** @file Reconstruct the exact candidate author directory; never infer a List or alias from a caller's name. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {inspectLeanProject} from "../../src/analyze/lean-project.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
export async function checkContainerAuthor(fixture,route,dir,git,helper)
{
	const alias=fixture==="aliases";assert.ok(alias||fixture==="lists");assert.ok(["ordinary-source","reviewed-ir"].includes(route));
	const name=alias?"Aliases":"Lists",base="tests/fixtures/onboarding/"+(alias?"native-aliases":"npm-lists")+"/";
	const h=await helper(alias?"native-alias-fixture":"list-fixture"),review=(alias?h.nativeAliasReviewedIr:h.listReviewedIr)(),signatures=alias?h.nativeAliasSignatures:h.listSignatures;
	const config={schemaVersion:1,modules:[name],targets:Object.fromEntries(["c","cpp"].map(k=>[k,{name:fixture,version:"1.0.0"}])),...route==="ordinary-source"?{exports:signatures.map(s=>s.name)}:{}};
	const scratch=await mkdtemp(join(tmpdir(),"lb-container-author-"));
	try {
		const get=f=>git("show",corpusCandidate+":"+base+f);
		for(const f of ["LICENSE",name+".lean","lean-toolchain","lakefile.toml","package.json"])await writeFile(join(scratch,f),get(f),{flag:"wx"});
		for(const [n,data] of [["lean-bridge.exports.json",config],...route==="reviewed-ir"?[["reviewed.binding-ir.json",review]]:[]]){
			const raw=await readFile(join(dir,n));assert.equal(raw.toString(),canonicalJson(data));await writeFile(join(scratch,n),raw,{flag:"wx"});
		}
		const tree=(await inspectLeanProject(scratch)).sourceTreeSha256,model=JSON.parse(await readFile(join(dir,"model.json")));
		assert.equal(model.sourceIdentity.sourceTreeSha256,tree);assert.deepEqual(model.sourceIdentity.modules.filter(m=>m.module===name).map(m=>m.source.sha256),[sha256(get(name+".lean"))]);
		assert.equal(model.sourceIdentity.reviewedBindingIr?.source??null,route==="reviewed-ir"?canonicalJson(review):null);return tree;
	}finally{await rm(scratch,{recursive:true});}
}
