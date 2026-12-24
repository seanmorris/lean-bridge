/**
 * Sections for a demo that packages a third-party Lean library: what the package
 * leaves out, and an upstream theorem, with whether this build compiled it.
 *
 * @file
 */

import { useMemo } from "react";
import { highlightSource } from "../../../demos/shared/proof-services.mjs";
import { assetHref } from "../urls";
import { demoBySlug } from "./DemoIntro";
import "./demo-frame.css";
import "./library-notes.css";

/** One excerpt of upstream Lean source, shown with the lines it came from. */
export interface LibrarySource
{
	/** Path of the module in the upstream repository. */
	file: string;
	/** First and last line of the excerpt at the pinned commit. */
	lines: readonly [number, number];
	/** The excerpt, exactly as upstream wrote it. */
	text: string;
}

/** Copy written for one library demo. */
export interface LibraryDetails
{
	/** Commands that fetch the pinned sources and build the package. */
	commands: string;
	/** What a reader needs to know about those commands. */
	buildNote: string;
	/** Upstream modules compiled into the package. */
	modules: number;
	/** Each limit as a short name and one or two sentences. */
	limits: ReadonlyArray<readonly [string, string]>;
	/** Guide that carries the build steps and the comparison, when another page does. */
	guide?: string;
	/** Name of the upstream theorem. */
	theorem: string;
	/** The theorem's statement and the definition it uses. */
	sources: ReadonlyArray<LibrarySource>;
	/** What the proof leaves unproved. */
	scope: string;
	/**
	 * False when the theorem's module is not among the modules the package compiles, so the
	 * build did not check the proof. Omitted when the wrapper imports it.
	 */
	compiled?: boolean;
}

/**
 * Link to upstream lines at the commit recorded in the manifest.
 *
 * @param slug Manifest slug of the demo.
 * @param source Excerpt to locate.
 */
function upstream(slug: string, source: LibrarySource)
{
	const { repository, commit } = demoBySlug(slug).library!;
	return `${repository}/blob/${commit}/${source.file}#L${source.lines[0]}-L${source.lines[1]}`;
}

/**
 * State what the package leaves out before the reader copies the call.
 *
 * @param root0 Component properties.
 * @param root0.slug Manifest slug of the demo.
 * @param root0.details Copy written for this library.
 */
export function LibraryLimits({ slug, details }: { slug: string; details: LibraryDetails })
{
	const { library } = demoBySlug(slug);
	return <section className="library-limits" aria-labelledby="limits-title">
		<div className="usage-heading">
			<h2 id="limits-title">Limits of this package</h2>
			<p>{library!.name} is a separate project with its own authors. This page is an independent experiment
				by Lean Bridge. It is not a {library!.name} release, and its authors have not endorsed it.</p>
		</div>
		<dl>{details.limits.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
		{details.guide && <p className="library-more"><a href={assetHref(details.guide)}>Build steps and the comparison with the original Lean functions</a></p>}
	</section>;
}

/**
 * Show the upstream theorem as upstream wrote it, and say whether this package's build compiled it.
 *
 * @param root0 Component properties.
 * @param root0.slug Manifest slug of the demo.
 * @param root0.details Copy written for this library.
 * @param root0.description What the theorem says, in the reader's terms.
 */
export function LibraryProof({ slug, details, description }: { slug: string; details: LibraryDetails; description: string })
{
	const { library } = demoBySlug(slug);
	const sources = useMemo(() => details.sources.map(source => highlightSource(source.text)), [details]);
	const compiled = details.compiled !== false;
	return <section className="proof-section library-proof" aria-labelledby="proof-title">
		<div className="section-heading"><div><h2 id="proof-title">{compiled ? "Proved in Lean" : "Proved upstream"}</h2>
			<p className="proof-statement">{description}</p></div>
		<div className="proof-theorems"><p>{compiled ? "Theorem compiled with the package" : "Theorem in the library’s repository"}</p>
			<ul><li><code>{details.theorem}</code></li></ul></div></div>
		<div className="proof-grid"><div className="source-viewer">
			{details.sources.map((source, index) => <figure key={source.file}>
				<figcaption className="source-toolbar"><span className="source-meta">{source.file}</span>
					<a className="source-meta" href={upstream(slug, source)} target="_blank" rel="noopener noreferrer">
						Lines {source.lines[0]} to {source.lines[1]} upstream ↗</a></figcaption>
				<pre className="proof-code" tabIndex={0} aria-label={"Lean source from " + source.file}
					dangerouslySetInnerHTML={{ __html: sources[index] }} />
			</figure>)}
		</div><aside className="proof-audit">
			<h3>Package build</h3>
			<p className="audit-copy">{compiled
				? "The wrapper imports this theorem’s module, so Lean checked the proof when it compiled the package."
				: "This theorem is quoted from the library at the pinned commit. Its module is not among the modules this package compiles, so this build did not check the proof."}
			{" "}The package record lists the SHA-256 of each module it compiled.</p>
			<dl><div><dt>Library</dt><dd>{library!.name} {library!.version}</dd></div>
				<div><dt>Pinned commit</dt><dd><a href={library!.repository + "/tree/" + library!.commit}
					target="_blank" rel="noopener noreferrer">{library!.commit.slice(0, 12)} ↗</a></dd></div>
				<div><dt>Checker</dt><dd>Lean v4.32.2</dd></div>
				<div><dt>Upstream modules compiled</dt><dd>{details.modules}</dd></div></dl>
			<p className="audit-copy">{details.scope}</p>
		</aside></div>
	</section>;
}
