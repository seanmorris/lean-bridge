/** @file Compare offline CPAN installations with the authenticated distribution and runtime traces. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {installedPerlCheckedCases} from "./perl-checked-keys.mjs";
import {checkStockPerlCheckedReceipt} from "./stock-perl-checked-installs.mjs";
import {installedPerlDirectSubtypeCases} from "./perl-direct-subtype-keys.mjs";
import {installedPerlEnvelopeCases} from "./perl-envelope-keys.mjs";
import {checkStockPerlDirectSubtypeReceipt} from "./stock-perl-direct-subtype-installs.mjs";
import {checkStockPerlEnvelopeReceipt} from "./stock-perl-envelope-installs.mjs";
import {installedPerlCursorCases} from "./perl-cursor-keys.mjs";
import {installedPerlPairCases} from "./perl-pair-keys.mjs";
import {checkStockPerlCursorReceipt} from "./stock-perl-cursor-installs.mjs";
import {checkStockPerlPairReceipt} from "./stock-perl-pair-installs.mjs";

const hash=value=>sha256(canonicalJson(value));
const read=name=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+name+".json",import.meta.url));

/**
 * CPAN writes two records per distribution and one shared perllocal.pod.
 * Preserve the digests in authenticated path order. No loadable file,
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
		for(const [j,trace] of (execution.runs??execution.traces).entries())
		{
			const files=execution.runs?trace.files:trace["installed-files"];
			const paths=Object.keys(files).filter(p=>/\/(?:\.meta\/[^/]+\/install\.json|\.packlist|perllocal\.pod)$/u.test(p)).sort();
			assert.equal(paths.length,expected.scope==="independent-cpan-host-field-installations"?7:5);
			const actual=execution.runs?fresh?.executions[i].runs[j].files:fresh?.executions[i].traces[j]["installed-files"];
			const digests=actual?paths.map(p=>actual[p].sha256):retained[metadata.length];
			assert.equal(digests.length,paths.length);
			for(const [k,path] of paths.entries())
			{
				assert.match(digests[k],/^[a-f0-9]{64}$/u);
				files[path].sha256=digests[k];
			}
			const row=execution.runs?trace.row:execution.client.installs[j];
			row.files=hash(files);
			metadata.push(digests);
		}
	return metadata;
}

/**
 * Reconstruct each guarded CPAN application and revalidate the full stock
 * installation, including both XS modes on every supported interpreter.
 *
 * @param suite - CPAN family whose two pinned receipts supply the comparison.
 * @param source - Canonical report reader or previously collected audit.
 */
export async function perlProcessAudit(suite,source)
{
	const validators={
		"perl-checked": [installedPerlCheckedCases,checkStockPerlCheckedReceipt]
		, "perl-direct-subtype": [
			installedPerlDirectSubtypeCases,checkStockPerlDirectSubtypeReceipt
		]
		, "perl-envelope": [installedPerlEnvelopeCases,checkStockPerlEnvelopeReceipt]
		, "perl-cursor": [installedPerlCursorCases,checkStockPerlCursorReceipt]
		, "perl-pair": [installedPerlPairCases,checkStockPerlPairReceipt]
	};
	assert.ok(Object.hasOwn(validators,suite));
	const [admit,validate]=validators[suite];
	const control=await read(suite+"-control"),repair=await read(suite+"-installs");
	const positions=admit(control,repair,new Set());
	const collect=typeof source==="function",reports={};
	for(const [stage,raw] of [["control",control],["repair",repair]])
	{
		const {records,stock: applications}=JSON.parse(raw);
		for(const key of Object.keys(applications??records))
		{
			const {opened}=records[key],stock=applications?applications[key]:records[key].stock;
			const prefix=suite==="perl-checked"?"":suite.slice(5)+"-";
			const name=prefix+key+"-"+stage+"-stock",expected=structuredClone(stock);
			const fresh=collect?await source(name):null;
			const metadata=replayMetadata(expected,fresh,collect?null:source.reports[name].metadata);
			if(collect)assert.deepEqual(fresh,expected,name);
			if(suite==="perl-checked")validate(expected,opened,stock.product,stock.kind,stock.route);
			else if(suite==="perl-pair")validate(expected,opened,records.peer.opened,stock.product,stock.route);
			else validate(expected,opened,stock.product,stock.route);
			reports[name]={baseline: hash(stock),metadata,observed: hash(expected)};
		}
	}
	const receipt={suite,positions,reports};
	if(!collect)assert.deepEqual(receipt,source);
	return receipt;
}
