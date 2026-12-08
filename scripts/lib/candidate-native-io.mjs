/** @file Validate installed Journal and Workshop consumers without conflating IO, application errors and terminal faults. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { hashBindingIr } from "../../src/binding-ir/canonical.mjs";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { checkCorpusTap } from "./candidate-npm-corpus.mjs";

export const nativeIoSuites={"journal-c": "c","journal-cpp": "cpp","journal-python311": "pypi","journal-python312": "pypi","journal-rust": "cargo","workshop-c": "c","workshop-cpp": "cpp"};
const profiles={c: "c",cpp: "cpp",pypi: "python",cargo: "rust"},ext={c: "c",cpp: "cpp",pypi: "py",cargo: "rs"};
const names={c: "journal",cpp: "journal-cpp",cargo: "journal-rs",pypi: "lean-journal"};
/**
 * List the original handoffs required for the selected producer.
 *
 * @param suite - Hosted selection.
 */
export const ioRoutes=suite=>suite.startsWith("workshop-") ? ["ordinary","peer","reviewed"] : ["ordinary","reviewed"];
/**
 * Match only the original installed Workshop test's terminal TAP.
 *
 * @param host - C or C++.
 * @param phase - Fresh build or a retained-archive replay.
 */
export const workshopTitle=(host,phase)=>(host==="c" ? "C" : "C++")+(phase==="build" ? " offline CLI publishes ordinary and reviewed packages sharing one owner" : " retained host archives replay without Lean");
const hash=s=>assert.match(s,/^[0-9a-f]{64}$/u);

/**
 * Require the generated Python extension wheel, not the common runtime, to match the selected ABI.
 *
 * @param suite - Python producer selection.
 * @param path - Archive path in the component's receipt.
 */
export function checkJournalWheel(suite,path)
{
	assert.ok(["journal-python311","journal-python312"].includes(suite));const abi=suite.slice(-3);
	assert.equal(path,"archives/lean_journal-1.0.0-cp"+abi+"-cp"+abi+"-linux_x86_64.whl");
}

/**
 * Bind the observed owner, linker and load order to independent package identities.
 *
 * @param observations - Original ordinary and reviewed consumer reports.
 * @param out - Verified receipt facts for both Workshop releases and Peer.
 * @param target - C or C++.
 * @param source - Exact public program digest.
 */
export function checkWorkshopPolicy(observations,out,target,source)
{
	assert.ok(["c","cpp"].includes(target));
	const label=target==="cpp" ? "error policy: sole owner 23->42; nested calls 1; destructions 4" : "error policy: sole owner 23->42; nested calls 1,1; destructions 3";
	assert.deepEqual(Object.keys(observations).sort(),["ordinary","reviewed"]);
	for(const route of ["ordinary","reviewed"])
	{
		const o=observations[route];assert.deepEqual([o.route,o.consumerSha256],[route,source]);
		assert.deepEqual(o.releases,out.filter(r=>r.route===route || r.route==="peer").map(r=>({route: r.route,archive: r.artifacts[0].sha256,receipt: r.receipt,interface: r.binding,reviewedSourceSha256: r.review})));
		assert.deepEqual(o.executions,[["workshop","peer"],["peer","workshop"]].flatMap(linkOrder=>["pkg-config","CMake"].map(linker=>({linker,linkOrder,observation: label}))));
		assert.deepEqual(Object.keys(o).sort(),["consumerSha256","executions","releases","route"]);
	}
}

/**
 * Match the observed public Journal result to its authenticated source route and archives.
 *
 * @param o - Original installed result.
 * @param row - Facts independently read from the package.
 * @param target - Target ecosystem.
 * @param source - Original caller identity.
 */
export function checkJournalObservation(o,row,target,source)
{
	assert.deepEqual([o.target,o.route,o.consumerSha256,o.receiptSha256,o.bindingIrSha256,o.sourceTreeSha256,o.profile,o.archives],[target,row.route,source,row.receipt,row.binding,row.sourceTree,row.profile,row.artifacts]);
	hash(o.compilerSha256);hash(o.extractorSha256);
	assert.deepEqual(o.installed,({cpp: {publicSupport: "sync_v1",taskHeaders: false,dispatcher: false},cargo: {callType: "CallError",channelDriver: false,runtimeFeatures: [],runtimeDependencies: [],asyncReactor: false}})[target]);
}

/**
 * Check original observed executions against the retained handoffs, not the runner's exit code alone.
 *
 * @param folder - One clean pass.
 * @param suite - Producer selection.
 * @param original - Read an immutable file from the candidate.
 * @param first - First pass when only its byte-identical archives were retained.
 */
export async function checkNativeIoPass(folder,suite,original,first)
{
	assert.ok(Object.hasOwn(nativeIoSuites,suite));const target=nativeIoSuites[suite],workshop=suite.startsWith("workshop-"),routes=ioRoutes(suite),out=[];
	const get=async p=>JSON.parse(await readFile(join(folder,p))),client="tests/fixtures/"+(workshop ? "c-host-members" : "native-sync-io-clients")+"/consumer."+ext[target];
	const source=sha256(original(client)),observations=await get("observations.json");let ordinary;
	if(workshop) for(const phase of ["build","replay"]) checkCorpusTap(await readFile(join(folder,phase+".tap"),"utf8"),workshopTitle(target,phase));
	else assert.deepEqual(observations.map(o=>[o.target,o.route,o.consumerSha256]),routes.map(r=>[target,r,source]));
	for(const route of routes)
	{
		const dir=join(folder,"handoffs",route),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json"),artifactRoot: first ? join(first,"handoffs",route) : dir});
		const irBytes=await readFile(join(dir,"binding-ir.json")),ir=JSON.parse(irBytes),ev=JSON.parse(await readFile(join(dir,"host-export-evidence.json")));
		if(route==="ordinary") ordinary=irBytes;assert.equal(ev.reviewedSourceSha256,route==="reviewed" ? sha256(ordinary) : null);
		if(route==="reviewed") assert.deepEqual(irBytes,ordinary);
		const pkg=receipt.packages.filter(p=>p.role==="component");assert.equal(pkg.length,1);const [component]=pkg;
		const profile="native-"+profiles[target]+(workshop ? "-host-v1" : "-io-v1"),binding=hashBindingIr(ir);
		assert.deepEqual(result.profiles,[profile]);assert.equal(receipt.profiles[0].bindingIrSha256,binding);assert.equal(receipt.profiles[0].runtimeIdentity,component.runtimeIdentity);
		assert.equal(ev.sourceTreeSha256,receipt.source.treeSha256);assert.deepEqual([component.target,component.name,component.version,component.profile],[target,workshop ? route==="peer" ? "peer" : "workshop" : names[target],"1.0.0",profile]);
		assert.deepEqual(receipt.packages.map(p=>p.role).sort(),["cargo","pypi"].includes(target) ? ["component","runtime"] : ["component"]);
		const artifacts=receipt.packages.flatMap(p=>p.artifacts);if(target==="pypi") checkJournalWheel(suite,component.artifacts[0].path);
		const row={route,receipt: result.receiptSha256,sourceTree: receipt.source.treeSha256,binding,runtime: component.runtimeIdentity,artifacts,profile,review: ev.reviewedSourceSha256};
		if(!workshop)
		{
			const o=observations.find(v=>v.route===route);checkJournalObservation(o,row,target,source);
			assert.deepEqual([ev.selection.synchronousIO,ev.selection.taskExports,ev.selection.asyncIterators],[true,[],[]]);
			const by=Object.fromEntries(ir.declarations.map(d=>[d.name,d]));assert.deepEqual(Object.keys(by).sort(),["bump","choose","count","echo","read","store"]);
			for(const d of ir.declarations)
			{assert.equal(d.resultMode,"value");assert.ok(!d.effects.includes("async"));}
			assert.deepEqual(by.read.failure.errors,["error:IO.Error"]);assert.deepEqual(by.choose.failure.errors,["error:EIO.Journal.choose"]);assert.deepEqual(ir.errors.find(e=>e.id===by.choose.failure.errors[0]).payload,by.choose.result.type);
			row.executed=sha256(canonicalJson(o));
		}
		out.push(row);
	}
	if(workshop) checkWorkshopPolicy(observations,out,target,source);
	return {suite,target,source,routes: out,observations: sha256(canonicalJson(observations))};
}
