/** @file Check a frozen release with the corrected Perl client in another clean checkout. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [client, gates, out] = process.argv.slice(2);
assert.ok(client && gates && out, "Expected CLIENT_CHECKOUT CPAN_GATES NEW_DIRECTORY");
const clients = "integrations/guarantees/consumers";
const fromProducer = file => import(pathToFileURL(resolve(clients, file)));
const { bridgeRevision } = await fromProducer("fixture-source.mjs");
const revision = bridgeRevision();
assert.equal(revision, "8317eb30c2c191a180b4953e1c9198fc55fd2543");
const clientRoot = resolve(client);
const previous = process.cwd();
try
{
	process.chdir(clientRoot);
	assert.equal(bridgeRevision(), "337c4f58f9f94326255593c2811bc9b1e89827c2");
}
finally
{ process.chdir(previous); }

const { collectTarget } = await fromProducer("collect-target.mjs");
const run = (script, ...args) => {
	assert.equal(script, "cpan");
	return JSON.parse(execFileSync(process.execPath, [resolve(clientRoot, clients, "cpan.mjs"), ...args], {
		cwd: clientRoot, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"]
	}));
};
const report = await collectTarget("cpan", resolve(gates), resolve(out), { revision, run });
console.log(JSON.stringify(report, null, 2));
if(report.issues.length) process.exitCode = 1;
else assert.equal(report.matches.length, 8);
