/** @file Verify all original CPAN uploads sequentially; a green run or a report alone cannot qualify an install. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as candidate,checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {callbackUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {managedCallbackFinInputs,finRoutes as routes} from "./lib/candidate-managed-callback-fin.mjs";
import {checkPerlCallbackRoute,perlCallbackInstallKeys,perlCallbackPins} from "./lib/candidate-perl-checked-callbacks.mjs";
import {perlCheckedCallbackSites} from "./lib/candidate-perl-callback-sites.mjs";

const verifierCommit="5c3986a1040b6bd33196d66181d4b41beb7b91d4";
const origins={subtype: {verifier: verifierCommit,run: 48261845236,job: 148157415192}
	, fin: {verifier: verifierCommit,run: 48264298767,job: 148165677273}};
const [checkout,kind,out,...rest]=process.argv.slice(2);assert.ok(checkout&&Object.hasOwn(origins,kind)&&out&&!rest.length,"Expected CHECKOUT, recorded Perl suite, new output path");
const {verifier,run,job}=origins[kind],hash=v=>sha256(canonicalJson(v)),source=await managedCallbackFinInputs(await realpath(checkout),kind,"perl");
const {authors,inputs,callers,contract,spec}=source,{label}=spec;
assert.deepEqual({inputs: hash(inputs),caller: callers.perl,trees: routes.map(r=>authors[r].tree)},perlCallbackPins[kind]);
const {uploads,pins,events,log}=callbackUploads({
	verifier
	, run
	, job
	, tag: "perl-callback-"+kind
	, workflow: "candidate-perl-checked-callbacks.yml"
	, title: "Installed CPAN checked callbacks"
	, setup: ["Check out the verifier","Check out the immutable candidate","Check immutable Perl caller and both author inputs","Verify or build four version and threading combinations"]
	, execution: "Run both clean builds and the relocated Perl callers"},key=>key==="control"?"Retain comparison, original callers' TAP and all CPAN install traces":"Retain "+key.replace("-"," ")+" CPAN package set");
const {nativeArtifactPaths}=await source.load("src/build/native-artifacts.mjs"),sub=kind==="subtype";
const checker=await source.load("tests/helpers/"+(sub?"callback-subtype-native-ci":"callback-fin-perl-ci")+".mjs");
const {c,records,comparison}=await withBoundedCandidateArchive(uploads.control,null,16,async root=>{
	const read=p=>readFile(join(root,p)),raw=await read("comparison.json"),c=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(c));assert.deepEqual(c,{schemaVersion: 1,candidate,verifier,authors,inputs,callers,contract,trials: c.trials});
	assert.deepEqual(c.trials.map(t=>t.pass),["first","second"]);assert.deepEqual(c.trials[0].packs,c.trials[1].packs);
	const records={},expected=["comparison.json"],order=[];
	for(const t of c.trials)
{
		const prefix=t.pass+"/",tap=await read(prefix+"run.tap"),rb=await read(prefix+"report.json"),mb=await read(prefix+"retained-packages.json"),report=JSON.parse(rb),retained=JSON.parse(mb);
		assert.deepEqual([sha256(tap),sha256(rb),sha256(mb)],[t.tap,t.report,t.retained]);assert.equal(rb.toString(),canonicalJson(report));assert.equal(mb.toString(),canonicalJson(retained));
		checkCorpusTap(tap.toString(),spec.title);
		if(sub)checker.callbackSubtypeNativeVerification("perl",candidate,tap.toString(),report);else checker.callbackFinPerlVerification(candidate,tap.toString(),report);
		assert.equal(retained.schemaVersion,1);assert.deepEqual(retained.routes.map(r=>r.route),routes);
		expected.push(...["run.tap","report.json","retained-packages.json"].map(f=>prefix+f));order.push("Perl callback "+label+" "+t.pass+" started");
		assert.deepEqual(Object.keys(t.packs).sort(),routes);assert.deepEqual(Object.keys(t.traces).sort(),routes);
		const traces={};for(const route of routes)
{
			const w=traces[route]={};assert.deepEqual(Object.keys(t.traces[route]).sort(),perlCallbackInstallKeys().sort());
			for(const id of perlCallbackInstallKeys())
{
				const f=prefix+"installs/"+route+"/"+id+".json",b=await read(f);expected.push(f);
				assert.equal(sha256(b),t.traces[route][id]);w[id]=JSON.parse(b);assert.equal(b.toString(),canonicalJson(w[id]));
}
			order.push(t.pass+" "+route+" installed Perl "+label+" packages "+hash(t.packs[route]));
}
		records[t.pass]={report,retained,traces};
}
	const comparison=sha256(raw);order.push("Perl callback "+label+" verified "+comparison);
	assert.deepEqual(events.filter(e=>/^Perl callback (?:Fin|Subtype) (?:first started|second started|verified )|^(?:first|second) (?:ordinary|reviewed) installed Perl (?:Fin|Subtype) packages /u.test(e)),order);
	assert.deepEqual(await nativeArtifactPaths(root),expected.sort());return {c,records,comparison};
});
for(const t of c.trials)for(const route of routes)
{
	const data=records[t.pass],key=t.pass+"-"+route;
	await withBoundedCandidateArchive(uploads[key],null,220,async root=>{
		const actual=await checkPerlCallbackRoute(root,kind,route,data.report,data.traces[route],source);assert.deepEqual(actual,t.packs[route]);
		const ars=Object.values(actual.packages).map(p=>p.archive);
		assert.deepEqual(data.retained.routes.find(r=>r.route===route),{route,path: "evidence/"+route+"/handoff",receiptSha256: actual.receipt,archives: 2,archiveBytes: ars.reduce((n,a)=>n+a.bytes,0),files: ["package-set-receipt.json","package-set-receipt.json.sha256",...ars.map(a=>a.path)].sort()});
		console.log("Replayed Perl "+label+" "+key+" and all eight installed consumers: "+actual.receipt);
	});
}
const coverage=perlCheckedCallbackSites(kind,source.review,await readFile(join(checkout,"tests/fixtures/callback-"+kind+"-consumers/perl.pl")));
source.clean();const raw=canonicalJson({...c,scope: "installed-perl-callback-"+kind,comparison,hosted: {run,job,attempt: 1,uploads: pins},log: sha256(log),coverage});
await writeFile(out,raw,{flag: "wx"});console.log("Verified CPAN callback receipt "+sha256(raw));
