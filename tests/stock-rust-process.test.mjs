/** @file Successful installed Rust applications must not hide diagnostics, including shutdown failures, behind valid stdout. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {runCheckedStockChild} from "../scripts/lib/stock-checked-child.mjs";
test("runtime checker rejects zero-exit stderr and shutdown diagnostics while preserving valid stdout",()=>{
	const run=source=>runCheckedStockChild(process.execPath,["-e",source],process.cwd(),{});assert.equal(run('process.stdout.write("valid")'),"valid");for(const source of ['process.stdout.write("valid");process.stderr.write("hidden runtime failure")','process.stdout.write("valid");process.on("exit",()=>process.stderr.write("ignored destructor failure"))'])assert.throws(()=>run(source),/stock application emitted stderr/u);assert.throws(()=>run('process.stdout.write("valid");process.exitCode=1'));assert.throws(()=>run('process.kill(process.pid,"SIGTERM")'));
});
test("all three standalone Rust application boundaries use strict execution without imposing empty stderr on Cargo",()=>{
	for(const name of ["dials","journal","pair"])
	{
		const source=readFileSync(new URL("../scripts/stock-rust-"+name+"-host.mjs",import.meta.url),"utf8");assert.ok(source.includes('import {runCheckedStockChild} from "./lib/stock-checked-child.mjs"'));assert.equal((source.match(/stdout=runCheckedStockChild\(/gu)??[]).length,1);assert.doesNotMatch(source,/stdout=run\(join\(app/u);assert.match(source,/cargoRun=.*run\(cargo/u);
	}
});
test("the original Rust programs have no successful-path stderr or caught-panic reporting contract to suppress",()=>{
	for(const path of ["native-sync-io-clients/consumer.rs","native-immediate-cursor/consumer.rs","rust-host-record/consumer.rs","candidate-rust-journal/observations.rs","candidate-rust-immediate/observations.rs"])
	{
		const source=readFileSync(new URL("./fixtures/"+path,import.meta.url),"utf8");assert.doesNotMatch(source,/catch_unwind|set_hook|eprintln!|eprint!|io::stderr/u);
	}
});
