/** @file Admit wheel, gem and crate cases only after the original installation and ownership observations agree. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {portableExchangeHosts,portableRustSource} from "./candidate-portable-exchange.mjs";

const hash=o=>sha256(canonicalJson(o)),routes=["ordinary","reviewed"],name="portable-exchange";
const releases=["2ad041532ba71f0f37a42301c66a1eb0b9a0aa7564e8ee4afd9672452a55d3b9","8da2cc83111a426cb6dff722d03eda7b901e291233bd5c0586d75392d78fcf99"];
const places=["resource/parameter","resource/result","resource/callback-parameter","resource/callback-result","callback/result","callback/callback-parameter","callback/callback-result","closure/field","closure/parameter"];
/**
 * Credit one position per language and authoring route, not per interpreter, install or moved executable.
 *
 * @param exact - Current accepted cells, untouched if any join fails.
 * @param ledger - Release and upload pins.
 * @param read - Original compact replay reader.
 */
export function addPortableExchangeCells(exact,ledger,read)
{
	const pin=ledger.portableExchange;if(!pin) return 0;
	const bytes=read(name),r=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(r));assert.equal(sha256(bytes),pin.sha256);
	assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([ledger.candidate,r.candidate,r.scope,r.schemaVersion,r.verifier,r.run,r.job,r.attempt,r.conclusion],[corpusCandidate,corpusCandidate,"installed-"+name,1,"8bbfc6432f91689d55340f338f57b0b7dbd4ae76",48163093146,147820575542,1,"success"]);
	assert.deepEqual(r.pins,pin.uploads);assert.deepEqual(r.unavailable,[]);assert.deepEqual(Object.keys(r.callers).sort(),Object.keys(portableExchangeHosts));
	assert.equal(r.log,"7007491f7b64a0ccf82bba880295c2d1c2127b8b4f2cc5e46c5c8cfa166e456a");
	assert.equal(hash(r.pins),"77fda305f1e05cbd6af74e3edd433de48e1e1f8d8c128a1eaac52546fe45861f");
	assert.equal(hash(r.inputs),"bed92ef916cc1d0caa80887bff4328d15c8aa4053604f407039e32bf26bbaa58");
	assert.equal(hash(r.comparisons),"c2b227d61381c1e8ed8b232ff572e0d9e3cc1a5ad040ddbb83a9d5785967563f");
	assert.equal(hash(r.vendor),"34e27df4c86386fcf7ebb7e25d7e22945427544085c8339e97abdb5230697e98");
	assert.deepEqual(r.vendor.ordinary,r.vendor.reviewed);assert.deepEqual(Object.keys(r.packed).sort(),routes);
	const pending=new Set(),idle=[1,1,1,1,1,1,0];
	for(const [i,route] of routes.entries())
	{
		const p=r.packed[route];assert.equal(p.route,route);assert.equal(hash(p),releases[i]);
		for(const [host,[target,ext]] of Object.entries(portableExchangeHosts))
		{
			const group=r.callers[host],facts=group.facts[route];assert.equal(group.report,r.comparisons[host]);assert.deepEqual(Object.keys(facts),[host]);
			const f=facts[host],pkg=p.packages[target],source=s=>r.inputs["tests/fixtures/structured-types/tariff-"+s+"."+ext];
			assert.deepEqual([f.host,f.route,f.tree,f.receipt,f.archive,f.program,f.observer,f.ticket],[host,route,p.tree,p.receipt,pkg.archive,source("application-function"),source("incoming-observer"),host==="rust"?portableRustSource:source("ticket-application")]);
			assert.deepEqual(f.positions,places);assert.equal(f.floors.length,host==="python"?2:1);
			assert.equal(new Set(f.floors.map(v=>v.tool)).size,f.floors.length);
			for(const [j,v] of f.floors.entries())
			{
				assert.match(v.tool,/^[a-f0-9]{64}$/u);assert.equal(v.dependency,null);
				if(host==="rust")
				{
					assert.equal(v.version,"rustc 1.90.0 (1159e78c4 2025-09-14)");assert.ok(v.held>0);assert.deepEqual(v.ownership,[0,0,0,0,0,0,0]);
					assert.equal(v.rustTicket.program,f.ticket);assert.equal(v.rustTicket.first,"transferred=[1, 43, 72, 4294967294]; rejected=4; recovered=4\n");assert.equal(v.rustTicket.second,v.rustTicket.first);
				}
				else
				{
					if(host==="python") assert.equal(v.version,"Python "+["3.11.18","3.12.16"][j]);else assert.match(v.version,/^ruby 3\.3\.12 /u);
					assert.equal(v.rustTicket,null);assert.deepEqual(v.ownership,idle);assert.deepEqual(v.ticketOwnership,idle);
				}
			}
			for(const s of places)
			{
				const [shape,position]=s.split("/"),key=[host,shape,i?"reviewed-ir":"ordinary-source",position].join("/");
				assert.ok(!exact.has(key) && !pending.has(key),key);pending.add(key);
			}
		}
	}
	assert.equal(hash(r.callers),"ef6270078e7497ca252286f5220a352aba4b4c76f2531f1695b4f4f284723211");
	assert.equal(pending.size,54);for(const k of pending) exact.set(k,{evidence: name,voComment: pin.voComment});return pending.size;
}
