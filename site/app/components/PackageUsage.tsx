/**
 * Show the path from a Lean module to application code for a demo that runs
 * a generated package: the source, the build, the generated API and a caller.
 *
 * @file
 */

import { StaticSources } from "./DemoSources";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { highlightSource } from "../../../demos/shared/proof-services.mjs";
import { highlightScript } from "../../../demos/shared/script-highlight.mjs";
import { assetHref } from "../urls";
import { demoBySlug } from "./DemoIntro";
import "./demo-frame.css";

/** Walkthrough text read at build time or fetched in the standalone React site. */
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

const targets = "PyPI, Cargo, NuGet, Maven, RubyGems, CPAN, PHP, C, C++, and WIT/WASI";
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

/** Build steps for a package whose sources are not all in its demo folder. */
export interface PackageBuild
{
	/** Commands that fetch the sources and build the package. */
	commands: string;
	/** What a reader needs to know about those commands. */
	buildNote: string;
}

/**
 * Fetch the walkthrough only when it approaches the viewport. The interactive
 * demo never needs to wait for documentation files or source highlighting.
 *
 * @param root0 Component properties.
 * @param root0.slug Manifest slug of the demo.
 * @param root0.build Build steps that replace the gallery's three commands.
 */
export function DemoPackage({ slug, build }: { slug: string; build?: PackageBuild })
{
	const { module, artifactBase } = demoBySlug(slug);
	const id = slug.replace(/^lean-/u, "");
	const section = useRef<HTMLElement>(null);
	const [facts, setFacts] = useState<PackageFacts | undefined>(useContext(StaticSources)?.facts);
	const [failed, setFailed] = useState(false);
	useEffect(() => {
		const target = section.current;
		if(!target || facts) return;
		const controller = new AbortController();
		const base = assetHref(artifactBase);
		const read = async (file: string) => {
			const response = await fetch(base + file, { signal: controller.signal });
			if(!response.ok) throw new Error("Missing " + file);
			return response.text();
		};
		const load = async () => {
			const [info, example, core] = await Promise.all([read("runtime/package-info.json"), read("example.mjs"), read(module + ".lean")]);
			if(!controller.signal.aborted) setFacts({ ...JSON.parse(info), example, core });
		};
		let observer: IntersectionObserver | undefined;
		let started = false;
		const start = () => {
			if(started) return;
			started = true;
			observer?.disconnect();
			load().catch(() => { if(!controller.signal.aborted) setFailed(true); });
		};
		const hide = () => observer?.disconnect();
		const observe = () => { if(!started) observer?.observe(target); };
		if(typeof IntersectionObserver === "undefined") start();
		else
		{
			observer = new IntersectionObserver(entries => {
				if(entries.some(entry => entry.isIntersecting)) start();
			}, { rootMargin: "240px 0px" });
			observe();
		}
		globalThis.addEventListener("pagehide", hide);
		globalThis.addEventListener("pageshow", observe);
		return () => {
			hide();
			controller.abort();
			globalThis.removeEventListener("pagehide", hide);
			globalThis.removeEventListener("pageshow", observe);
		};
	}, [artifactBase, module, facts]);
	const commands = build?.commands ?? "lean-bridge build --project demos/lean-" + id + " --target npm --output release\n"
		+ "lean-bridge verify --receipt release/package-set-receipt.json\n"
		+ "npm install ./release/packages/npm/*.tgz";
	const pending = failed ? "This file could not be loaded. Reload the page to try again." : "Loading…";
	const lean = useMemo(() => facts ? highlightSource(facts.core) : "", [facts]);
	// The three script blocks are highlighted from the same text the page already holds.
	const script = useMemo(() => facts ? {
		declarations: highlightScript(facts.types.split("\n").filter(isLeanFunction).join("\n"), { typescript: true })
		, example: highlightScript(facts.example)
		, types: highlightScript(facts.types, { typescript: true })
	} : null, [facts]);
	return <section ref={section} className="package-usage" id="use-it" aria-labelledby="usage-title">
		<div className="usage-heading">
			<h2 id="usage-title">From Lean to your application</h2>
			<p>The application above calls {facts ? <code data-package-name>{facts.name}</code> : "an npm package"}, which Lean Bridge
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
				<p>{build?.buildNote ?? <>Run from the repository root with the Lean Bridge command-line tool. The build installs the
					archives from disk. It uploads nothing and needs no registry credentials.</>}</p>
				<p>Lean Bridge also builds packages for {targets}. <a href={assetHref("/docs/publish/")}>Publish a package</a></p>
			</li>
			<li className="usage-stage">
				<h3><span>3</span> Call it from your code</h3>
				<p className="usage-file">Generated TypeScript, one declaration per exported Lean function</p>
				{script
					? <pre tabIndex={0} aria-label="Generated function declarations" dangerouslySetInnerHTML={{ __html: script.declarations }} />
					: <pre tabIndex={0} aria-label="Generated function declarations">{pending}</pre>}
				<p className="usage-file">example.mjs</p>
				{script
					? <pre tabIndex={0} aria-label="Example caller" dangerouslySetInnerHTML={{ __html: script.example }} />
					: <pre tabIndex={0} aria-label="Example caller">{pending}</pre>}
				<details>
					<summary>All generated declarations</summary>
					{script
						? <pre tabIndex={0} aria-label="All generated TypeScript declarations" dangerouslySetInnerHTML={{ __html: script.types }} />
						: <pre tabIndex={0} aria-label="All generated TypeScript declarations">{pending}</pre>}
				</details>
				<p><a href={assetHref("/docs/consume/javascript-typescript/")}>Use a package from JavaScript or TypeScript</a></p>
			</li>
		</ol>
		{facts && <p className="usage-receipt">Verified package receipt, SHA-256 <code>{facts.receipt}</code></p>}
	</section>;
}
