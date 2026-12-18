/** @file Authenticate the particular CPAN suite, resolver request, and runtime selection. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {cpanMirrorEntries,cpanResolverOutcomes} from "./successor-cpan-resolver.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const suites=["perl-callables","perl-collections","perl-structured-callables"];
/**
 * Pin the combined CPAN producer, not any other run with an identically named component.
 *
 * @param suite - Original selected public caller suite.
 * @param run - First attempt of the hosted run.
 * @param job - Original job of that attempt.
 * @param repair - Require the separate fixed product and immutable qualification tag.
 */
export function successorPerlCorpusLane(suite,run,job,repair=false)
{
	assert.ok(suites.includes(suite)&&[run,job].every(x=>Number.isSafeInteger(x)&&x>0));
	if(repair)assert.deepEqual([run,job],[48982489131,150658351825],"Expected the immutable repaired four-ABI CPAN producer");
	return {
		artifactProduct: repair?workshopPackageProduct:"c601940973e36c37c08b118f29538180f435b2ae"
		, verifier: repair?"016fc9f7e5e53c819334dca20258b80c6063f782":"47f527e9c4b86893df25ed06256463df8480bb53"
		, workflow: "candidate-successor-perl-corpus.yml"
		, host: "perl"
		, run
		, job
		, only: suite
		, tag: repair?"repaired-perl-corpus":"unified-perl-corpus"
		, title: repair?"Repaired CPAN module installs on four Perl ABIs":"Stock CPAN module installs across four ABIs and two delivery modes"
		, setup: ["Check out the immutable successor","Prepare stock cpanm and the producer","Verify or build all four interpreters"]
		, execution: "Build twice and install by public module name"
		, scope: (repair?"repaired":"successor")+"-installed-cpan-corpus"
		, requireSuccess: true
		, maxMiB: 280,expectedUploads: suites
	};
}
/**
 * The three suites use the same pass/route/ABI labels. Isolate the correct log interval.
 *
 * @param events - Timestamp-stripped job events.
 * @param suite - Suite whose compact comparison has just been verified.
 * @param hash - Digest of its original comparison.
 */
export function perlSuiteEvents(events,suite,hash)
{
	assert.ok(suites.includes(suite));const end=suite+" checked: "+hash;assert.equal(events.filter(e=>e===end).length,1);
	const before=events.slice(0,events.indexOf(end)),start=before.lastIndexOf("first CPAN builds started");assert.ok(start>=0);
	const span=before.slice(start);
	assert.equal(span.filter(e=>e==="second CPAN builds started").length,1);
	assert.ok(!span.some(e=>/^perl-\S+ checked: /u.test(e)));return span;
}
/**
 * Require the same component/runtime archives in the package-set receipt, the stock mirror and both XS traces.
 *
 * @param record - Captured original cpanm selection.
 * @param packages - Exact verified package pair.
 * @param module - Only the module a downstream user requested.
 * @param events - Tool digests printed by the authenticated runner.
 */
export function checkCpanResolution(record,packages,module,events)
{
	assert.deepEqual(record.requested,[module]);const entries=cpanMirrorEntries(packages,module);
	assert.deepEqual(record.entries,entries);assert.equal(record.source,sha256(canonicalJson(entries)));
	const body=entries.map(e=>[e.module,e.version,e.file].join(" ")).join("\n")+"\n";
	assert.equal(record.index,sha256("File: 02packages.details.txt\nDescription: Isolated two-archive CPAN acceptance mirror\nLine-Count: 2\n\n"+body));
	assert.deepEqual(record.installed,cpanResolverOutcomes(record.output,entries));
	for(const [key,path] of [["installer","/usr/bin/cpanm"],["frontend","/usr/share/perl5/App/cpanminus/script.pm"]])
	{
		assert.match(record[key],/^[a-f0-9]{64}$/u);assert.equal(events.filter(e=>e===record[key]+"  "+path).length,1);
	}
}
