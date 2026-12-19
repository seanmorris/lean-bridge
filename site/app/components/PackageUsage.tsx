/**
 * Show the path from a Lean module to application code for a demo that runs
 * a generated package: the source, the build, the generated API and a caller.
 *
 * @file
 */

import { useEffect, useMemo, useState } from "react";
import { highlightSource } from "../../../demos/shared/proof-services.mjs";
import { assetHref } from "../urls";
import { demoBySlug } from "./DemoIntro";
import "./demo-frame.css";

/** Text fetched from the demo's published artifacts once the page is running. */
export interface PackageFacts
{
	/** Package name recorded by the generated-package build. */
	name: string;
	/** Generated TypeScript declarations. */
	types: string;
	/** Maintained consumer example that uses only public exports. */
	example: string;
	/** SHA-256 of the verified package-set receipt. */
	receipt: string;
	/** Lean implementation source. */
	core: string;
}

/** Demo directory, Lean module and the fetched artifacts, when available. */
interface PackageUsageProps { id: string; module: string; facts?: PackageFacts; failed?: boolean; }

const targets = "PyPI, Cargo, NuGet, Maven, RubyGems, CPAN, PHP, C, C++ and WIT/WASI";
// Component packages also export these two helpers, which are not Lean functions.
const helpers = new Set(["close", "withRecovery"]);

/**
 * Tell whether a line of the generated declarations declares an exported Lean function.
 *
 * @param line One line of the generated TypeScript declarations.
 */
function isLeanFunction(line: string)
{
	const name = /^export (?:declare )?function (\w+)/u.exec(line)?.[1];
	return name !== undefined && !helpers.has(name);
}

/**
 * Render the four stages side by side, with commands that work before the
 * artifacts have loaded.
 *
 * @param root0 Component properties.
 * @param root0.id Demo directory without its `lean-` prefix.
 * @param root0.module Lean module that the package exports.
 * @param root0.facts Fetched package artifacts, absent while loading.
 * @param root0.failed Whether the artifacts could not be fetched.
 */
export function PackageUsage({ id, module, facts, failed }: PackageUsageProps)
{
	const commands = "lean-bridge build --project demos/lean-" + id + " --target npm --output release\n"
		+ "lean-bridge verify --receipt release/package-set-receipt.json\n"
		+ "npm install ./release/packages/npm/*.tgz";
	const pending = failed ? "This file could not be loaded. Reload the page to try again." : "Loading…";
	const lean = useMemo(() => facts ? highlightSource(facts.core) : "", [facts]);
	const declarations = useMemo(() => facts ? facts.types.split("\n").filter(isLeanFunction).join("\n") : "", [facts]);
	return <section className="package-usage" id="use-it" aria-labelledby="usage-title">
		<div className="usage-heading">
			<h2 id="usage-title">From Lean to your application</h2>
			<p>The application above calls {facts ? <code>{facts.name}</code> : "an npm package"}, which Lean Bridge
				generated from <code>{module}.lean</code>. It imports the installed package from a bundle built for this
				site. None of the binding code is written by hand.</p>
		</div>
		<ol className="usage-flow">
			<li className="usage-stage">
				<h3><span>1</span> Write it in Lean</h3>
				<p className="usage-file">{module}.lean</p>
				{facts
					? <pre className="usage-lean" tabIndex={0} aria-label={"Lean source of " + module} dangerouslySetInnerHTML={{ __html: lean }} />
					: <pre>{pending}</pre>}
			</li>
			<li className="usage-stage usage-build">
				<h3><span>2</span> Build the package</h3>
				<p className="usage-file">Terminal</p>
				<pre tabIndex={0} aria-label="Build commands">{commands}</pre>
				<p>Run from the repository root with the Lean Bridge command-line tool. The build installs the archives from
					disk. It uploads nothing and needs no registry credentials.</p>
				<p>Lean Bridge also builds packages for {targets}. <a href={assetHref("/docs/publish/")}>Publish a package</a></p>
			</li>
			<li className="usage-stage">
				<h3><span>3</span> Call it from your code</h3>
				<p className="usage-file">Generated TypeScript, one declaration per exported Lean function</p>
				<pre tabIndex={0} aria-label="Generated function declarations">{facts ? declarations : pending}</pre>
				<p className="usage-file">example.mjs</p>
				<pre tabIndex={0} aria-label="Example caller">{facts?.example ?? pending}</pre>
				<details>
					<summary>All generated declarations</summary>
					<pre tabIndex={0} aria-label="All generated TypeScript declarations">{facts?.types ?? pending}</pre>
				</details>
				<p><a href={assetHref("/docs/consume/javascript/")}>Use a package from JavaScript or TypeScript</a></p>
			</li>
		</ol>
		{facts && <p className="usage-receipt">Verified package receipt, SHA-256 <code>{facts.receipt}</code></p>}
	</section>;
}

/**
 * Show the walkthrough on a page with its own layout once its manifest entry
 * says the demo runs a generated package. Other demos render nothing.
 *
 * @param root0 Component properties.
 * @param root0.slug Manifest slug of the demo.
 */
export function DemoPackage({ slug }: { slug: string })
{
	const demo = demoBySlug(slug);
	const module = demo.runtimeKind === "package" ? demo.module : undefined;
	const [facts, setFacts] = useState<PackageFacts>();
	const [failed, setFailed] = useState(false);
	useEffect(() => {
		if(!module) return;
		const controller = new AbortController();
		const base = assetHref(demo.artifactBase);
		const read = async (file: string) => {
			const response = await fetch(base + file, { signal: controller.signal });
			if(!response.ok) throw new Error("Missing " + file);
			return response.text();
		};
		const load = async () => {
			const [info, example, core] = await Promise.all([read("runtime/package-info.json"), read("example.mjs"), read(module + ".lean")]);
			setFacts({ ...JSON.parse(info), example, core });
		};
		const fail = () => { if(!controller.signal.aborted) setFailed(true); };
		load().catch(fail);
		return () => controller.abort();
	}, [demo.artifactBase, module]);
	if(!module) return null;
	return <PackageUsage id={slug.replace(/^lean-/u, "")} module={module} facts={facts} failed={failed} />;
}
