/** @file Authenticate both clean original Perl callback builds, their complete four-ABI traces and exact source-free handoffs. */
import assert from "node:assert/strict";
import {copyFile,link,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as candidate,checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {managedCallbackFinInputs,finRoutes as routes} from "./lib/candidate-managed-callback-fin.mjs";
import {checkPerlCallbackRoute,perlCallbackInstallKeys,perlCallbackPins} from "./lib/candidate-perl-checked-callbacks.mjs";
import {perlCheckedCallbackSites} from "./lib/candidate-perl-callback-sites.mjs";
import {verifiedPerlDistribution} from "./lib/candidate-perl-proof-install-check.mjs";
import {fetchPerlCheckedOriginal,perlCheckedKinds,perlCheckedOriginalPins} from "./lib/perl-checked-original.mjs";
const [checkout,kind,destination,...extra]=process.argv.slice(2);assert.ok(perlCheckedKinds.includes(kind)&&destination&&!extra.length);const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));const out=resolve(destination),hash=v=>sha256(canonicalJson(v)),source=await managedCallbackFinInputs(cwd,kind,"perl"),{authors,inputs,callers,contract,spec}=source,{label}=spec,{old,uploads,pins,events,log}=fetchPerlCheckedOriginal(kind),verifier=old.verifier;assert.deepEqual({inputs: hash(inputs),caller: callers.perl,trees: routes.map(r=>authors[r].tree)},perlCallbackPins[kind]);await mkdir(out);await mkdir(join(out,"pool"));const pool=new Set(),staged={};
const {nativeArtifactPaths}=await source.load("src/build/native-artifacts.mjs"),sub=kind==="subtype",checker=await source.load("tests/helpers/"+(sub?"callback-subtype-native-ci":"callback-fin-perl-ci")+".mjs");
const {c,records,comparison}=await withBoundedCandidateArchive(uploads.control,null,16,async root=>{
	const read=p=>readFile(join(root,p)),raw=await read("comparison.json"),c=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(c));assert.deepEqual(c,{schemaVersion: 1,candidate,verifier,authors,inputs,callers,contract,trials: c.trials});assert.deepEqual(c.trials.map(t=>t.pass),["first","second"]);assert.deepEqual(c.trials[0].packs,c.trials[1].packs);const records={},expected=["comparison.json"],order=[];for(const t of c.trials)
	{
		const prefix=t.pass+"/",tap=await read(prefix+"run.tap"),rb=await read(prefix+"report.json"),mb=await read(prefix+"retained-packages.json"),report=JSON.parse(rb),retained=JSON.parse(mb);assert.deepEqual([sha256(tap),sha256(rb),sha256(mb)],[t.tap,t.report,t.retained]);assert.equal(rb.toString(),canonicalJson(report));assert.equal(mb.toString(),canonicalJson(retained));checkCorpusTap(tap.toString(),spec.title);if(sub)checker.callbackSubtypeNativeVerification("perl",candidate,tap.toString(),report);else checker.callbackFinPerlVerification(candidate,tap.toString(),report);assert.equal(retained.schemaVersion,1);assert.deepEqual(retained.routes.map(r=>r.route),routes);expected.push(...["run.tap","report.json","retained-packages.json"].map(f=>prefix+f));order.push("Perl callback "+label+" "+t.pass+" started");assert.deepEqual(Object.keys(t.packs).sort(),routes);assert.deepEqual(Object.keys(t.traces).sort(),routes);const traces={};for(const route of routes)
		{
			const w=traces[route]={};assert.deepEqual(Object.keys(t.traces[route]).sort(),perlCallbackInstallKeys().sort());for(const id of perlCallbackInstallKeys())
			{const f=prefix+"installs/"+route+"/"+id+".json",b=await read(f);expected.push(f);assert.equal(sha256(b),t.traces[route][id]);w[id]=JSON.parse(b);assert.equal(b.toString(),canonicalJson(w[id]));}order.push(t.pass+" "+route+" installed Perl "+label+" packages "+hash(t.packs[route]));
		}records[t.pass]={report,retained,traces};
	}const comparison=sha256(raw);order.push("Perl callback "+label+" verified "+comparison);assert.deepEqual(events.filter(e=>/^Perl callback (?:Fin|Subtype) (?:first started|second started|verified )|^(?:first|second) (?:ordinary|reviewed) installed Perl (?:Fin|Subtype) packages /u.test(e)),order);assert.deepEqual(await nativeArtifactPaths(root),expected.sort());return {c,records,comparison};
});
for(const t of c.trials)for(const route of routes)
{
	const control=records[t.pass],key=t.pass+"-"+route;await withBoundedCandidateArchive(uploads[key],null,220,async root=>{
		const actual=await checkPerlCallbackRoute(root,kind,route,control.report,control.traces[route],source);assert.deepEqual(actual,t.packs[route]);const ars=Object.values(actual.packages).map(p=>p.archive);assert.deepEqual(control.retained.routes.find(r=>r.route===route),{route,path: "evidence/"+route+"/handoff",receiptSha256: actual.receipt,archives: 2,archiveBytes: ars.reduce((n,a)=>n+a.bytes,0),files: ["package-set-receipt.json","package-set-receipt.json.sha256",...ars.map(a=>a.path)].sort()});const receipt=JSON.parse(await readFile(join(root,"package-set-receipt.json")));let model,component;for(const p of receipt.packages)await verifiedPerlDistribution(root,p,"LeanBridge::"+spec.module,files=>{
			if(p.role==="component")
			{model=JSON.parse(files.get("model.json"));component=JSON.parse(files.get("native-component.json"));}
		});const data={receipt,model,component,configuration: JSON.parse(model.sourceIdentity.exportConfigurationSource),review: source.review},folder=join(out,route);if(t.pass==="first")
		{
			await mkdir(join(folder,"handoff/archives"),{recursive: true});for(const name of ["package-set-receipt.json","package-set-receipt.json.sha256"])await copyFile(join(root,name),join(folder,"handoff",name));for(const p of receipt.packages)for(const a of p.artifacts)
			{const file=join(out,"pool",a.sha256+".tar.gz");if(!pool.has(a.sha256))
				{await link(join(root,a.path),file);pool.add(a.sha256);}assert.equal(sha256(await readFile(file)),a.sha256);await link(file,join(folder,"handoff",a.path));}await writeFile(join(folder,"data.json"),canonicalJson(data),{flag: "wx"});staged[route]={original: actual,data};
		}else assert.deepEqual(data,staged[route].data);
	});console.log("Authenticated original Perl checked "+kind+" "+key+" and all eight original installs");
}
const coverage=perlCheckedCallbackSites(kind,source.review,await readFile(join(cwd,"tests/fixtures/callback-"+kind+"-consumers/perl.pl"))),reconstructed={...c,scope: "installed-perl-callback-"+kind,comparison,hosted: {run: old.hosted.run,job: old.hosted.job,attempt: 1,uploads: pins},log: sha256(log),coverage};assert.deepEqual(reconstructed,old);assert.equal(hash(reconstructed),perlCheckedOriginalPins[kind].hash);source.clean();await writeFile(join(out,"consumer.pl"),await readFile(join(cwd,"tests/fixtures/callback-"+kind+"-consumers/perl.pl")),{flag: "wx"});await writeFile(join(out,"api.binding-ir.json"),canonicalJson(source.review),{flag: "wx"});await writeFile(join(out,"origin.json"),canonicalJson({schemaVersion: 1,product: candidate,kind,acceptance: perlCheckedOriginalPins[kind].hash,hosted: old.hosted,log: old.log,comparison,authors,inputs,callers,contract,coverage,records: staged}),{flag: "wx"});console.log("Retained exact original Perl "+kind+" package controls with "+pool.size+" unique archives");
