/** @file Repeat the public PHP programs with a stock, offline Composer install in an isolated application. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {execFileSync} from "node:child_process";
import {copyFile,mkdtemp,open,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {brickMathRepository} from "../../tests/helpers/brick-math.mjs";
import {composerSignatures} from "./candidate-composer-signatures.mjs";

/**
 * Normalize only the original temporary installation root; preserve all public results and loaded file digests.
 *
 * @param observation - Original captured public caller output.
 * @param pkg - Public component name from the verified Composer handoff.
 */
export function normalizeComposerObservation(observation,pkg)
{
	const o=structuredClone(observation),suffix="/php-native/relocated/vendor/"+pkg+"/";
	const relative=p=>{assert.ok(p.startsWith("/")&&p.split(suffix).length===2,p);return p.split(suffix)[1];};
	if(o.api)
	{assert.equal(relative(o.api),"src/Api.php");o.api="src/Api.php";}
	if(o.libraries)o.libraries=Object.fromEntries(Object.entries(o.libraries).map(([p,h])=>[relative(p),h]));
	return o;
}
/**
 * Read the two archive-specific caller results before and after moving the clean project. Only files
 * named below enter the container; the Lean checkout, compiler, network and host libraries do not.
 *
 * @param row - Independently authenticated release identities for one route.
 * @param archive - Original component ZIP.
 * @param clients - Unmodified request and callers reconstructed from product sources.
 * @param original - Original PHP and Composer observations for this same route.
 * @param application - Select a fixed public client with text output rather than a JSON corpus client.
 */
export async function reinstallComposer(row,archive,clients,original,application=null)
{
	const dir=await mkdtemp(join(tmpdir(),"lb-stock-composer-")),image=process.env.LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE;
	const pkg=original.packageReceipt.name,version=original.packageReceipt.version;
	try
	{
		const recipes={
			fin: ["lean-bridge/reviewedcallbacks","callback-fin-remaining-ok:19"]
			, "envelope-original": ["lean-bridge/recursive",original.stdout?.trimEnd()]
			, "envelope-boundary": ["lean-bridge/recursive","envelope/empty=0\nenvelope/nested=12\nenvelope/cycle=rejected\nenvelope/recovered=0"]
			, subtype: ["lean-bridge/callbacksubtypes","callback-subtype-remaining-ok:14"]
			, "direct-subtype-original": ["example/structuralsubtypes",JSON.stringify({checks: 4119,rejections: 1042,snapshotControls: 6})]
			, "direct-fin-original": ["lean-bridge-fixtures/native-fin","php-fin-ok:2028"]
			, "direct-fin-boundary": ["lean-bridge-fixtures/native-fin","direct-fin: 7 0 1180591620717411303423 slot:14"]
			, "proof-original": ["example/directprooferasure","direct-proof-php:1005"]
			, "proof-boundary": ["example/directprooferasure","proof-boundary:0,2147483647,4294967295;proofs:2;range:2;recovered:42"]
			, "option-fin-valid": ["lean-bridge/finreplies","option-fin-valid:8"]
			, "option-fin-bounds": ["lean-bridge/finreplies","option-fin-bounds:6-refused:6-recovered:continuation-suppressed"]
			, "direct-subtype-boundary": ["example/structuralsubtypes",String((1n<<130n)+7n)+"\ncheckedPositive rejected zero\n1"]
			, "owned-full": ["leanbridge/owned-checked-records","owned-checked-record-php-native:180"]
			, "owned-result-only": ["leanbridge/owned-checked-records-result-only","owned-checked-record-result-only-php-native:4"]};
		for(const [suite,s] of Object.entries(composerSignatures))for(const caller of ["original","boundary"])
		{
			assert.ok(s[caller].endsWith("\n"));recipes["signature-"+suite+"-"+caller]=["example/"+s.package,s[caller].slice(0,-1)];
		}
		if(application!==null)
		{assert.ok(Object.hasOwn(recipes,application));assert.equal(pkg,recipes[application][0]);}
		const brick=(await brickMathRepository(dir)).package;
		await copyFile(join(dir,"brick-math-1.0.0.zip"),join(dir,"brick.zip"));delete brick.dist;
		assert.equal(sha256(await readFile(archive)),row.archive.sha256);await copyFile(archive,join(dir,"component.zip"));
		const input={name: pkg,version,archive: row.archive.sha256,inner: row.facts.inner,brick,brickSha256: sha256(await readFile(join(dir,"brick.zip"))),...application?{application}:{}};
		await writeFile(join(dir,"input.json"),canonicalJson(input));
		for(const mode of ["weak","strict"])
		{assert.equal(sha256(clients.callers[mode]),row.facts.sources[mode]);await writeFile(join(dir,mode+".php"),clients.callers[mode]);}
		if(!application)
		{assert.equal(sha256(clients.request),row.facts.request);await writeFile(join(dir,"request.json"),clients.request);}
		const checked=await runStockComposer(dir,["component.zip","brick.zip","weak.php","strict.php",...application?[]:["request.json"]],image);assert.equal(checked.php,original.version);
		for(const h of [checked.phpSha256,checked.composerSha256])assert.match(h,/^[a-f0-9]{64}$/u);
		assert.deepEqual(checked.direct,{[pkg]: version});assert.deepEqual(checked.resolved,{[pkg]: version,"brick/math": "1.0.0"});
		if(application)
		{
			const expected={stdout: recipes[application][1]+"\n",api: row.facts.api,component: row.facts.component},modes={strict: expected,weak: expected};
			assert.deepEqual(checked.observations,{installed: modes,relocated: modes});return checked;
		}
		const expected=Object.fromEntries(original.executions.map(({mode,observation})=>[mode,normalizeComposerObservation(observation,pkg)]));
		assert.deepEqual(Object.keys(expected).sort(),["strict","weak"]);assert.deepEqual(checked.observations,{installed: expected,relocated: expected});
		return {...checked,observations: Object.fromEntries(Object.entries(checked.observations).map(([phase,calls])=>[phase,Object.fromEntries(Object.entries(calls).map(([mode,o])=>[mode,{checks: o.checks,publicResult: sha256(canonicalJson(o)),libraries: o.native_libraries??o.libraries}]))]))};
	}
	finally
	{await rm(dir,{recursive: true});}
}
/**
 * Stage only the named archives and downstream client files, never the producer checkout.
 *
 * @param dir - Working directory for the selected host.
 * @param files - Files supplied to the downstream application.
 * @param image - Pinned container image for the client.
 */
export async function runStockComposer(dir,files,image)
{
	await copyFile(new URL("../reinstall-composer.php",import.meta.url),join(dir,"worker.php"));let raw;
	const env={cwd: dir,encoding: "utf8",timeout: 300000,maxBuffer: 4<<20};
	if(image)
	{
		assert.match(image,/^sha256:[a-f0-9]{64}$/u);
		execFileSync("tar",["-cf","payload.tar",...files,"input.json","worker.php"],env);
		const fd=await open(join(dir,"payload.tar"));
		try
		{
			const cpu=process.env.LEAN_BRIDGE_REPLAY_CPU;
			if(cpu!==undefined)assert.match(cpu,/^\d+$/u);
			raw=runCleanStockApplication("docker",["run","--rm","--pull=never","-i","--network=none","--read-only","--cpus=1","--cpu-shares=64",...cpu?["--cpuset-cpus="+cpu]:[],"--memory=1536m","--tmpfs","/tmp:rw,exec,size=768m","--workdir","/tmp","--entrypoint","/bin/sh",image,"-ec","tar -xf -; exec timeout 240 /usr/bin/php worker.php"],{...env,stdio: [fd.fd,"pipe","pipe"]});
		}
		finally
		{await fd.close();}
	}
	else raw=runCleanStockApplication("/usr/bin/php",["worker.php"],env);
	return JSON.parse(raw);
}
