/**
 * Render the single demo registry without changing standalone artifact URLs.
 *
 * @file
 */

import { Link } from "react-router";
import { galleryDemos as demos } from "../../registry.mjs";
import { assetHref } from "../urls";

/** Keep React navigation for ported demos and ordinary links for standalone pages. */
export const DemoCards = ({ query = "" }: { query?: string }) => {
	const filtered = demos.filter(demo => `${demo.algorithm} ${demo.scenario} ${demo.title} ${demo.category} ${demo.summary}`.toLowerCase().includes(query.toLowerCase()));
	return <div className="demo-grid" id="demo-grid">
		{filtered.map(demo => {
			const content = <div className="card-body"><p className="card-scenario">{demo.scenario}</p>
				<h3>{demo.algorithm}</h3><p className="card-proof"><b>Lean proves</b> {demo.guarantee}</p>
				{demo.runtimeKind === "package" && <p className="card-kind">Runs the npm package Lean Bridge generated</p>}</div>;
			return <article className="demo-card" key={demo.slug}>
				{demo.renderingMode === "react" ? <Link to={demo.canonicalPage}>{content}</Link> : <a href={assetHref(demo.canonicalPage)}>{content}</a>}
			</article>;
		})}
		{filtered.length === 0 && <p role="status">No demos match “{query}”. Try an algorithm name or a use case.</p>}
	</div>;
};
