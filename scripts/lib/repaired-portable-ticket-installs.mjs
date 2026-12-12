/** @file Validate each actual installer graph and the distinct field, Ticket and ownership observations. */
import assert from "node:assert/strict";
import {basename} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {portableExchangeHosts} from "./candidate-portable-exchange.mjs";
const wrap={python: "c9b374d39b4fd23a30eae2f4f150ed33a887b1ad7c5677244b3b055dc2c5eb09",ruby: "4ebd312d75a6dc0079588dbe779505ce293bd6d1cbf6100bc933dad2cb345b41"};
const digest=h=>assert.match(h,/^[0-9a-f]{64}$/u);
/**
 * Authenticate the saved transcripts using the separately checked exchange and field reports.
 * Older controls do not return positions and cannot be passed off as current installations.
 *
 * @param parent - Authenticated portable package, original applications, tools and leases.
 * @param fields - Same-package field reports, from the independent field job or current producer.
 * @param receipt - Independent stock pip, RubyGems and Cargo installs.
 * @param historical - Runs of the older controls never qualify the repaired product.
 */
export function checkNamedPortableTickets(parent,fields,receipt,historical)
{
	assert.deepEqual([receipt.scope,receipt.candidate,receipt.parent],[historical?"historical-named-portable-ticket-installs":"repaired-named-portable-ticket-installs",parent.candidate,sha256(canonicalJson(parent))]);
	assert.deepEqual(Object.keys(receipt.rows).sort(),["ordinary","reviewed"]);
	for(const [route,groups] of Object.entries(receipt.rows))
	{
		assert.deepEqual(Object.keys(groups).sort(),["python","ruby","rust"]);const packed=parent.packed[route];
		for(const [host,[target,ext]] of Object.entries(portableExchangeHosts))
		{
			const rows=groups[host],f=parent.callers[host].facts[route][host],p=packed.packages[target],field=fields[host].rows[route];
			assert.equal(field.archive,p.archive);assert.equal(rows.length,host==="python"?2:1);
			for(const [i,{version,tool,witness: w}] of rows.entries())
			{
				const prior=f.floors[i],client=field.floors[i];digest(tool);
				assert.deepEqual([w.archive,w.bounds,w.observations.map(x=>x.relocated)],[p.archive,client.program,[false,true]]);
				if(host==="ruby")assert.ok(version.startsWith("ruby 3.3.12 "));else assert.equal(version,prior.version);
				const [before,after]=w.observations;assert.deepEqual(after.outputs,before.outputs);
				const [main,bounds,observer]=before.outputs;assert.deepEqual(client.runs,[bounds,bounds]);
				const g=w.resolution;
				if(host==="rust")
				{
					assert.deepEqual([w.inner,w.source,w.application,w.observer,w.registry,w.sourceRemoved],[p.manifest,f.ticket,f.program,f.observer,parent.vendor[route].archive,true]);
					assert.deepEqual([main,observer,before.outputs.length],[prior.rustTicket.first,"held:"+prior.held+"\nidentities:"+prior.ownership.join(",")+"\n",3]);
					assert.deepEqual(g.requested,["tariff-quotes=1.0.0"]);assert.equal(g.source,"registry+https://github.com/rust-lang/crates.io-index");
					assert.equal(g.selected["tariff-quotes-1.0.0"],p.archive);assert.equal(Object.keys(g.selected).length,parent.vendor[route].packages+1);
					assert.deepEqual(Object.keys(w.executables).sort(),["bounds","consumer","observed"]);for(const d of [w.lock,w.manifest,...Object.values(g.selected),...Object.values(w.executables)])digest(d);
					continue;
				}
				assert.deepEqual([w.interpreter,w.source,before.outputs.length],[tool,wrap[host],2]);
				const support=Object.fromEntries([["application",f.program],["observer",f.observer],["tickets",f.ticket]].map(([k,v])=>[k+"."+ext,v]));assert.deepEqual(w.support,support);
				assert.deepEqual(main.trimEnd().split("\n").map(s=>JSON.parse(s)),[prior.ownership,prior.ticketOwnership]);
				if(host==="python")
				{
					assert.deepEqual([w.inner,w.resolvedOffline,w.version,w.requires,w.dependency],[p.manifest,true,version.slice(7),p.requires,prior.dependency]);
					assert.deepEqual(g.requested,["tariff-quotes==1.0.0"]);const d=prior.dependency;
					assert.deepEqual(g.selected,[{name: "tariff-quotes",version: "1.0.0",file: basename(p.artifacts[0].path),sha256: p.archive,requested: true},...d?[{name: "typing-extensions",version: d.version,file: d.archive,sha256: d.sha256,requested: false}]:[]]);
				}
				else
				{
					assert.deepEqual([g.requested,g.selected,g.version,g.file,g.archive,g.manager],[["tariff-quotes=1.0.0"],"tariff-quotes","1.0.0",basename(p.artifacts[0].path),p.archive,"gem"]);
				}
			}
		}
	}
}
