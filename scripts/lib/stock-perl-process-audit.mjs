/** @file Compare offline CPAN installations with the authenticated distribution and runtime traces. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {installedPerlCheckedCases} from "./perl-checked-keys.mjs";
import {checkStockPerlCheckedReceipt} from "./stock-perl-checked-installs.mjs";

const hash=value=>sha256(canonicalJson(value));
const read=name=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+name+".json",import.meta.url));

/**
 * CPAN writes per-install bookkeeping for two distributions. Preserve all
 * five digests per mode in authenticated path order. No loadable file,
 * byte count, MYMETA, XS trace or application observation may vary.
 *
 * @param expected - Copy of an authenticated stock application receipt.
 * @param fresh - New stock report, only present during collection.
 * @param retained - Per-install hashes used for offline reconstruction.
 */
function replayMetadata(expected,fresh,retained)
{
	const metadata=[];
	for(const [i,execution] of expected.executions.entries())
		for(const [j,trace] of execution.traces.entries())
		{
			const files=trace["installed-files"];
			const paths=Object.keys(files).filter(p=>/\/(?:\.meta\/[^/]+\/install\.json|\.packlist|perllocal\.pod)$/u.test(p)).sort();
			assert.equal(paths.length,5);
			const actual=fresh?.executions[i].traces[j]["installed-files"];
			const digests=actual?paths.map(p=>actual[p].sha256):retained[metadata.length];
			assert.equal(digests.length,paths.length);
			for(const [k,path] of paths.entries())
			{
				assert.match(digests[k],/^[a-f0-9]{64}$/u);
				files[path].sha256=digests[k];
			}
			execution.client.installs[j].files=hash(files);
			metadata.push(digests);
		}
	return metadata;
}

/**
 * Reconstruct each guarded checked callback and revalidate the full stock
 * installation, including both XS modes on every supported interpreter.
 *
 * @param source - Canonical report reader or previously collected audit.
 */
export async function perlCheckedProcessAudit(source)
{
	const control=await read("perl-checked-control"),repair=await read("perl-checked-installs");
	const positions=installedPerlCheckedCases(control,repair,new Set());
	const collect=typeof source==="function",reports={};
	for(const [stage,raw] of [["control",control],["repair",repair]])
		for(const [key,{opened,stock}] of Object.entries(JSON.parse(raw).records))
		{
			const name=key+"-"+stage+"-stock",expected=structuredClone(stock);
			const fresh=collect?await source(name):null;
			const metadata=replayMetadata(expected,fresh,collect?null:source.reports[name].metadata);
			if(collect)assert.deepEqual(fresh,expected,name);
			checkStockPerlCheckedReceipt(expected,opened,stock.product,stock.kind,stock.route);
			reports[name]={baseline: hash(stock),metadata,observed: hash(expected)};
		}
	const receipt={suite: "perl-checked",positions,reports};
	if(!collect)assert.deepEqual(receipt,source);
	return receipt;
}
