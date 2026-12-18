/** @file Check the package-manager graph and the original managed field callers independently of which worker ran them. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {callbackJvmLibraries} from "./candidate-callback-maven-mirror.mjs";
import {checkManagedFieldCalls,fieldConsumers} from "./candidate-managed-fields.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const targets={dotnet: "nuget",jvm: "maven",php: "php-native"};
const pom='<project xmlns="http://maven.apache.org/POM/4.0.0"><modelVersion>4.0.0</modelVersion><groupId>client</groupId><artifactId>tasks</artifactId><version>1</version><dependencies><dependency><groupId>org.leanbridge</groupId><artifactId>tariff-quotes</artifactId><version>1.0.0</version></dependency></dependencies></project>';
/**
 * Bind the resolver graph to the exact component and its declared third-party dependencies.
 *
 * @param group - Managed toolchain group.
 * @param r - Resolver facts observed from its real project.
 * @param pack - Independently authenticated component release descriptor.
 */
export function checkTicketResolution(group,r,pack)
{
	if(group==="php")assert.deepEqual(r,{archive: pack.archive,direct: {[pack.name]: "1.0.0"},resolved: {[pack.name]: "1.0.0","brick/math": "1.0.0"}});
	else if(group==="jvm")
	{
		const descriptor=pack.artifacts.find(a=>a.path.endsWith(".pom")).sha256;
		assert.deepEqual(r,{direct: [pack.name+":1.0.0"],project: sha256(pom),descriptor,files: {"org/leanbridge/tariff-quotes/1.0.0/tariff-quotes-1.0.0.jar": pack.archive,...callbackJvmLibraries}});
	}
	else
	{
		assert.equal(group,"dotnet");const key=pack.name+"/1.0.0",sha=r.libraries[key];assert.match(sha,/^[a-zA-Z0-9+/]{86}==$/u);
		assert.deepEqual(r,{direct: {[pack.name]: {target: "Package",version: "[1.0.0, 1.0.0]"}},archive: pack.archive,libraries: {[key]: sha},compile: Object.keys(pack.api),runtime: Object.keys(pack.api)});
	}
}
/**
 * A historical control repeats the independent four-client observations, but supplies no repaired product credit.
 *
 * @param raw - Original previous release evidence, not a same-named package from elsewhere.
 * @param r - Results from the attached local installations.
 */
export function checkHistoricalTicketInstalls(raw,r)
{
	const digest=sha256(raw),old=JSON.parse(raw);assert.equal(digest,"cf41529ac5789876d3b7914e382792667fd858dfbbff1e60da45e86a892defab");
	assert.deepEqual([r.scope,r.parent,Object.keys(r.rows).sort()],["historical-managed-ticket-installs",digest,["ordinary","reviewed"]]);
	for(const [route,groups] of Object.entries(r.rows))
	{
		const p=old.packed[route];assert.deepEqual(Object.keys(groups).sort(),Object.keys(targets).sort());
		for(const [group,record] of Object.entries(groups))
		{
			const pack=p.packages[targets[group]],prior=old.fields.reports[group],row=record.rows[route];assert.deepEqual(Object.keys(record.rows),[route]);
			assert.deepEqual([record.scope,record.schemaVersion,record.candidate,record.toolsProduct,record.verifier,record.group,record.original,record.sources],["historical-installed-ticket-control",1,old.candidate,workshopPackageProduct,null,group,digest,prior.sources]);
			assert.deepEqual([row.tree,row.receipt,row.component,row.archive],[p.tree,p.receipt,p.component,pack.archive]);checkTicketResolution(group,row.resolution,pack);
			assert.deepEqual(Object.keys(row.facts).sort(),fieldConsumers[group]);
			for(const h of fieldConsumers[group])
			{
				checkManagedFieldCalls(h,row.facts[h],p,old,prior.sources);
				assert.deepEqual(row.facts[h].runs,prior.rows[route].facts[h].runs);
			}
		}
	}
}
