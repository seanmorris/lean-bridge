/** @file Bind the public Perl primitive caller to its installed ABI and actual callback comparisons. */
import assert from "node:assert/strict";
import { access,readFile,rename } from "node:fs/promises";
import { join } from "node:path";
import { sha256 } from "../../src/capsule/node.mjs";
import { callablePrimitives } from "../../tests/helpers/callable-fixture.mjs";
import { assertCheckedRecordPerlIdentity } from "../../tests/helpers/checked-record-perl-install.mjs";
import { callableCorpusPositions } from "./candidate-callable-positions.mjs";
import { runVerifiedPerlInstall } from "./candidate-perl-proof.mjs";

const titles=["installed Perl callbacks and returned closures preserve all nineteen primitives on both source paths","fresh Lean rejects changed reviewed callback and returned-closure signatures before linking"];

/**
 * Refuse partial, skipped or failed TAP even when the install passed.
 *
 * @param tap - Terminal TAP for both original candidate tests.
 */
export function checkPerlCallableTap(tap)
{
	assert.ok(tap.startsWith("TAP version 13\n"));assert.doesNotMatch(tap,/^not ok |^Bail out!|# (?:SKIP|TODO)\b/gmu);
	assert.deepEqual(tap.match(/^ok \d+ - .*$/gmu),titles.map((t,i)=>"ok "+(i+1)+" - "+t));
	assert.deepEqual(tap.match(/^# Subtest: .*$/gmu),titles.map(t=>"# Subtest: "+t));
	assert.match(tap,/\n1\.\.2\n# tests 2\n# suites 0\n# pass 2\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n# duration_ms [\d.]+\n$/u);
}

/**
 * A listed signature is not a runtime witness. Require the unchanged caller's
 * comparisons, refusals and recovery, including a real comparison for Unit.
 * This fixture doesn't test an escaped host callback; don't infer its lifetime.
 *
 * @param ir - Verified binding IR from the installed CPAN component.
 * @param source - The public Perl program actually executed.
 */
export function perlPrimitivePositions(ir,source)
{
	const need=s=>assert.ok(source.includes(s),"Missing Perl caller witness: "+s);
	for(const s of ["use LeanBridge::Callables;"
		, "word_bits() == 64"
		, "for my $case (@cases)"
		, "('call', 'twice', 'make')"
		, "check(!defined($value), 'Unit')"
		, "for my $index (0 .. $#$values)"
		, "my $result = $call->($value, sub { ++$invocations; check(encode($type, $_[0]) eq $expected, 'callback input'); return $other; });"
		, "check($invocations == 1 && encode($type, $result) eq $changed"
		, "$closure = $make->($value)"
		, "$closure->call($true, $other)) eq $expected"
		, "$closure->call($false, $other)) eq $changed"
		, "for my $bad (@$bad_values)"
		, "rejected(sub { $twice->($value, sub { ++$calls; $bad }) }, $expected)"
		, "rejected(sub { $make->($bad) }, $expected)"
		, "rejected(sub { $closure->call($false, $bad) }, $expected)"
		, "'failed callback must suppress later invocations'"
		, "'recovery'"
		, "'original exception object'"
		, "'closed closure'"
		, "rejected(sub { $closure->call($false, $value) }, qr/closed/)"
		, "18446744073709551615"
		, "-9223372036854775808"
		, "'9' x 1234"
		, "16 * 1024 * 1024 + 1"]) need(s);
	return callableCorpusPositions(ir,true,shape=>need("['"+shape+"', '"+(shape==="float64" ? "float" : shape)+"', "));
}

/**
 * Check the full caller result against a separately probed interpreter and
 * BOTH archive install receipts, not a job name or the default system Perl.
 *
 * @param configuration - Pinned version and threaded/unthreaded choice.
 * @param interpreter - The executable identity independently probed on this run.
 * @param result - Decoded JSON printed by the unchanged public caller.
 * @param abis - Runtime and component install-receipt ABI records in that order.
 */
export function checkPerlPrimitiveResult(configuration,interpreter,result,abis)
{
	assert.equal(interpreter.configuration,configuration);assertCheckedRecordPerlIdentity(configuration,interpreter.identity);
	assert.match(interpreter.executableSha256,/^[a-f0-9]{64}$/u);
	assert.deepEqual([result.schemaVersion,result.wordBits,result.hostVersion],[1,64,interpreter.identity.version]);
	const abi=result.abi;assert.deepEqual(abis,[abi,abi]);
	for(const k of ["archname","useithreads","usemultiplicity","ivsize","ptrsize"]) assert.equal(abi[k],interpreter.identity[k]??"");
	assert.equal(abi.api_version,configuration.split(".")[1]);
	const compact=JSON.stringify(Object.fromEntries(Object.keys(abi).sort().map(k=>[k,abi[k]])));
	assert.equal(sha256(compact),result.abiKey);
	assert.deepEqual(result.primitives.map(p=>p.primitive),callablePrimitives.map(([,shape])=>shape));
	for(const p of result.primitives)
	{
		assert.ok(Number.isSafeInteger(p.checks) && p.checks>100);
		assert.ok(Number.isSafeInteger(p.validCases) && p.validCases>=(p.primitive==="unit" ? 1 : 2));
		assert.ok(Number.isSafeInteger(p.rejectedCases) && p.rejectedCases>=3);
	}
	assert.ok(Number.isSafeInteger(result.checks) && result.checks>result.primitives.reduce((n,p)=>n+p.checks,0));
}

/**
 * Run the same Perl program before and after moving the entire installation.
 *
 * @param input - Archive pair, candidate helpers and a single selected install.
 */
export function runPerlCallableInstall(input)
{
	const {configuration,command,caller}=input;
	return runVerifiedPerlInstall(input,"LeanBridge::Callables",async({root,env,runCopied,interpreter,abis})=>{
		const first=await runCopied(command,["consumer.pl"],root,env);assert.equal(first.stderr,"");
		const result=JSON.parse(first.stdout);checkPerlPrimitiveResult(configuration,interpreter,result,abis);
		const moved=root+"-relocated",prefix=join(moved,"installed");
		await assert.rejects(access(moved),{code: "ENOENT"});await rename(root,moved);
		await assert.rejects(access(root),{code: "ENOENT"});assert.deepEqual(await readFile(join(moved,"consumer.pl")),caller);
		const second=await runCopied(command,["consumer.pl"],moved,{...env,PERL5LIB: join(prefix,"lib/perl5")});
		assert.equal(second.stderr,"");assert.equal(second.stdout,first.stdout);await assert.rejects(access(root),{code: "ENOENT"});
		return {prefix,observation: {result,stdout: sha256(first.stdout),relocatedStdout: sha256(second.stdout),relocated: true}};
	});
}
