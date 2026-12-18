/** @file Install from the component name only; inspect both XS traces and rerun the original packet program after relocation. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {runPerlPacketClient} from "./lib/candidate-perl-packet-clients.mjs";
import {perlPacketSpec} from "./lib/candidate-perl-packet-fields.mjs";
import {runStockPerlSignature,stockPerlSignatureSpec} from "./lib/stock-perl-signature-program.mjs";
import {qualifyPerlTracePair,verifiedPerlDistribution} from "./lib/candidate-perl-proof-install-check.mjs";
import {resolveCpanComponent} from "./lib/successor-cpan-resolver.mjs";
import {checkCpanResolution} from "./lib/successor-perl-corpus.mjs";
const [kit,handoff,bins,suite,abi,expected,caller,probe,...extra]=process.argv.slice(2),signature=extra[0]==="--signature";assert.ok(probe&&extra.length===(signature?1:0));
const name=signature?stockPerlSignatureSpec(suite).module:"LeanBridge::"+perlPacketSpec(suite).module,{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
assert.equal(result.receiptSha256,expected);const source=await readFile(caller),bounds=await readFile(probe),load=f=>import(pathToFileURL(join(kit,f)));
const files={},tools=[],root=await mkdtemp(join(tmpdir(),"stock-packet-"));
try
{
	for(const p of receipt.packages)files[p.role]=await verifiedPerlDistribution(handoff,p,name);
	for(const p of ["/usr/bin/cpanm","/usr/share/perl5/App/cpanminus/script.pm"])tools.push(sha256(await readFile(p))+"  "+p);
	// Packet verification reports the two installer modes; signatures have no progress callback.
	// Check those events at their source so the worker's terminal stderr remains diagnostic-only.
	const run=signature?runStockPerlSignature:runPerlPacketClient,progress=[];
	const c=await run({profile: "perl",records: root,load,packages: receipt.packages,handoff,source,bounds,resolveComponent: resolveCpanComponent,configurations: [abi],log: (...args)=>progress.push(args)},
		suite,{[abi]: join(bins,abi,"bin/perl")},{client: {perl: source},bounds: {perl: bounds}});
	assert.deepEqual(progress,signature?[]:["prebuilt-only","build-xs"].map(mode=>[suite+": "+abi+" "+mode]));
	const resolutions=[];
	for(const row of c.installs)
	{
		const dir=join(root,abi,row.mode),verified=await qualifyPerlTracePair({dir,configuration: abi,mode: row.mode,caller: sha256(source),packages: files});
		assert.deepEqual(verified.abis[0],verified.abis[1]);assert.deepEqual(verified.row,row);
		const raw=await readFile(join(dir,"component-only.json")),resolution=JSON.parse(raw);assert.equal(sha256(raw),row.resolution);
		checkCpanResolution(resolution,receipt.packages,name,tools);resolutions.push(resolution);
	}
	console.log(canonicalJson({suite,abi,expected,tools,client: c,resolutions}));
}finally
{await rm(root,{recursive: true});}
