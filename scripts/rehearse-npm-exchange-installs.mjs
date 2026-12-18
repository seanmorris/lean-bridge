/** @file Install the earlier Ticket and Tariff releases on the repair toolchain as a control, not release credit. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {replayFiveConsumers} from "./lib/candidate-five-replay.mjs";
import {fiveIdentityPositions} from "./lib/candidate-five-identity-cells.mjs";
import {ticketFiles,ticketSuites} from "./lib/candidate-ticket.mjs";
import {tariffFiles} from "./lib/candidate-tariff.mjs";
import {applicationFiles} from "./lib/candidate-application-callback.mjs";
import {successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {runNamedExchangeBrowsers} from "./lib/successor-npm-exchange-browser.mjs";
import {installSuccessorNpmSetByName} from "./lib/successor-npm-name-install.mjs";
import {compareExchangeInstall,exchangeParents} from "./lib/repaired-npm-exchange-controls.mjs";
const [suite,product,dest,...extra]=process.argv.slice(2);assert.ok(Object.hasOwn(exchangeParents,suite)&&dest&&!extra.length);
const cwd=await realpath(product),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const parent=await readFile(new URL("../docs/evidence/successor-c601940/npm-"+suite+"-exchange-hosted.json",import.meta.url));
assert.equal(sha256(parent),exchangeParents[suite]);const old=JSON.parse(parent),h=old.hosted;
assert.equal(old.candidate,successorNpmProduct);assert.deepEqual(old.positions,fiveIdentityPositions(old,"npm-"+suite));
const ticket=suite==="ticket",pkg=ticket?"owned-aggregates":"@example/tariff-quotes",rows={};
await withBoundedCandidateArchive({id: h.upload,digest: h.digest,size_in_bytes: h.bytes},null,80,async root=>{
	const raw=await readFile(join(root,"comparison.json"));assert.equal(sha256(raw),old.comparison);
	const original=JSON.parse(raw);assert.deepEqual([original.candidate,original.verifier],[old.candidate,old.verifier]);
	for(const route of ["ordinary","reviewed"])
	{
		const handoff=join(root,route,"first/handoff");rows[route]={};
		for(const client of ticket?ticketSuites:[suite])
		{
			const {report,engines}=ticket?original.rows[route][client]:original.rows[route],files=ticket?ticketFiles(client):suite==="tariff"?tariffFiles:applicationFiles;
			const node=await replayFiveConsumers(handoff,report,cwd,original.toolchain,files,false,undefined,installSuccessorNpmSetByName);
			const browsers=await runNamedExchangeBrowsers({cwd,handoff,files,pkg,report,engines});
			rows[route][client]=compareExchangeInstall(old.named.rows[route][client],{receipt: report.receiptSha256,node,browsers});
			console.log(suite+"/"+route+"/"+client+": Node, TypeScript, page, React and worker passed after relocation");
		}
	}
});
clean();await writeFile(dest,canonicalJson({scope: "historical-named-npm-exchange-control",product: old.candidate,suite,parent: sha256(parent),upload: h.upload,rows}),{flag: "wx"});
