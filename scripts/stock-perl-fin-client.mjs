/** @file Request only the FinReplies component in a clean, offline interpreter; verify how both XS modules were installed. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";
import {qualifyPerlTracePair,verifiedPerlDistribution} from "./lib/candidate-perl-proof-install-check.mjs";
import {perlFinConsumer} from "./lib/candidate-perl-fin-consumer.mjs";
import {resolveCpanComponent} from "./lib/successor-cpan-resolver.mjs";
import {checkCpanResolution} from "./lib/successor-perl-corpus.mjs";
const [kit,handoff,bins,abi,expected,...extra]=process.argv.slice(2);assert.ok(expected&&!extra.length&&perlProofConfigs.includes(abi));
const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});assert.equal(result.receiptSha256,expected);
const ref={receipt: expected,tree: receipt.source.treeSha256,archives: {}},packages={},loadCandidate=f=>import(pathToFileURL(join(kit,f)));
const caller=sha256(await readFile(new URL("../tests/fixtures/candidate-option-fin-consumers/valid.pl",import.meta.url)));
for(const p of receipt.packages)
{ref.archives[p.role]=p.artifacts[0].sha256;packages[p.role]=await verifiedPerlDistribution(handoff,p,"LeanBridge::FinReplies");}
const root=await mkdtemp(join(tmpdir(),"named-fin-")),command=join(bins,abi,"bin/perl"),tools=[],calls=[];
try
{
	const {probeCheckedRecordPerl}=await loadCandidate("tests/helpers/checked-record-perl-install.mjs"),identity=await probeCheckedRecordPerl(abi,command,root);
	for(const path of ["/usr/bin/cpanm","/usr/share/perl5/App/cpanminus/script.pm"])tools.push(sha256(await readFile(path))+"  "+path);
	for(const mode of perlProofModes)
	{
		const dir=join(root,mode),observed=await perlFinConsumer(handoff,ref,command,identity,mode,dir,{loadCandidate,resolveComponent: resolveCpanComponent});
		const {row,abis}=await qualifyPerlTracePair({dir,configuration: abi,mode,caller,packages});assert.deepEqual(abis[0],abis[1]);assert.deepEqual(observed,{receipt: expected,archives: ref.archives,...row});
		const raw=await readFile(join(dir,"component-only.json")),resolution=JSON.parse(raw);assert.equal(row.resolution,sha256(raw));
		checkCpanResolution(resolution,receipt.packages,"LeanBridge::FinReplies",tools);calls.push({row,resolution});
	}
	console.log(canonicalJson({expected,tools,calls}));
}finally
{await rm(root,{recursive: true});}
