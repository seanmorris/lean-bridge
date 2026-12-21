/**
 * Introduce the bridge and its executable, inspectable algorithm collection.
 *
 * @file
 */

import { Link } from "react-router";
import { DemoCards } from "../components/DemoCards";

/** Describe the prerendered landing page. */
export const meta = () => [{ title: "Package Lean 4 libraries for other languages | Lean Bridge" }, { name: "description", content: "Lean Bridge builds a Lean 4 library and its proofs into Python wheels, npm packages, Rust crates, and packages for C, C++, .NET, the JVM, Ruby, Perl, PHP, and WASI." }];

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
		<section className="home-evidence interval-example" aria-labelledby="interval-title">
			<div>
				<h2 id="interval-title">Dependent types reject invalid input</h2>
				<p>An interval from 3 to 3 has width zero. An interval from 10 to 3 is invalid, yet subtracting natural numbers gives zero for it too. The <code>ordered</code> field lets the library tell the two apart, and the caller never supplies a proof.</p>
				<Link className="text-link" to="/docs/concepts/dependent-types/">How the package checks inputs →</Link>
			</div>
			<figure><figcaption>Lean</figcaption><pre><code>{`structure Interval where\n  lo : Nat\n  hi : Nat\n  `}<strong>ordered : lo ≤ hi</strong></code></pre></figure>
			<figure><figcaption>JavaScript</figcaption><pre><code>{"width({ lo: 3n, hi: 10n })\n"}<strong>{"// Returns 7n"}</strong>{"\nwidth({ lo: 10n, hi: 3n })\n"}<strong className="rejected">{"// Throws before width runs"}</strong></code></pre></figure>
		</section>
		<section className="home-evidence home-trust" aria-labelledby="trust-title">
			<div>
				<h2 id="trust-title">Releases are reproducible, <span className="nowrap">byte-for-byte</span></h2>
				<p>Nix pins the sources, compilers, and build flags. Lean Bridge builds its own releases twice from clean sources and compares the archives byte-for-byte before anything is published. For your own library, <Link to="/docs/lean/setup/">the build tools depend on the target</Link>. For every language, the build writes a receipt that lists each archive with its hash.</p>
				<p className="concept-links"><Link to="/docs/lean/setup/#select-the-build-backend">Select the Nix build engine →</Link><Link to="/docs/publish/local-handoff/#reproduce-the-package">Reproduce a package →</Link><Link to="/docs/consume/receive-package/#verify-a-local-package-set">Verify a receipt →</Link></p>
			</div>
			<figure><figcaption>Terminal</figcaption><pre><code>{"lean-bridge verify \\\n  --receipt \\\n  package-set-receipt.json\n\n"}<strong>{"# Checks each archive's SHA-256\n# and byte count. A changed byte\n# fails. Needs no Lean or Nix."}</strong></code></pre></figure>
		</section>
		<section className="home-evidence home-proofs" aria-labelledby="proofs-title">
			<div>
				<h2 id="proofs-title">Proofs are stronger than tests</h2>
				<p>A test checks the inputs you wrote down. A theorem covers every input, and Lean checks its proof each time it compiles the library. In the backoff demo, <code>bounded</code> states that the retry ceiling never exceeds the cap, for any base, cap, and attempt number. If a change drops the cap from <code>ceiling</code>, Lean rejects the proof and the build stops before any package is made.</p>
				<p className="concept-links"><Link to="/demos/lean-backoff/#proof-title">Read the backoff proofs →</Link><Link to="/docs/concepts/change-risk/#choose-a-useful-theorem">Choose a useful theorem →</Link><Link to="/docs/concepts/change-risk/#use-tests-alongside-the-proof">Keep tests alongside the proof →</Link></p>
			</div>
			<figure><figcaption>A test</figcaption><pre><code>{"assert(\n  ceiling_ms(2, 64, 3) <= 64);\nassert(\n  ceiling_ms(2, 64, 9) <= 64);\n\n"}<strong>{"// Checks attempts 3 and 9."}</strong></code></pre></figure>
			<figure><figcaption>A theorem</figcaption><pre><code>{"def ceiling (base cap : Nat)\n    (attempt : Nat) :=\n  min cap (base * 2 ^ attempt)\n\ntheorem bounded (b c i : Nat) :\n    ceiling b c i ≤ c :=\n  Nat.min_le_left _ _\n\n"}<strong>{"-- Every base, cap, and attempt."}</strong></code></pre></figure>
		</section>
		<section className="audience-section" aria-labelledby="start-title"><div className="section-heading"><h2 id="start-title">Getting started</h2></div>
			<div className="start-paths"><article className="start-path"><h3>Publish a Lean library</h3><p>Create or adapt a Lean implementation for use in downstream languages, and check its proofs.</p>
				<ol><li><Link to="/docs/lean/setup/">Set up the toolchain</Link></li><li><Link to="/docs/lean/first-component/">Build your first component</Link>, or <Link to="/docs/lean/existing-package/">Adapt an existing library</Link></li><li><Link to="/docs/publish/">Choose targets and package formats</Link></li></ol>
				<Link className="text-link" to="/docs/lean/">All guides for building and publishing →</Link></article>
			<article className="start-path"><h3>Consume a Lean library</h3><p>Install a published package with your language’s tools, import its API, and call it from your code.</p>
				<ol><li><Link to="/docs/consume/receive-package/">Use a prepared release</Link></li><li>Follow the guide for your language.</li></ol>
				<Link className="text-link" to="/docs/consume/">All guides for using a package →</Link></article></div>
			<p className="concept-links"><Link to="/docs/concepts/">Explore the concepts →</Link><Link to="/docs/concepts/auditable-claims/">Audit a claim →</Link><Link to="/docs/concepts/benchmarks/">Performance by language and runtime →</Link><Link to="/docs/concepts/adoption/">Plan an adoption →</Link></p>
		</section>
		<section aria-labelledby="gallery-title"><div className="section-heading"><h2 id="gallery-title">Demos</h2><p>Each demo is a small application that calls a Lean module with proofs. Its page states what the application does, what Lean does, and what Lean proved.</p></div><DemoCards /></section>
	</main>;
}
