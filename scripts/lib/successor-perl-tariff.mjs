/** @file Require a stock component-only resolution and both XS traces for every installed Tariff application. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {installedPerlTariffPositions} from "./candidate-perl-tariff-cells.mjs";
import {perlTariffModule} from "./candidate-perl-tariff.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
import {managedExchangeContract} from "./candidate-exchange-placements.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const perlTariffProducer="55e646acd4c08a48c1c469721824b6120b8260ce";
export const repairedPerlTariffProducer="d34f619632956590790326b2831372ccfd5acf75";
/**
 * Verify public calls on the Ticket itself, distinct from the callback argument and callback result.
 *
 * @param ir - Binding IR opened from the installed Tariff distribution.
 * @param program - The pinned Perl application whose Ticket checkpoints were observed.
 */
export function perlDirectTicketContract(ir,program)
{
	const contract=managedExchangeContract(ir);
	const markers=[
		"for my $n (42,71)"
		, "my $input=LeanBridge::TariffQuotes::new_ticket($n)"
		, "my $reply=LeanBridge::TariffQuotes::new_ticket($n+1)"
		, "LeanBridge::TariffQuotes::exchange_ticket($input,$cb)==$n+1"
		, "LeanBridge::TariffQuotes::ticket_serial($input)==$n && LeanBridge::TariffQuotes::ticket_serial($recovery)==800"
		, "$input->close; $reply->close; $recovery->close;"
	];
	for(const marker of markers)assert.ok(program.includes(marker),marker);
	return {resource: contract.resource,make: contract.make,serial: contract.serial};
}
/**
 * Join each stock-CPAN installation to its route's original linked package set.
 *
 * @param r - Authenticated successor receipt, including both independent builds.
 * @param repair - Use the distinct current product and its own tagged producer.
 */
export function successorPerlTariffPositions(r,repair=false)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.hosted.attempt],[1,repair?"repaired-stock-cpan-tariff":"successor-stock-cpan-tariff",repair?workshopPackageProduct:successorNpmProduct,repair?repairedPerlTariffProducer:perlTariffProducer,1]);
	assert.ok([r.hosted.run,r.hosted.job].every(n=>Number.isSafeInteger(n)&&n>0));
	const pins=r.hosted.uploads;assert.deepEqual(Object.keys(pins).sort(),["control","first-ordinary","first-reviewed"]);
	assert.equal(new Set(Object.values(pins).map(p=>p.upload)).size,3);
	for(const [key,p] of Object.entries(pins))
	{
		assert.ok([p.upload,p.bytes].every(n=>Number.isSafeInteger(n)&&n>0));assert.ok(p.bytes<=(key==="control"?16:200)*2**20);
		assert.match(p.digest,/^sha256:[0-9a-f]{64}$/u);
	}
	for(const h of [r.log,r.comparison])assert.match(h,/^[0-9a-f]{64}$/u);
	const keys=installedPerlTariffPositions(r),resolver=r.resolver,used=new Set(),routes=["ordinary","reviewed"];
	assert.deepEqual(Object.keys(resolver.packages).sort(),routes);
	assert.equal(resolver.tools.length,2);
	for(const route of routes)
	{
		assert.deepEqual(r.directTickets[route],{resource: "lean:Owned.Ticket",make: "lean:Owned.newTicket",serial: "lean:Owned.ticketSerial"});
		for(const p of resolver.packages[route])assert.equal(p.artifacts[0].sha256,r.facts[route].packages[p.role].archive);
	}
	for(const x of r.observations)
	{
		const proof=resolver.reports[x.resolution];assert.ok(proof);assert.equal(x.resolution,sha256(canonicalJson(proof)));
		if(!used.has(x.route+"/"+x.resolution))checkCpanResolution(proof,resolver.packages[x.route],perlTariffModule,resolver.tools);
		used.add(x.route+"/"+x.resolution);
	}
	assert.deepEqual(Object.keys(resolver.reports).sort(),[...new Set(r.observations.map(o=>o.resolution))].sort());
	return [...keys,...["ordinary-source","reviewed-ir"].flatMap(route=>["parameter","result"].map(site=>["perl","resource",route,site].join("/")))].sort();
}
