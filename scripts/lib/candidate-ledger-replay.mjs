/** @file Read the exact two-by-two archived releases and independently reinstall both author routes. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {fiveProducers} from "./candidate-five-origin.mjs";
import {checkLedgerHosts,ledgerArchive} from "./candidate-ledger-contract.mjs";
import {runLedgerConsumers} from "./candidate-ledger-consumers.mjs";
import {prepareLedgerAuthor} from "./candidate-npm-ledger-author.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

const {verifier}=fiveProducers["npm-ledger"];
const inputs=["tests/fixtures/php-wasm-sync-io/Ledger.lean","tests/fixtures/ruby-sync-io/RubyIO.lean","tests/helpers/javascript-wasm-io-calls.mjs","tests/fixtures/javascript-ledger/consumer.mts","tests/fixtures/javascript-ledger/react.mjs","tests/fixtures/javascript-ledger/worker.mjs"];
/**
 * Check the compiler's source and configuration records against the reconstructed author,
 * not merely against another receipt taken from the same upload.
 *
 * @param meta - Compiler metadata inside the component package.
 * @param author - SHA-256 of the actual reconstructed inputs, keyed by relative filename.
 */
export function checkLedgerCompiler(meta,author)
{
	assert.equal(meta.configurationSha256,author["lean-bridge.exports.json"]);
	assert.equal(meta.reviewedSourceSha256,author["ledger.binding-ir.json"]??null);
	assert.deepEqual([meta.metadata.leanVersion,meta.selection.synchronousIO,meta.selection.exportModules],["4.32.2",true,["Ledger","RubyIO"]]);
	assert.deepEqual(meta.interfaces.map(i=>i.module),["Ledger","RubyIO"]);
	for(const i of meta.interfaces)
	{
		assert.equal(i.sourceSha256,author[i.module+".lean"]);
		for(const k of ["oleanSha256","cSha256","interfaceSha256"]) assert.match(i[k],/^[a-f0-9]{64}$/u);
	}
}
/**
 * Require the terminal log to show both builds per route and the three real browser engines.
 *
 * @param events - Timestamp-stripped job log.
 * @param digest - Digest of the original comparison.json.
 */
export function checkLedgerSchedule(events,digest)
{
	const allowed=/^(?:ordinary|reviewed)(?: (?:first|second): compile Ledger|: source-free installed clients)$|^(?:chromium|firefox|webkit): verified Ledger in a page, mounted React and dedicated worker$|^verified Ledger comparison: [a-f0-9]{64}$/u;
	const expected=["ordinary","reviewed"].flatMap(route=>[route+" first: compile Ledger",route+" second: compile Ledger",route+": source-free installed clients",...["chromium","firefox","webkit"].map(e=>e+": verified Ledger in a page, mounted React and dedicated worker")]);
	assert.deepEqual(events.filter(s=>allowed.test(s)),[...expected,"verified Ledger comparison: "+digest]);
}

/**
 * Bind consumer sources, archive contents, local observations and hosted realms to the exact original builds.
 *
 * @param cwd - Clean immutable candidate checkout.
 * @param root - Bounded extraction of the authenticated Actions upload.
 * @param comparison - Comparison read from that upload.
 */
export async function replayLedgerPackages(cwd,root,comparison)
{
	const load=p=>import(pathToFileURL(join(cwd,p)).href),git=(...args)=>execFileSync("git",args,{cwd});
	const {nativeArtifactPaths}=await load("src/build/native-artifacts.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
	assert.deepEqual([comparison.candidate,comparison.verifier],[corpusCandidate,verifier]);
	const digests=Object.fromEntries(inputs.map(p=>[p,sha256(git("show",corpusCandidate+":"+p))]));
	assert.deepEqual(comparison.inputs,digests);assert.deepEqual(Object.keys(comparison.routes).sort(),["ordinary","reviewed"]);
	const rows=[],files=["comparison.json"];
	for(const route of ["ordinary","reviewed"])
	{
		const row=comparison.routes[route],dir=join(root,route),scratch=await mkdtemp(join(tmpdir(),"lb-ledger-replay-"));
		try
		{
			const project=join(scratch,"project");await prepareLedgerAuthor(cwd,project,route,inspectLeanProject);
			const author=Object.fromEntries(await Promise.all((await nativeArtifactPaths(project)).map(async p=>[p,sha256(await readFile(join(project,p)))])));
			const builds=[],compilers=[];
			for(const pass of ["first","second"])
			{
				const set=join(dir,pass),facts=await ledgerArchive(set,route);builds.push(facts);
				for(const n of ["package-set-receipt.json","package-set-receipt.json.sha256",facts.component.path,facts.runtime.path]) files.push(route+"/"+pass+"/"+n);
				const pkg=readClosedPackageTarGz(await readFile(join(set,facts.component.path)),{root: "package",maxInput: 16<<20,maxBytes: 64<<20});
				const meta=pkg.get("metadata/compiler.json");checkLedgerCompiler(JSON.parse(meta),author);compilers.push(sha256(meta));
			}
			assert.deepEqual(builds[0],builds[1]);assert.deepEqual(builds,row.builds);assert.equal(compilers[0],compilers[1]);const facts=builds[0];
			const consumers=row.consumers;files.push(route+"/consumers.json");
			assert.equal(await readFile(join(dir,"consumers.json"),"utf8"),canonicalJson(consumers));checkLedgerHosts(consumers,facts,digests);
			await rm(project,{recursive: true});const work=join(scratch,"client");await mkdir(work);
			const local=await runLedgerConsumers({cwd,work,set: join(dir,"first"),facts,nodeOnly: true});
			assert.deepEqual(local.sources,consumers.sources);
			assert.equal(local.host.nodeVersion,process.version);assert.deepEqual({...local.host,nodeVersion: consumers.host.nodeVersion},consumers.host);
			rows.push({route,facts,author,compiler: compilers[0],consumers,local});
		}
		finally
		{await rm(scratch,{recursive: true});}
	}
	assert.deepEqual((await nativeArtifactPaths(root)).sort(),files.sort(),"unexpected or missing original archive member");
	const [a,b]=rows.map(x=>x.facts);assert.notEqual(a.component.sha256,b.component.sha256);assert.notEqual(a.receipt,b.receipt);assert.deepEqual(a.runtime,b.runtime);
	return {inputs: digests,rows};
}
