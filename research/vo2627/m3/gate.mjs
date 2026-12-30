/**
 * Package preflight for source spelling and signature checks. It cannot
 * install or authorize any runtime. All receipts are reproducible from
 * trusted compiler inputs and an independently chosen policy.
 *
 * @file
 */
import { readFileSync } from "node:fs";
import { compareEvidence } from "../m2/diagnose.mjs";
import { canonical, digest, fail } from "./common.mjs";
import { authority } from "./contract.mjs";
import { generatorIdentity, runGenerator } from "./generators.mjs";
import { hostSymbols } from "./symbols.mjs";
import { sourceSurface } from "./surface.mjs";

const schema = digest(readFileSync(new URL("binding-ir-closed.schema.json", import.meta.url)));
const hash = value => digest(canonical(value));

/**
 * Only the caller's trusted configuration selects exports and override
 * pins. A reviewed document cannot supply new approvals in-band.
 *
 * @param compiler - Freshly compiled facts with input pins.
 * @param request - Route, host and optional independent review.
 * @param policy - Authorized selection of exports and public spellings.
 */
export function planPackage(compiler, request, policy = {})
{
	const { route, profile, review } = request;
	const reviewed = route === "reviewed";
	const fields = reviewed ? "profile,review,route" : "profile,route";
	if((!reviewed && route !== "ordinary") || Object.keys(request).sort().join() !== fields)
		fail("route", "request", "Expected a source route and only its required inputs");
	const generator = generatorIdentity(profile);
	const admission = authority(compiler, policy);
	const ir = admission.verify(reviewed ? review : admission.encoded);
	const symbols = hostSymbols(profile, ir.bindings);
	const surface = sourceSurface(ir);
	const plan = {
		schemaVersion: 1, kind: "closed-copy-source-plan", route, generator
		, irVersion: ir.schemaVersion, irKind: ir.kind, ir: digest(admission.encoded)
		, schema
		, compiler: admission.evidence
		, review: reviewed ? digest(review) : null
		, bindings: hash(ir.bindings), symbols: hash(symbols), surface: hash(surface)
	};
	return { plan, surface, symbols };
}

/**
 * Regenerate in memory. With a saved receipt, check its complete input
 * section before invoking a generator, then compare every output digest.
 *
 * @param compiler - New trusted run.
 * @param request - Source route, host and review where applicable.
 * @param policy - Independently approved options.
 * @param saved - Optional canonical receipt being replayed.
 */
export async function checkPackage(compiler, request, policy, saved)
{
	const { plan, surface, symbols } = planPackage(compiler, request, policy);
	let previous;
	if(saved !== undefined)
	{
		if(typeof saved !== "string" || Buffer.byteLength(saved) > 1 << 20)
			fail("receipt", "receipt", "Expected a canonical source receipt");
		previous = JSON.parse(saved);
		if(!previous || Object.keys(previous).sort().join() !== "outputs,plan" || saved !== canonical(previous))
			fail("receipt", "receipt", "Noncanonical or incomplete source receipt");
		compareEvidence(plan, previous.plan);
	}
	const text = await runGenerator(plan.generator.id, surface, symbols);
	const outputs = Object.fromEntries(Object.entries(text).map(([file, content]) => [file, digest(content)]));
	const receipt = { plan, outputs };
	if(previous) compareEvidence(receipt, previous);
	return canonical(receipt);
}
