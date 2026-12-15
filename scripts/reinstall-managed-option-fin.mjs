/** @file Install the receipt-verified package set by public name and run both original Option (Fin n) clients. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {replyHosts,replyTargets,replyOutputs} from "./lib/candidate-managed-option-fin.mjs";
import {originalOptionReplies} from "./lib/repaired-managed-option-fin.mjs";
import {checkOptionProducer,checkStockOptionReplyInstalls} from "./lib/stock-option-reply-installs.mjs";
import {strictFinPhp} from "./lib/candidate-php-direct-fin.mjs";
import {reinstallComposer} from "./lib/repaired-composer-install.mjs";
import {callbackJvmLibraries} from "./lib/candidate-callback-maven-mirror.mjs";
import {withRepairedMavenInstaller} from "./lib/repaired-jvm-resolution.mjs";
import {compileResolvedMavenClient} from "./lib/repaired-owned-maven-installs.mjs";
import {runNamedNullNuget} from "./lib/successor-managed-null-nuget.mjs";
import {signatureImage} from "./lib/repaired-signature-applications.mjs";
const [stage,group,out,...rest]=process.argv.slice(2);assert.ok(stage&&out&&!rest.length&&["jvm","dotnet","php-native"].includes(group));
const old=await originalOptionReplies(),raw=await readFile(join(stage,"producer.json")),producer=JSON.parse(raw);
assert.equal(canonicalJson(producer),raw.toString());checkOptionProducer(old,producer);
const composerImage="sha256:1cff38a0bd745acc90176ba40549ef3523855a60a374a9bbabd6af8ed7fd7df3";
if(group==="php-native")assert.equal(process.env.LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE,composerImage);
const rows=[];
/**
 * Reinstall managed Option and Fin packages and exercise each author route.
 *
 * @param install - Install the selected package and invoke the downstream checks.
 */
async function run(install)
{
	for(const route of Object.keys(old.groups))
	{
		const handoff=join(stage,route),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
		const {trial,packages}=producer.records[route].first,release=trial.release;
		assert.deepEqual([result.receiptSha256,receipt.source.treeSha256,Object.fromEntries(receipt.packages.map(p=>[p.target,p.artifacts]))],[release.receipt,release.sourceTree,release.archives]);
		for(const h of group==="jvm"?["java","kotlin"]:[group])
		{
			const {target,ext}=replyHosts[h],pkg=receipt.packages.find(p=>p.target===target),f=packages[target],results=[];
			assert.deepEqual([pkg.name,pkg.version,pkg.role,pkg.runtimeDelivery],[replyTargets[target].name,"1.0.0","component","embedded"]);
			/**
			 * Compare the installed valid and boundary programs with the original observations.
			 *
			 * @param resolved - Package resolution supplied by the independent installer.
			 */
			async function checkPrograms(resolved)
			{
				for(const [i,kind] of ["valid","bounds"].entries())
				{
					const source=await readFile(new URL("../tests/fixtures/candidate-managed-option-fin/"+kind+"."+ext,import.meta.url)),caller=sha256(source),expected=replyOutputs[i];
					const prior=old.records[route].first.trial.clients[h].observations[i];assert.equal(caller,prior.source);
					let trace;
					if(group==="php-native")
					{
						const strict=strictFinPhp(source),sources={weak: caller,strict: sha256(strict)},[archive]=pkg.artifacts;assert.equal(sources.strict,prior.strict);
						const file=join(handoff,archive.path),descriptor=execFileSync("unzip",["-p",file,"lean-bridge/component/native-component.json"],{maxBuffer: 2<<20});
						assert.equal(sha256(descriptor),f.compiler["native-component.json"]);const {library}=JSON.parse(descriptor);assert.match(library,/^libcomponent_[0-9a-f]+\.so$/u);
						trace=await reinstallComposer({archive,facts: {inner: f.manifest,api: f.api,component: f.libs["native/linux-x64/"+library].sha256,sources}},file,
							{callers: {weak: source,strict}},{version: "8.3.6",packageReceipt: pkg},"option-fin-"+kind);
						for(const phase of ["installed","relocated"])for(const mode of ["weak","strict"])assert.equal(trace.observations[phase][mode].stdout,expected);
					}else if(group==="dotnet")
					{
						const [a]=pkg.artifacts;trace=await runNamedNullNuget({
							load: p=>import(new URL("../"+p,import.meta.url))
							, file: join(handoff,a.path)
							, archive: a.sha256
							, caller: source
							, command: await realpath(process.env.LEAN_BRIDGE_DOTNET)
							, runtimeImage: signatureImage
							, isolated: true},"option-fin-"+kind);
						assert.deepEqual([trace.first,trace.relocated],[expected,expected]);
					}else
					{
						trace=await compileResolvedMavenClient(resolved,h,source,expected);
						assert.deepEqual([trace.installed,trace.relocated,trace.source],[expected,expected,caller]);
					}
					results.push({kind,caller,trace});
				}
			}
			if(group==="jvm")
			{
				const [jar,pom]=pkg.artifacts,expected={archiveSha256: jar.sha256,pomSha256: pom.sha256,resolvedDependencies: Object.entries(callbackJvmLibraries).map(([mavenPath,sha256])=>({mavenPath,sha256}))};
				await install("finreplies",handoff,expected,checkPrograms);
			}else await checkPrograms(null);
			rows.push({route,host: h,receipt: result.receiptSha256,artifacts: pkg.artifacts,results});console.log("Verified optional Fin replies:",route,h,"valid, refused, recovered");
		}
	}
}
if(group==="jvm")await withRepairedMavenInstaller(run);else await run(null);
const record={scope: "independent-installed-optional-fin-replies",group,product: producer.candidate,producer: sha256(raw),hosted: producer.hosted,rows};
checkStockOptionReplyInstalls(producer,record,group);
const b=canonicalJson(record);await writeFile(out,b,{flag: "wx"});console.log(group,"verified",sha256(b));
