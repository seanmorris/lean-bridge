/** @file Build the same packet contract into a wheel, gem and crate without crossing author routes. */
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {cp,readFile,writeFile,mkdir} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {containerMemberContract} from "./candidate-native-container-fields.mjs";
import {variantPacketFields} from "./candidate-variant-packet-fields.mjs";
import {recursiveFieldAuthor,recursiveFieldSites} from "./candidate-portable-recursive-field.mjs";

export const portablePacketHosts={python: {target: "pypi",ext: "py",checks: 2},ruby: {target: "rubygems",ext: "rb",checks: 2},rust: {target: "cargo",ext: "rs",checks: 2}};
export const portablePacketRoutes=["ordinary-source","reviewed-ir"];
export const portablePacketPins={
	recursive: {trees: {"ordinary-source": "9dcd9ecbcaf49bf0aa4e1b19d0c208cc9fbabbc6d13f52c3353bf74d7fce0eab","reviewed-ir": "f31b07aa324170db6fb4fefec228dfcc18ecab374e8999201b8e2b5f7ef4a75d"},review: "7e9a6b7e08de56aa8921798e0170af918c341d36d2bf74f293025de6485596c5",author: "e94c408fb1ab578c6aa8849bc2900a845490b3ca54fe99797558ff3f62d2d906",layout: "4ae1e2b1f06c5613554d0ee5e3b320e956b3c211eef4d0c945b1757017bfb00d",output: "envelope-tree:0,12;recovered:0\n"}
	, aliases: {trees: {"ordinary-source": "06c98bc0b6ca385cfc8eb98c59ccc898d7568494f48958f1a27f9173d4aa4961","reviewed-ir": "e3fa1d2bc366305c94bf994f33b4eef1f45840bd0632500ad06421b35929cb57"},review: "0a8f0cfc124a40b08605bcadcdafd82e913574fac03d3512c7ab7f0b0c9ac964",author: "d3188a920993c5caa7982006b8d8aa1429bd350810b09bc4df874c41b59f51bd",output: "alias-count:1,4294967295,0;recovered:42\n"}
	, variants: {trees: {"ordinary-source": "7213a29923ccd6b68e508e42c3e1b5610c5abf47979b9d0cbacfd7de1a0d0ced","reviewed-ir": "f2217a8e5cda9a985688d33f9f4f4b225db84c87edf22956784783703b596e73"},review: "7fac2d65bdfe63c20af47ff6e5007b7a9444cdee0745fcfae78549786365014f",author: "d0fec631ef56f139bd783613bc3579c6a001d96e7f42bd2ea49753c25a64485d",output: "packet-events:0,1,3;current:4294967295;recovered:42\n"}
};
/**
 * Identify Packet fields and their public member operations.
 *
 * @param suite - Selected application or signature suite.
 * @param ir - Public binding IR for this author route.
 */
export const packetMemberSites=(suite,ir)=>{
	if(suite==="recursive")return recursiveFieldSites(ir);
	assert.ok(["aliases","variants"].includes(suite));return suite==="aliases"?[containerMemberContract(ir,"aliases")]:variantPacketFields(ir);
};

/**
 * Stage the original flat Packet author project.
 *
 * @param cwd - Working directory of the source checkout.
 * @param suite - Selected application or signature suite.
 * @param load - Load a helper from the immutable product checkout.
 * @param frozen - Original project inputs from the candidate revision.
 * @param git - Read source material from the selected Git revision.
 * @param targets - Package targets selected for this project.
 * @param product - Immutable product revision under test.
 */
async function flatPacketAuthor(cwd,suite,load,frozen,git,targets,product)
{
	assert.ok(["aliases","variants"].includes(suite));const alias=suite==="aliases",ns=alias?"Aliases":"Variants",short=alias?"Alias":"Variant";
	const fixture="tests/fixtures/onboarding/native-"+suite,base="tests/fixtures/"+(alias?"alias":"variant")+"-consumers/";
	const files=git("ls-tree","-r","--name-only",product,"--",fixture).toString().trimEnd().split("\n");
	for(const p of files)await frozen(p);
	const wrapper="Ruby"+ns,wrapped=await frozen(base+wrapper+".lean"),extra=alias?null:await frozen(base+"Extra.lean");
	const modules=alias?[ns,wrapper]:[ns,ns+".Extra",wrapper];
	for(const h of Object.keys(portablePacketHosts))await frozen("tests/"+h+"-"+suite+".test.mjs");
	const helper="tests/helpers/ruby-"+short.toLowerCase()+"-fixture.mjs";await frozen(helper);
	const api=await load(helper),review=api["ruby"+short+"ReviewedIr"](),exports=api["ruby"+short+"Signatures"].map(x=>x.name);
	assert.equal(exports.length,alias?31:14);assert.ok(exports.includes(ns+".inspect_scalars")&&!exports.includes(ns+".inspect"));
	const sites=packetMemberSites(suite,review);assert.deepEqual(sites.map(s=>s.member),alias?["count"]:["current","events"]);
	/**
	 * Stage the Packet project with source exports or reviewed binding IR.
	 *
	 * @param root - Destination project directory.
	 * @param route - Authoring route to exercise.
	 */
	async function configure(root,route)
	{
		assert.ok(portablePacketRoutes.includes(route));const reviewed=route==="reviewed-ir";
		await cp(join(cwd,fixture),root,{recursive: true,errorOnExist: true,force: false});
		await writeFile(join(root,wrapper+".lean"),wrapped,{flag: "wx"});
		if(extra)
		{await mkdir(join(root,ns),{recursive: true});await writeFile(join(root,ns,"Extra.lean"),extra,{flag: "wx"});}
		const lake=join(root,"lakefile.toml");await writeFile(lake,(await readFile(lake,"utf8"))+"\n[[lean_lib]]\nname = \""+wrapper+"\"\n");
		const cfg={schemaVersion: 1,modules,targets,...reviewed?{}:{exports}};
		await writeFile(join(root,"lean-bridge.exports.json"),canonicalJson(cfg),{flag: "wx"});
		if(reviewed)await writeFile(join(root,"reviewed.binding-ir.json"),canonicalJson(review),{flag: "wx"});
		return cfg;
	}
	return {review,exports,sites,modules,configure};
}

/**
 * Load the selected Packet sources and tools from the frozen release.
 *
 * @param cwd - Working directory of the source checkout.
 * @param suite - Selected application or signature suite.
 * @param product - Immutable product revision under test.
 */
export async function portablePacketInputs(cwd,suite,product=corpusCandidate)
{
	assert.ok(Object.hasOwn(portablePacketPins,suite));
	assert.ok(product===corpusCandidate||product===workshopPackageProduct);
	const git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)).href),sources={};
	assert.equal(git("rev-parse","HEAD").toString().trim(),product);
	assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	/**
	 * Check the working copy against the product commit and record the input digest.
	 *
	 * @param p - Repository-relative source path.
	 */
	async function frozen(p)
	{
		const b=git("show",product+":"+p);assert.deepEqual(await readFile(join(cwd,p)),b);sources[p]=sha256(b);return b;
	}
	const targets=Object.fromEntries(Object.values(portablePacketHosts).map(({target})=>[target,{name: suite+"-api",version: "1.0.0"}]));
	const {review,exports,sites,modules,configure}=suite==="recursive"?await recursiveFieldAuthor(load,frozen,targets):await flatPacketAuthor(cwd,suite,load,frozen,git,targets,product);
	const pins=portablePacketPins[suite];assert.equal(sha256(canonicalJson(sources)),pins.author);assert.equal(sha256(canonicalJson(review)),pins.review);
	const client={},bounds={};
	for(const [host,{ext}] of Object.entries(portablePacketHosts))
	{
		const text=await readFile(new URL("../../tests/fixtures/candidate-portable-packets/"+suite+"."+ext,import.meta.url),"utf8");assert.equal(text.split("__EDGE__").length,2);
		client[host]=Buffer.from(text.replace("__EDGE__",host==="python"?"False":"false"));bounds[host]=Buffer.from(text.replace("__EDGE__",host==="python"?"True":"true"));
		sources["verifier:"+suite+"."+ext]=sha256(text);
		const title=host[0].toUpperCase()+host.slice(1);
		if(suite==="recursive")
		{
			const backend=await load("src/backends/"+host+"/copied-graph-package.mjs");
			assert.equal(backend["compileCopied"+title+"GraphPackageModel"](review).layoutSha256,pins.layout);
		}else
		{
			const backend=await load("src/backends/"+host+"/generate.mjs");assert.ok(backend["compile"+title+"PackageModel"](review).copied);
		}
	}
	const invalid=await readFile(new URL("../../tests/fixtures/candidate-portable-packets/"+suite+"-invalid.rs",import.meta.url));sources["verifier:"+suite+"-invalid.rs"]=sha256(invalid);
	return {load,sources,review,exports,targets,modules,sites,configure,client,bounds,invalid};
}

/**
 * Check the failed Packet operations against their compiler diagnostics.
 *
 * @param suite - Selected application or signature suite.
 * @param source - Original source or archive input.
 * @param messages - Compiler diagnostics from the negative client.
 */
export function packetRejections(suite,source,messages)
{
	const lines=source.toString().trimEnd().split("\n"),expected=lines.flatMap((line,i)=>line.includes("// reject:")?[i+1]:[]);
	assert.deepEqual(expected,[3,4]);assert.equal(messages.length,2);
	const fields={aliases: ["count","count"],variants: ["current","events"],recursive: ["tree","tree"]}[suite];assert.ok(fields);
	const sites=messages.map(e=>{
		assert.deepEqual([e.code,e.level,e.message],["E0308","error","mismatched types"]);assert.equal(e.primary.length,1);
		const [s]=e.primary;assert.equal(s.file_name,"src/bin/invalid_packet.rs");assert.equal(s.line_start,s.line_end);assert.equal(s.text[0].text,lines[s.line_start-1]);return s.line_start;
	}).sort((a,b)=>a-b);
	assert.deepEqual(sites,expected);sites.forEach((line,i)=>assert.ok(lines[line-1].trim().startsWith("packet."+fields[i]+" = ")));
	return sites;
}
/**
 * Compile the invalid Rust Packet caller against the resolved release.
 *
 * @param root - Root directory for this isolated replay.
 * @param env - Isolated environment for the downstream build.
 * @param clean - Environment used for the clean consumer run.
 * @param suite - Selected application or signature suite.
 * @param source - Original source or archive input.
 * @param resolverEnvironment - Environment for the offline package resolver.
 */
export async function rejectRustPacket(root,env,clean,suite,source,resolverEnvironment)
{
	await writeFile(join(root,"src/bin/invalid_packet.rs"),source,{flag: "wx"});
	const environment=resolverEnvironment??{...clean,PATH: "/usr/bin:/bin",RUSTC: env.LEAN_BRIDGE_RUSTC,CARGO_HOME: join(root,"cargo-home"),CARGO_NET_OFFLINE: "true",CARGO_BUILD_JOBS: "1"};
	assert.deepEqual([environment.RUSTC,environment.CARGO_NET_OFFLINE,environment.CARGO_BUILD_JOBS],[env.LEAN_BRIDGE_RUSTC,"true","1"]);
	const p=spawnSync(env.LEAN_BRIDGE_CARGO,["check","--offline","--locked","--bin","invalid_packet","--message-format=json"],{
		cwd: root
		, encoding: "utf8"
		, timeout: 120000
		, maxBuffer: 4<<20
		, env: environment});
	if(p.error)throw p.error;assert.equal(p.signal,null);assert.equal(p.status,101,p.stdout+p.stderr);
	const errors=p.stdout.trimEnd().split("\n").map(s=>JSON.parse(s)).filter(m=>m.reason==="compiler-message"&&m.message.level==="error").map(({message: e})=>({code: e.code?.code,level: e.level,message: e.message,primary: e.spans.filter(s=>s.is_primary)}));
	return {source: sha256(source),exit: p.status,sites: packetRejections(suite,source,errors),errors};
}
