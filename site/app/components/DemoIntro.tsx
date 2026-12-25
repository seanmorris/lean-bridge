/**
 * Open every demo the same way: name the algorithm, say what it applies to,
 * and state which work the application does and which work Lean does.
 *
 * @file
 */

import type { ReactNode } from "react";
import { demos } from "../../registry.mjs";
import "./demo-frame.css";
import "./undo-line.css";

/** Registered slug and the page's own opening paragraph. */
interface DemoIntroProps { slug: string; children: ReactNode; }

/**
 * Find a registered demo, failing the build on a route without wording.
 *
 * @param slug Manifest slug such as `lean-dijkstra`.
 */
export function demoBySlug(slug: string)
{
	const demo = demos.find(item => item.slug === slug);
	if(!demo) throw new Error("No registered demo for " + slug);
	return demo;
}

/**
 * Render the title block shared by all demo pages.
 *
 * @param root0 Component properties.
 * @param root0.slug Manifest slug of the demo.
 * @param root0.children Opening paragraph written for this page.
 */
export function DemoIntro({ slug, children }: DemoIntroProps)
{
	const demo = demoBySlug(slug);
	return <header className="demo-intro">
		<div className="demo-intro-copy">
			<p className="demo-scenario">{demo.scenario}</p>
			<h1>{demo.algorithm}</h1>
			<p className="lede">{children}</p>
		</div>
		<dl className="demo-roles" aria-label="The application’s part and Lean’s part">
			<div><dt>In the application</dt><dd>{demo.application}</dd></div>
			<div className="lean-role"><dt>In Lean</dt><dd>{demo.lean}</dd></div>
			{demo.runtimeKind === "package" && <div className="package-role"><dt>Called through</dt>
				<dd>The npm package Lean Bridge generated from <code>{demo.module}.lean</code>{demo.library
					&& <>, a wrapper around {demo.library.name} {demo.library.version}</>}. <a href="#use-it">See the package</a></dd></div>}
		</dl>
	</header>;
}
