/** @file Structural controls for the two builds and stock cpanm; these are not hosted installs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {cpanMirrorEntries} from "../scripts/lib/successor-cpan-resolver.mjs";
import {perlDirectTicketContract,perlTariffProducer,successorPerlTariffPositions} from "../scripts/lib/successor-perl-tariff.mjs";
import {successorNpmProduct} from "../scripts/lib/candidate-npm-corpus.mjs";
import {leasedClosureFieldReviewedIr} from "./helpers/owned-aggregate-fixture.mjs";
import {tariffOptions} from "../scripts/lib/candidate-perl-tariff.mjs";

test("both Tariff builds use a stock component-only resolution tied to the exact XS traces on all four ABIs",()=>{
	const path="docs/evidence/candidate-226b7fe8/perl-tariff.json";
	let r;
	try
{r=JSON.parse(readFileSync(new URL("../"+path,import.meta.url)));}
	catch(e)
{if(e.code!=="ENOENT")throw e;r=JSON.parse(execFileSync("git",["show","HEAD:"+path]));}
	assert.throws(()=>successorPerlTariffPositions(r));
	r.candidate=successorNpmProduct;r.verifier=perlTariffProducer;r.scope="successor-stock-cpan-tariff";
	const ir=leasedClosureFieldReviewedIr({staged: true,...tariffOptions}),caller=readFileSync(new URL("./fixtures/structured-types/tariff-application.pl",import.meta.url),"utf8");
	const direct=perlDirectTicketContract(ir,caller);r.directTickets={ordinary: direct,reviewed: direct};
	assert.throws(()=>perlDirectTicketContract(ir,caller.replace("ticket_serial($input)==$n","1")));
	const lease=structuredClone(ir);lease.declarations.find(d=>d.id==="lean:Owned.newTicket").result.ownership="borrow";
	assert.throws(()=>perlDirectTicketContract(lease,caller));
	delete r.hosted.uploads["second-reviewed"];delete r.hosted.uploads["second-ordinary"];
	const installer=sha256("test cpanm"),frontend=sha256("test frontend");
	r.resolver={reports: {},packages: {},tools: [installer+"  /usr/bin/cpanm",frontend+"  /usr/share/perl5/App/cpanminus/script.pm"]};
	for(const route of ["ordinary","reviewed"])
	{
		const module="LeanBridge::TariffQuotes",pkgs=["component","runtime"].map(role=>{
			const name=role==="runtime"?"LeanBridge-Runtime":"LeanBridge-TariffQuotes",version="0.001";
			return {ecosystem: "cpan",target: "cpan",role,name,version,artifacts: [{path: "archives/"+name+"-"+version+".tar.gz",sha256: r.facts[route].packages[role].archive}],requires: role==="runtime"?[]:[{ecosystem: "cpan",name: "LeanBridge-Runtime",version}]};
		});
		const entries=cpanMirrorEntries(pkgs,module),[comp,rt]=["component","runtime"].map(k=>entries.find(e=>e.role===k));
		const body=entries.map(e=>[e.module,e.version,e.file].join(" ")).join("\n")+"\n";
		const index=sha256("File: 02packages.details.txt\nDescription: Isolated two-archive CPAN acceptance mirror\nLine-Count: 2\n\n"+body);
		const output=[...[comp,rt].flatMap(e=>["--> Working on "+e.module,"Fetching file://<offline-mirror>/authors/id/"+e.file+" ... OK"]),"==> Found dependencies: LeanBridge::Runtime","Successfully installed "+rt.dist,"Successfully installed "+comp.dist,"2 distributions installed"].join("\n");
		const report={entries,source: sha256(canonicalJson(entries)),installer,frontend,requested: [module],installed: [rt.dist,comp.dist],index,output};
		const id=sha256(canonicalJson(report));r.resolver.packages[route]=pkgs;r.resolver.reports[id]=report;
		for(const row of r.observations.filter(x=>x.route===route))row.resolution=id;
	}
	assert.equal(new Set(successorPerlTariffPositions(r)).size,24);
	for(const mutate of [
		x=>{x.observations.pop();}
		, x=>{delete x.observations[0].resolution;}
		, x=>{x.observations[0].resolution=x.observations.at(-1).resolution;}
		, x=>{x.resolver.packages.ordinary[0].artifacts[0].sha256="0".repeat(64);}
		, x=>{x.resolver.tools.pop();}
		, x=>{x.resolver.reports.extra=Object.values(x.resolver.reports)[0];}
		, x=>{x.observations[1].traces.runtime.operation="prebuilt-xs";}
	]){const bad=structuredClone(r);mutate(bad);assert.throws(()=>successorPerlTariffPositions(bad));}
});
