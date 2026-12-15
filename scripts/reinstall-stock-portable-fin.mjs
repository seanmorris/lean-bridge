/** @file Run independent pip, RubyGems and Cargo applications on one authenticated callback route, never sending the compiler into a consumer. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {openStockPortableFin,checkStockFinApplications} from "./lib/stock-portable-fin-handoff.mjs";
import {portableFinBaseline,portableFinOrigin} from "./lib/stock-portable-fin-origin.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [mode,suite,route,out,...args]=process.argv.slice(2),repair=mode==="--repair";
assert.ok(["--control","--repair"].includes(mode)&&["ordinary","reviewed"].includes(route)&&out
	&&(repair?[2,3]:[0,1]).includes(args.length),"Expected --control SUITE ROUTE NEW_FILE [ZIP] or --repair SUITE ROUTE NEW_FILE RUN JOB [ZIP]");
const old=portableFinBaseline(suite),base=old.routes.find(r=>r.route===route),ids=repair?{run: Number(args[0]),job: Number(args[1])}:null;
const {events,upload,maxMiB,origin}=portableFinOrigin(suite,route,ids),saved=args[repair?2:0],product=repair?workshopPackageProduct:corpusCandidate;
const result=await withBoundedCandidateArchive(upload,saved,maxMiB,async extracted=>{
	const root=repair?join(extracted,route):extracted,data=await openStockPortableFin(root,suite,route,repair,events);
	if(out==="--verify-handoff")return {comparison: data.comparison,receipt: data.release.receipt};
	await writeFile(join(root,"origin.json"),canonicalJson({suite,route,product,release: data.release}),{flag: "wx"});
	const scratch=await mkdtemp(join(tmpdir(),"lb-bounded-stock-callers-")),hosts={};
	try
{
		for(const profile of ["python","ruby","rust"])
{
			const worker=fileURLToPath(new URL("reinstall-portable-packet.mjs",import.meta.url)),dest=join(scratch,profile+".json");
			process.stdout.write(runCleanStockApplication(process.execPath,[worker,root,profile,dest],{timeout: 900000}));
			const row=JSON.parse(await readFile(dest));assert.deepEqual([row.product,row.profile,row.suite,row.route,row.receipt,row.image],
				[product,profile,suite,route,base.receipt,"sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6"]);
			await checkStockFinApplications(suite,profile,base,data.packages[profile],data.vendor,row.trials,repair?data.producerRuns[profile]:undefined);hosts[profile]=row;
}
}finally
{await rm(scratch,{recursive: true});}
	return {scope: "stock-portable-bounded-callbacks",suite,route,product,origin,...data,hosts};
});
if(out==="--verify-handoff")console.log("Verified packaged author, both builds and original installed calls:",suite,route,result);
else
{const raw=canonicalJson(result);await writeFile(resolve(out),raw,{flag: "wx"});console.log(suite,route,sha256(raw));}
