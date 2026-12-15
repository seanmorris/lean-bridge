/** @file Install a prebuilt Tariff handoff by module name; no Lean build or manual runtime install. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {mkdtemp,readFile,realpath,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {perlTariffClients,perlTariffModule} from "./lib/candidate-perl-tariff.mjs";
import {checkCpanResolution} from "./lib/successor-perl-corpus.mjs";
import {qualifyPerlTracePair,verifiedPerlDistribution} from "./lib/candidate-perl-proof-install-check.mjs";
import {installTariffClient} from "./lib/repaired-perl-tariff-client.mjs";
const [checkout,folder,configuration,mode,bins,expected,...extra]=process.argv.slice(2);
assert.ok(expected&&!extra.length);const cwd=await realpath(checkout),handoff=await realpath(folder);
const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});assert.equal(result.receiptSha256,expected);
const clients=perlTariffClients(p=>readFileSync(join(cwd,p))),load=p=>import(pathToFileURL(join(cwd,p)));
const command=join(bins,configuration,"bin/perl"),output=await mkdtemp(join(tmpdir(),"lb-reinstalled-tariff-"));
try
{
	const pairs={};
	for(const pkg of receipt.packages)
	{
		let loader;const value=await verifiedPerlDistribution(handoff,pkg,perlTariffModule,files=>{if(pkg.role==="component")loader=files.get("lib/LeanBridge/TariffQuotes.pm");});
		pairs[pkg.role]={...value,tariffLoader: loader};
	}
	await installTariffClient({load,handoff,configuration,mode,command,packages: receipt.packages,output},clients);
	const {row,abis}=await qualifyPerlTracePair({dir: output,configuration,mode,packages: pairs,caller: sha256(clients["tariff-fields.pl"])});
	assert.deepEqual(abis[0],abis[1]);assert.deepEqual(row.cold,row.relocated);
	const read=async n=>JSON.parse(await readFile(join(output,n+".json"))),resolution=await read("component-only");
	const tools=[];for(const file of ["/usr/bin/cpanm","/usr/share/perl5/App/cpanminus/script.pm"])tools.push(sha256(await readFile(file))+"  "+file);
	checkCpanResolution(resolution,receipt.packages,perlTariffModule,tools);assert.equal(row.resolution,sha256(canonicalJson(resolution)));
	assert.equal(row.cold.fields.installReceiptSha256,sha256(JSON.stringify(await read("component-install"))+"\n"));
	console.log(canonicalJson({receipt: expected,configuration,mode,interpreter: row.interpreter,traces: row.traces,files: row.files,caller: row.caller,observed: row.cold,relocated: sha256(canonicalJson(row.relocated)),resolution,tools}));
}
finally
{await rm(output,{recursive: true});}
