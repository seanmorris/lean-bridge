/** @file Pass only the exact two CPAN archives, selected interpreter and independently pinned application to each stock install. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath} from "node:fs/promises";
import {join,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {finInstallMatches} from "./successor-perl-fin-install.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
import {cpanConsumerModules,runOfflineCpanConsumer} from "./repaired-perl-tariff-container.mjs";
import {nativeUnitImage} from "./repaired-native-unit-installs.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Verify the Fin packages with the selected Perl interpreters.
 *
 * @param kitPath - Path to the prepared release kit.
 * @param binsPath - Directory containing the interpreter executables.
 * @param root - Root directory for this isolated replay.
 * @param producer - Verified producer receipt.
 */
export async function reinstallStockPerlFin(kitPath,binsPath,root,producer)
{
	const kit=await realpath(kitPath),bins=await realpath(binsPath),git=(...args)=>execFileSync("git",args,{cwd: kit});
	assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const repo=fileURLToPath(new URL("../../",import.meta.url)),worker=join(repo,"scripts/stock-perl-fin-client.mjs"),image=process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE;
	assert.equal(image,nativeUnitImage);
	const helper=cpanConsumerModules(kit,["tests/helpers/checked-record-perl-install.mjs","tests/helpers/copied-fixture-install.mjs","src/release/cpan-install.mjs","src/release/cpan-install-trace.mjs","src/release/cpan-package.mjs","src/build/native-artifacts.mjs"]);
	for(const path of helper)assert.deepEqual(await readFile(path),git("show","HEAD:"+relative(kit,path)));
	const callers=[];for(const name of ["valid.pl","boundary.pl"])
	{const path=join(repo,"tests/fixtures/candidate-option-fin-consumers",name);assert.equal(sha256(await readFile(path)),producer.report.caller[name]);callers.push(path);}
	const files=[...cpanConsumerModules(repo,[worker]),...helper,...callers,"/usr/bin/cpanm","/usr/share/perl5"],groups=[];
	for(const route of ["ordinary","reviewed"])
	{
		const hand=join(root,"releases/first",route),receiptPath=join(hand,"package-set-receipt.json");
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath});assert.equal(result.receiptSha256,producer.report.producer.passes.first[route].receipt);
		const {packages}=receipt,archives=packages.map(p=>{assert.match(p.artifacts[0].path,/^archives\/[A-Za-z0-9.-]+\.tar\.gz$/u);return join(hand,p.artifacts[0].path);});
		const runs=[];
		for(const abi of perlProofConfigs)
		{
			const payload=runOfflineCpanConsumer(worker,[kit,hand,bins,abi,result.receiptSha256],[...files,receiptPath,receiptPath+".sha256",...archives,join(bins,abi)],image);
			assert.equal(payload.expected,result.receiptSha256);assert.deepEqual(payload.calls.map(c=>c.row.mode),perlProofModes);
			for(const {row,resolution} of payload.calls)
			{
				finInstallMatches(producer,route,abi,row.mode,row);assert.equal(row.resolution,hash(resolution));
				checkCpanResolution(resolution,packages,"LeanBridge::FinReplies",payload.tools);
			}
			runs.push({abi,tools: payload.tools,calls: payload.calls});console.log("Installed FinReplies by name:",route,abi,"both XS modes, installed and moved");
		}
		groups.push({route,receipt: result.receiptSha256,packages,runs});
	}
	return {scope: "stock-installed-cpan-optional-fin-replies",product: producer.product,producer: hash(producer),hosted: producer.hosted,image,groups};
}
