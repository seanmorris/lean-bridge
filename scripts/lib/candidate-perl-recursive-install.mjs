/** @file Retain the two actual install receipts and trace the already-relocated Perl deployment before its original fault probes. */
import assert from "node:assert/strict";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {basename,dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {traceCpanInstall} from "../../src/release/cpan-install-trace.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {probeCheckedRecordPerl} from "../../tests/helpers/checked-record-perl-install.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";

const tracedRoots=new Map();
/**
 * Observe a recursive Perl package installed in an isolated directory.
 *
 * @param options - Recursive Perl client and installed library configuration.
 * @param options.consumer - Root of the installed consumer.
 * @param options.perl - Selected Perl interpreter.
 * @param options.lib - Library path for the installed package.
 * @param options.model - Binding model emitted for this route.
 * @param folder - Working directory for the trial.
 * @param scratch - Temporary workspace for the replay.
 */
export async function observeRecursivePerlInstall({consumer,perl,lib,model},folder,scratch)
{
	const route=model.sourceIdentity.reviewedBindingIr?"reviewed-ir":"ordinary-source",handoff=join(folder,route,"handoff");
	const record=await traceInstalledPerlPair({consumer,perl,lib,route,handoff,scratch,component: "Recursive"});
	const root=join(folder,"installs",route,record.configuration);await mkdir(root,{recursive: true});
	await writeFile(join(root,record.mode+".json"),canonicalJson(record),{flag: "wx"});
}
/**
 * Trace the installed Perl pair and its shared runtime.
 *
 * @param options - Perl pair deployment and runtime settings.
 * @param options.consumer - Root of the installed consumer.
 * @param options.perl - Selected Perl interpreter.
 * @param options.lib - Library path for the installed package.
 * @param options.route - Ordinary Lean source or reviewed binding route.
 * @param options.handoff - Release handoff for the downstream application.
 * @param options.scratch - Temporary workspace for the replay.
 * @param options.component - Published component package.
 */
export async function traceInstalledPerlPair({consumer,perl,lib,route,handoff,scratch,component})
{
	assert.ok(["Recursive","ReviewedCallbacks","CallbackSubtypes"].includes(component));
	const config=basename(dirname(dirname(perl)));assert.ok(perlProofConfigs.includes(config),perl);
	const interpreter=await probeCheckedRecordPerl(config,perl,consumer),roles={},files=await nativeArtifactPaths(lib);
	const {packages}=JSON.parse(await readFile(join(handoff,"package-set-receipt.json")));
	let mode;
	for(const p of packages)
	{
		const stem=p.role==="component"?component:"Runtime",suffix="LeanBridge/"+stem+"/install-receipt.json";
		const hits=files.filter(f=>f.endsWith("/"+suffix));assert.equal(hits.length,1);
		const base=hits[0].slice(0,-suffix.length),raw=await readFile(join(lib,hits[0])),installation=JSON.parse(raw);
		const operation=installation.operation,m=operation==="prebuilt-xs"?"prebuilt-only":operation==="generated-xs-only"?"build-xs":null;assert.ok(perlProofModes.includes(m));if(mode)assert.equal(m,mode);mode=m;
		const a=p.artifacts[0],key=join(scratch,route,p.role);let original=tracedRoots.get(key);
		if(!original)
		{
			const archive=await readFile(join(handoff,a.path));assert.equal(sha256(archive),a.sha256);
			const members=readClosedPackageTarGz(archive,{root: p.name+"-"+p.version}),manifest=members.get("lean-bridge-package.json");
			const dir=join(key,"lib/LeanBridge");await mkdir(dir,{recursive: true});await writeFile(join(key,"lean-bridge-package.json"),manifest,{flag: "wx"});
			await writeFile(join(dir,stem+".pm"),members.get("lib/LeanBridge/"+stem+".pm"),{flag: "wx"});
			original={root: key,archive: a.sha256};tracedRoots.set(key,original);
		}
		assert.equal(original.archive,a.sha256);const trace=await traceCpanInstall({packageRoot: original.root,installRoot: join(lib,base)});
		roles[p.role]={archive: a.sha256,receiptFile: hits[0],originalSha256: sha256(raw),installation,trace};
	}
	return {configuration: config,mode,interpreter,roles};
}
