/** @file Authenticate the producer's hosted build windows before reopening either trial. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,readdir,rename,rm,stat,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {assertTrialNames,restoreTrialHandoff} from "./candidate-trial-handoff.mjs";
import {rustPairOrders,rustPairOutput} from "./candidate-rust-pair-inputs.mjs";
import {rustPairRegistry} from "./candidate-rust-pair-archives.mjs";
export const rustPairOrigin={run: 48412390619,job: 148691215833};
/**
 * Check the order of Rust pair producer events.
 *
 * @param events - Ordered events from the hosted job.
 */
export function checkRustPairOrder(events)
{
	const series={},order=[];
	const digest=prefix=>{const xs=events.filter(e=>e.startsWith(prefix));assert.equal(xs.length,1,prefix);
		const d=xs[0].slice(prefix.length);assert.match(d,/^[a-f0-9]{64}$/u);order.push(xs[0]);return d;};
	for(const pass of ["first","second"])
	{
		order.push("Rust pair "+pass+" clean build started");series[pass]={};
		for(const r of ["ordinary","reviewed"])series[pass][r]=digest("Rust pair "+pass+"/"+r+" verified ");
	}
	assert.deepEqual(series.first,series.second);const comparison=digest("Verified installed Rust pair fields ");
	assert.deepEqual(events.filter(e=>order.includes(e)),order);return {series,comparison};
}
export const rustPairSpec={
	verifier: "c2e6fdd4b1c215606a86827692fd6b5445dd834a"
	, workflow: "candidate-rust-pair.yml"
	, tag: "ci/vo1224-rust-pair/"
	, title: "Build both Rust Gauge and Inspector handoffs twice and relocate the public Cargo caller"
	, groups: ["first","second"]
	, checkOrder: checkRustPairOrder
	, steps: [
		"Check out the verifier"
		, "Check out the immutable Rust producer"
		, "Verify inputs and install the pinned Lean and Rust compilers"
		, "Fetch the locked third-party Cargo graph"
		, "Build two disjoint Cargo releases and check both caller orders after relocation"
		, "Retain original crates, receipts and independent consumer observations"]
	, uploads: {crates: ["rust-pair-"+corpusCandidate+"-",160]}};
const absent=p=>assert.rejects(stat(p),{code: "ENOENT"});
/**
 * Reinstall the Rust pair and exercise the original application.
 *
 * @param options - Original Rust client, release identity and installer hooks.
 * @param options.trial - Selected application trial.
 * @param options.route - Ordinary Lean source or reviewed binding route.
 * @param options.release - Release identity from the producer.
 * @param options.source - Source of the downstream client.
 * @param options.inputs - Pinned source files and tool inputs.
 * @param options.install - Install and check the prepared package.
 * @param options.run - Execute and record the requested command.
 * @param options.tools - Tools used to compile or run the client.
 */
export async function reinstallRustPair({trial,route,release,source,inputs,install,run,tools})
{
	assert.ok(["ordinary","reviewed"].includes(route));assert.equal(sha256(source),inputs.clients.rust.sha256);
	const root=await mkdtemp(join(tmpdir(),"lb-rust-pair-independent-"));
	try
	{
		const author=join(root,"input.rs"),home=join(root,"home"),out=join(root,"workshop"),peer=join(root,"inspector"),inventory={};
		await mkdir(home);await writeFile(author,source,{flag: "wx"});
		for(const [r,d] of [[route,out],["peer",peer]])await restoreTrialHandoff("crate",join(trial,"crates"),trial,r,d,inventory);
		assert.equal(Object.keys(inventory).length,3);
		const receipt=d=>readFile(join(d,"package-set-receipt.json")).then(JSON.parse);
		const env={
			HOME: home
			, PATH: process.env.PATH
			, LANG: "C"
			, TMPDIR: root
			, CARGO_HOME: tools.cache
			, LEAN_BRIDGE_CARGO: tools.cargo
			, LEAN_BRIDGE_RUSTC: tools.rustc
			, LEAN_BRIDGE_LEAN_PREFIX: "/unavailable/candidate-lean"
			, CARGO_NET_OFFLINE: "true"
			, CARGO_BUILD_JOBS: "1"};
		const app=await install({root,out,receipt: await receipt(out),peer: {out: peer,receipt: await receipt(peer)},env,source: author});
		await absent(out);await rm(peer,{recursive: true});await rm(author);
		const main=join(app.src,"src/main.rs"),lock=await readFile(join(app.src,"Cargo.lock"));
		assert.equal(sha256(await readFile(main)),inputs.clients.rust.sha256);
		const meta=JSON.parse(await run(app.cargo,["metadata","--locked","--offline","--format-version","1"],app.src,app.ce));
		const graph=rustPairRegistry(lock,meta,release[route],release.peer);
		await writeFile(main,'\nworkshop::bind_objects!(Other{Box=Meter});\nfn wrong(b:&Binding<App>,p:&Pair<Other>){let _=b.flip(p);}\n',{flag: "a"});
		await assert.rejects(run(app.cargo,["check","--locked","--offline","-j1"],app.src,app.ce),e=>/mismatched types/u.test(e.message)&&/Pair<Other>/u.test(e.message));
		assert.deepEqual(await readFile(join(app.src,"Cargo.lock")),lock);
		const env0=await app.isolate();assert.deepEqual(env0,{PATH: "/no-tools",LD_LIBRARY_PATH: "",LEAN_NUM_THREADS: "1",TMPDIR: app.runtime});
		for(const d of [app.src,app.ce.CARGO_TARGET_DIR,app.ce.CARGO_HOME,join(app.temp,"vendor"),out,peer,author])await absent(d);
		const binary=sha256(await readFile(app.bin)),calls=[];
		const invoke=(bin,dir,order)=>run(bin,[order],dir,{...env0,HOME: dir,TMPDIR: dir});
		for(const order of rustPairOrders)
		{const cold=await invoke(app.bin,app.runtime,order);assert.equal(cold,rustPairOutput(order));
			calls.push({order,graph,client: inputs.clients.rust.sha256,cold,wrongOwnerRejected: true});}
		const moved=join(root,"fresh-deployment");await mkdir(moved);const bin=join(moved,"application");
		await rename(app.bin,bin);await rm(app.temp,{recursive: true});await absent(app.runtime);
		assert.deepEqual(await readdir(moved),["application"]);assert.equal(sha256(await readFile(bin)),binary);
		for(const c of calls)
		{c.relocated=await invoke(bin,moved,c.order);assert.equal(c.relocated,c.cold);}
		await assertTrialNames(root,["home","fresh-deployment"]);return {calls,binary};
	}finally
	{await rm(root,{recursive: true});}
}
