/**
 * Introduce the bridge and its executable, inspectable algorithm collection.
 *
 * @file
 */

import { Link } from "react-router";
import { DemoCards } from "../components/DemoCards";

/** Describe the prerendered landing page. */
export const meta = () => [{ title: "Lean Bridge | Lean libraries as packages for other languages" }, { name: "description", content: "Write and prove a library in Lean. Lean Bridge builds it into packages that other languages install and call like any other library." }];

/** Show audience-specific entry points without loading an algorithm runtime. */
export default function Home()
{
	return <main className="site-main home-page" id="main-content">
		<header className="home-hero"><div className="home-hero-copy"><h1>Turn a Lean library into packages for other languages</h1>
			<p className="lede">Write and prove a library in Lean. Lean Bridge builds it into a package for each language you choose. Each package installs with that language’s usual tools and is called like any other library.</p>
			<div className="hero-actions"><Link className="action-link" to="/demos/">Explore the demos →</Link><Link className="text-link" to="/docs/">Read the documentation →</Link></div>
		</div></header>
		<section className="home-steps" aria-label="What Lean Bridge does">
			<ul className="value-steps">
				<li><p className="step-name">The package</p><h3>It installs like any other library</h3>
					<p>The package installs with its language’s usual tool, such as pip, npm, or Cargo. Lean Bridge generates the bindings, so calling Lean from Python, or running it as WebAssembly in a browser, takes no foreign function interface (FFI) code. Using the package requires neither Lean nor Nix.</p>
					<Link to="/docs/consume/">Use a published package →</Link></li>
				<li><p className="step-name">Lean</p><h3>A proof covers every input</h3>
					<p>Tests check the inputs someone chose. A Lean proof holds for every input of the property it names. Lean checks the proofs each time it compiles the library, so a change that breaks one stops the build before any package is made.</p>
					<Link to="/docs/concepts/change-risk/">See a rejected change →</Link></li>
				<li><p className="step-name">Dependent types</p><h3>A record can require a proof</h3>
					<p>A journal entry can have the right fields and still be off by a cent. A Lean record can require proof that the debits and credits balance. The package checks the amounts when your application supplies them.</p>
					<Link to="/docs/verified-data/">Try a journal entry →</Link></li>
			</ul>
		</section>
		<section className="interval-example" aria-labelledby="interval-title">
			<div>
				<h2 id="interval-title">The package rejects reversed endpoints</h2>
				<p>An interval from 3 to 3 has width zero. An interval from 10 to 3 is invalid, yet subtracting natural numbers gives zero for it too. The <code>ordered</code> field lets the library tell the two apart, and the caller never supplies a proof.</p>
				<Link className="text-link" to="/docs/concepts/dependent-types/">How the package checks inputs →</Link>
			</div>
			<figure><figcaption>Lean</figcaption><pre><code>{`structure Interval where\n  lo : Nat\n  hi : Nat\n  `}<strong>ordered : lo ≤ hi</strong></code></pre></figure>
			<figure><figcaption>JavaScript</figcaption><pre><code>{"width({ lo: 3n, hi: 10n })\n"}<strong>{"// Returns 7n"}</strong>{"\nwidth({ lo: 10n, hi: 3n })\n"}<strong className="rejected">{"// Throws before width runs"}</strong></code></pre></figure>
		</section>
		<section className="home-trust" aria-labelledby="trust-title">
			<h2 id="trust-title">The build can be repeated and checked</h2>
			<p>Nix locks the exact sources, compilers, and flags a build uses, so the result does not depend on what the machine has installed. A build that runs on it is repeated from clean sources and compared before anything is published. For every language, the build writes a receipt that lists each archive with its hash.</p>
			<p className="concept-links"><Link to="/docs/concepts/auditable-claims/">Audit a claim →</Link></p>
		</section>
		<section className="audience-section" aria-labelledby="start-title"><div className="section-heading"><h2 id="start-title">Getting started</h2></div>
			<div className="start-paths"><article className="start-path"><h3>You have a Lean library</h3><p>Create a library or adapt an existing one, check its proofs, and publish packages for other languages.</p>
				<ol><li><Link to="/docs/lean/setup/">Set up the toolchain</Link></li><li><Link to="/docs/lean/first-component/">Build your first component</Link>, or <Link to="/docs/lean/existing-package/">Adapt an existing library</Link></li><li><Link to="/docs/publish/">Choose targets and package formats</Link></li></ol>
				<Link className="text-link" to="/docs/lean/">All guides for building and publishing →</Link></article>
			<article className="start-path"><h3>You have a project in another language</h3><p>Install a published package with your language’s tools, import its API, and call it from your code.</p>
				<ol><li><Link to="/docs/consume/receive-package/">Use a prepared release</Link></li><li>Follow the guide for your language.</li></ol>
				<Link className="text-link" to="/docs/consume/">All guides for using a package →</Link></article></div>
			<p className="concept-links"><Link to="/docs/concepts/">Explore the concepts →</Link><Link to="/docs/concepts/benchmarks/">Performance by language and runtime →</Link><Link to="/docs/concepts/adoption/">Plan an adoption →</Link></p>
		</section>
		<section aria-labelledby="gallery-title"><div className="section-heading"><h2 id="gallery-title">Demos</h2><p>Each demo is a small application that calls a Lean module with proofs. Its page states what the application does, what Lean does, and what Lean proved.</p></div><DemoCards /></section>
	</main>;
}
