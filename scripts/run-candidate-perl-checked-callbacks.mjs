/** @file Run the frozen checked Perl acceptance twice and retain separate archive uploads for each author and build. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,open,readFile,realpath,rm,symlink,writeFile} from "node:fs/promises";
import {basename,join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkCorpusTap,corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {managedCallbackFinInputs,finRoutes as routes} from "./lib/candidate-managed-callback-fin.mjs";
import {stageIndependentSubtypeHelper} from "./lib/candidate-independent-subtype.mjs";
import {checkPerlCallbackRoute,perlCallbackInstallKeys,perlCallbackPins} from "./lib/candidate-perl-checked-callbacks.mjs";

const [checkout,dest,kind,...rest]=process.argv.slice(2);assert.ok(checkout&&dest&&["fin","subtype"].includes(kind)&&!rest.length);
const cwd=await realpath(checkout),source=await managedCallbackFinInputs(cwd,kind,"perl"),{authors,callers,inputs,contract,spec}=source;
const testBytes=await readFile(join(cwd,spec.test)),hash=v=>sha256(canonicalJson(v)),key="LEAN_BRIDGE_CALLBACK_"+kind.toUpperCase()+"_PERL_";
assert.equal(sha256(testBytes),inputs[spec.test]);const {label}=spec,sub=kind==="subtype";
assert.deepEqual({inputs: hash(inputs),caller: callers.perl,trees: routes.map(r=>authors[r].tree)},perlCallbackPins[kind]);
const stage=async(scratch,folder)=>{
	const dir=join(scratch,"tests"),helpers=join(dir,"helpers"),target=join(dir,basename(spec.test));
	await mkdir(helpers,{recursive: true});await writeFile(target,testBytes,{flag: "wx"});
	// Every import still resolves to the frozen source. Only force the producer's
	// public no-cache option so the repeat cannot accept the first build's output.
	const build=join(scratch,"src/build");await mkdir(build,{recursive: true});
	for(const d of ["analyze","capsule","release"])await symlink(join(cwd,"src",d),join(scratch,"src",d),"dir");
	await symlink(join(cwd,"src/build/native-artifacts.mjs"),join(build,"native-artifacts.mjs"));
	const frozenBuild=JSON.stringify(pathToFileURL(join(cwd,"src/build/canonical-build.mjs")).href);
	await writeFile(join(build,"canonical-build.mjs"),[
		"import assert from 'node:assert/strict';import {lstat} from 'node:fs/promises';"
		, "import {buildCanonicalProject as original} from "+frozenBuild+";"
		, "export async function buildCanonicalProject(o){assert.equal(o.cache,undefined);assert.deepEqual(o.targets,['cpan']);"
		, "await assert.rejects(lstat(o.outputRoot),{code:'ENOENT'});return original({...o,cache:{policy:'off',directory:null}});}"
		, ""
	].join("\n"),{flag: "wx"});
	const names=new Set([...testBytes.toString().matchAll(/from ["']\.\/helpers\/([\w-]+\.mjs)["']/gu)].map(m=>m[1]));
	const install="copied-fixture-install.mjs",review="callback-subtype-fixture.mjs";assert.ok(names.delete(install));
	if(sub)
	{assert.ok(names.delete(review));await stageIndependentSubtypeHelper(cwd,join(helpers,review),source.review);}
	for(const f of names)await symlink(join(cwd,"tests/helpers",f),join(helpers,f));
	const original=JSON.stringify(pathToFileURL(join(cwd,"tests/helpers",install)).href);
	await writeFile(join(helpers,install),[
		"export * from "+original+";"
		, "import {runCopied as run,copiedCleanEnvironment as clean} from "+original+";"
		, "import {observePerlCallbackRuns} from "+JSON.stringify(new URL("./lib/candidate-perl-checked-callbacks.mjs",import.meta.url).href)+";"
		, "export const runCopied=observePerlCallbackRuns("+JSON.stringify({kind,folder,scratch,caller: callers.perl})+",run,clean);"
		, ""
	].join("\n"),{flag: "wx"});return target;
};
const scratch=await mkdtemp(join(tmpdir(),"lb-checked-perl-"));try
{
	if(dest==="--preflight")
	{
		const target=await stage(scratch,scratch);assert.deepEqual(await readFile(target),testBytes);
		const env={...process.env};delete env[key+"TEST"];
		const tap=execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap",target],{cwd,env,encoding: "utf8"});
		assert.ok(tap.includes("ok 1 - "+spec.title+" # SKIP"));assert.match(tap,/# pass 0\n# fail 0\n# cancelled 0\n# skipped 1\n/u);
		console.log(JSON.stringify({authors,inputs: hash(inputs),callers,contract}));source.clean();
	}else
	{
		const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[0-9a-f]{40}$/u);
		const {perlProofConfigs}=await import("./lib/candidate-perl-proof.mjs"),cmds=JSON.parse(process.env.LEAN_BRIDGE_PERLS);
		assert.deepEqual(cmds,perlProofConfigs.map(c=>join(process.env.GITHUB_WORKSPACE,".toolchains/perl",c,"bin/perl")));
		const checker=await source.load("tests/helpers/"+(sub?"callback-subtype-native-ci":"callback-fin-perl-ci")+".mjs");
		const retention=await source.load("tests/helpers/callback-"+kind+"-retained-packages.mjs");
		const root=resolve(dest),trials=[];await mkdir(root);
		for(const pass of ["first","second"])
		{
			const folder=join(root,pass),work=join(scratch,pass);await mkdir(folder);await mkdir(work);
			const target=await stage(work,folder),output=join(folder,"report.json"),tpath=join(folder,"run.tap"),tap=await open(tpath,"wx");
			console.log("Perl callback "+label+" "+pass+" started");
			try
			{execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap",target],{cwd,env: {...process.env,TMPDIR: work,[key+"TEST"]: "1",[key+"OUTPUT"]: output},stdio: ["ignore",tap.fd,tap.fd]});}
			catch(e)
			{console.error((await readFile(tpath,"utf8")).slice(-6000));throw e;}finally
			{await tap.close();}
			const raw=await readFile(output),report=JSON.parse(raw),tapBytes=await readFile(tpath);assert.equal(raw.toString(),canonicalJson(report));checkCorpusTap(tapBytes.toString(),spec.title);
			if(sub)checker.callbackSubtypeNativeVerification("perl",candidate,tapBytes.toString(),report);else checker.callbackFinPerlVerification(candidate,tapBytes.toString(),report);
			await retention["verifyCallback"+label+"RetainedPackages"](folder,report);
			const packs={},traces={};for(const route of routes)
			{
				const w={};traces[route]={};for(const id of perlCallbackInstallKeys())
				{
					const b=await readFile(join(folder,"installs",route,id+".json"));w[id]=JSON.parse(b);assert.equal(b.toString(),canonicalJson(w[id]));traces[route][id]=sha256(b);
				}
				packs[route]=await checkPerlCallbackRoute(join(folder,"evidence",route,"handoff"),kind,route,report,w,source);
				console.log(pass+" "+route+" installed Perl "+label+" packages "+hash(packs[route]));
			}
			assert.notEqual(packs.ordinary.tree,packs.reviewed.tree);assert.notEqual(packs.ordinary.receipt,packs.reviewed.receipt);
			if(trials.length)assert.deepEqual(packs,trials[0].packs,"Independent packages or installed behavior differ");
			trials.push({pass,packs,traces,tap: sha256(tapBytes),report: sha256(raw),retained: sha256(await readFile(join(folder,"retained-packages.json")))});source.clean();
		}
		const raw=canonicalJson({schemaVersion: 1,candidate,verifier,authors,inputs,callers,contract,trials});
		await writeFile(join(root,"comparison.json"),raw,{flag: "wx"});console.log("Perl callback "+label+" verified "+sha256(raw));
	}
}finally
{await rm(scratch,{recursive: true});}
