/** The independently specified protocol is shared by native Dials packages, not by asynchronous streams. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
const base="tests/fixtures/native-immediate-cursor/",projectFiles=["Dials.lean","lakefile.toml","lean-toolchain"];
const protocols=[["sequence","next","BaseIO"],["checked","checkedNext","EIO"],["units","nextUnit","IO"]]
	.map(([factory,next,effect])=>({protocol:{open:"Dials."+factory,next:"Dials."+next,close:"Dials.finish"},effect}));
export const dialsRoutes=["ordinary-source","reviewed-ir"];
export function checkDialsProtocols(observed){assert.deepEqual(observed,protocols);}
export const dialsOrdinaryRubyTree="a87cecf8fae6d24dff2f17cd1ff2f1d984dce9eff8a45f82795443f9caf70298";
export function dialsSites(ir){
	assert.equal(ir.schemaVersion,3);
	const byName=new Map(ir.declarations.map(d=>[d.source.declaration,d]));
	assert.equal(ir.declarations.length,4);assert.deepEqual([...byName.keys()].sort(),["Dials.checked","Dials.counts","Dials.sequence","Dials.units"]);
	assert.ok(byName.get("Dials.counts").resultMode!=="iterator");
	for(const {protocol:p,effect} of protocols){
		const d=byName.get(p.open),x=d.source.extensions;
		assert.deepEqual([d.id,d.resultMode,d.source.producer,d.effects.includes("async")],["lean:"+p.open,"iterator","lean",false]);
		assert.deepEqual(x["lean-bridge.dev/pull-protocol"],p);assert.equal(x["lean-bridge.dev/pull-effect"],effect);
		assert.deepEqual(x["lean-bridge.dev/native-effects-v1"],{close:["capability:native.filesystem"]});
	}
	const error="error:Step.Dials.checked";assert.ok(byName.get("Dials.checked").failure.errors.includes(error)&&ir.errors.some(e=>e.id===error));
	return protocols;
}
export const rubyCursorBoundary={snapshots:[0,10000,10101,10101],first:0,factory:["Dials.checked","factory"],step:["Dials.checkedNext","step"],
	units:[true,true],first_unit:true,io:["Dials.nextUnit","unit step"],recovered:[0,1],state:"closed"};
export async function dialsInputs(cwd,target="rubygems"){
	const targets={rubygems:["ruby","rb","ruby-sync-package","dials"],cargo:["rust","rs","rust-task-package","dials"],"php-native":["php","php","php-io-package","example/dials"]};
	assert.ok(Object.hasOwn(targets,target));const [language,ext,producer,name]=targets[target];
	assert.equal(await realpath(process.cwd()),await realpath(cwd));
	const git=(...args)=>execFileSync("git",args,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);
	assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const sources={},read=async p=>{const b=await readFile(join(cwd,p));assert.deepEqual(b,git("show","HEAD:"+p));sources[p]=sha256(b);return b;};
	const files={};for(const n of projectFiles)files[n]=await read(base+n);
	const config=JSON.parse(await read(base+"lean-bridge.exports.json")),client=await read(base+"consumer."+ext);
	for(const p of ["tests/helpers/native-immediate-cursor.mjs","tests/helpers/native-effect-consumers.mjs","tests/helpers/package-set.mjs","src/build/canonical-build.mjs","src/release/package-set-receipt.mjs","src/release/"+producer+".mjs","package-lock.json"])await read(p);
	if(target==="cargo")await read("tests/helpers/rust-task-install.mjs");
	if(target==="php-native")for(const p of ["tests/helpers/php-io-install.mjs","tests/helpers/brick-math.mjs"])await read(p);
	assert.deepEqual(config.iterators,protocols.map(v=>v.protocol));assert.deepEqual(config.nativeEffects,["filesystem"]);
	assert.deepEqual(config.exports,["Dials.sequence","Dials.checked","Dials.units","Dials.counts"]);
	const file=language+"-immediate/observations."+ext;
	const boundary=await readFile(new URL("../../tests/fixtures/candidate-"+file,import.meta.url));sources["verifier:"+file.split("/")[1]]=sha256(boundary);
	return {sources,client,boundary,load:p=>import(pathToFileURL(join(cwd,p))),async configure(root,route,review){
		assert.ok(dialsRoutes.includes(route));const cfg={...config,targets:{[target]:{name,version:"1.0.0"}}};
		await mkdir(root);for(const [name,b] of Object.entries(files))await writeFile(join(root,name),b,{flag:"wx"});
		if(route==="reviewed-ir"){dialsSites(review);delete cfg.exports;await writeFile(join(root,"dials.binding-ir.json"),canonicalJson(review),{flag:"wx"});}
		else assert.equal(review,undefined);
		await writeFile(join(root,"lean-bridge.exports.json"),canonicalJson(cfg),{flag:"wx"});return cfg;
	}};
}
