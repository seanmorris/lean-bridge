/** @file Inspect two fresh compiler-only passes on the repaired product; no installed consumer credit. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,readdir,realpath,stat,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {closeDirectProofErasureMatrix} from "../tests/helpers/direct-proof-erasure-matrix.mjs";
import {proofAuditPath} from "./lib/candidate-proof-refusals.mjs";
import {checkProofControlInputs,inspectProofControl,proofHash,proofProduct} from "./lib/successor-proof-control.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {repairedProofControlPositions} from "./lib/repaired-proof-control.mjs";

const [checkout,prefix,first,second,dest,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);
const cwd=await realpath(checkout),binary=join(await realpath(prefix),"bin/lean"),dirs=await Promise.all([first,second].map(p=>realpath(p)));
assert.notEqual(...dirs);const git=(...args)=>execFileSync("git",args,{cwd,maxBuffer: 32<<20}),blob=p=>git("show",product+":"+p);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const audit=closeDirectProofErasureMatrix(JSON.parse(blob(proofAuditPath)));
const referencePath="docs/evidence/successor-c601940/proof-refusal-control-hosted.json";
const ref=await readFile(new URL("../"+referencePath,import.meta.url)).catch(e=>{
	if(e.code!=="ENOENT")throw e;return execFileSync("git",["show","HEAD:"+referencePath],{cwd: new URL("../",import.meta.url)});
});
assert.equal(sha256(ref),"cf5b154a06734dcd9d1b300de9a7bdba9543b1e514917f2c4ff556c53be9114a");
const previous=JSON.parse(ref),compiler=execFileSync(binary,["--version"],{encoding: "utf8"}).trim(),binarySha256=sha256(await readFile(binary));
assert.deepEqual([previous.product,previous.hosted.run,previous.hosted.attempt,previous.compiler],[proofProduct,48923188734,1,compiler]);
const routes={},inode=new Set(),passes=[];
for(const [i,dir] of dirs.entries())
{
	assert.deepEqual((await readdir(dir)).sort(),["ordinary.json","reviewed.json"]);const pairs={};
	for(const route of ["ordinary","reviewed"])
	{
		const path=join(dir,route+".json"),st=await stat(path);assert.ok(st.isFile()&&st.size<128*1024);
		const key=st.dev+":"+st.ino;assert.ok(!inode.has(key),"A repeated file is not a second compiler invocation");inode.add(key);
		const bytes=await readFile(path),r=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(r));checkProofControlInputs(r,route,blob);
		assert.equal(r.elaboration.leanCompilerSha256,binarySha256);pairs[route]=sha256(bytes);
		if(i===0)routes[route]=r;else assert.deepEqual(r,routes[route],"Independent relocated compiler reports disagree: "+route);
	}
	passes.push(pairs);
}
const positions=inspectProofControl(routes);assert.deepEqual(positions,audit.dispositions.filter(d=>d.disposition==="explicit-refusal").map(d=>d.cell).sort());
const paths=["src","schema","package-lock.json","tests/fixtures/onboarding/direct-proof-erasure"];
const inputs=Object.fromEntries(paths.map(p=>{
	const tree=rev=>git("rev-parse",rev+":"+p).toString().trim();assert.equal(tree(product),tree(proofProduct),p);return [p,tree(product)];
}));
const historical={product: previous.product,run: previous.hosted.run,receipt: sha256(ref),matchingReports: Object.fromEntries(Object.keys(routes).map(k=>[k,proofHash(routes[k])===proofHash(previous.routes[k])]))};
// A compact receipt may reference existing bytes only after both fresh observations match them exactly.
assert.ok(Object.values(historical.matchingReports).every(Boolean),"Changed report: retain its full reviewed contents instead");
const receipt={scope: "two-local-repaired-compiler-controls-no-installed-calls",product,compiler,binarySha256,inputs,historical,passes,positions,installedCalls: 0};
assert.deepEqual(repairedProofControlPositions(receipt,ref),positions);
clean();await writeFile(resolve(dest),canonicalJson(receipt),{flag: "wx"});
console.log("Verified",positions.length,"compiler-only dispositions on the repair; zero installed calls. Earlier hosted report parity:",historical.matchingReports);
