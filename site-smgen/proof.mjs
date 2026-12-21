/** @file Hydrate only the interactive proof, reusing its static source text. */
import { createElement } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { StaticSources } from '../site/app/components/DemoSources';
import { ProofViewer } from '../site/app/components/ProofViewer';

/**
 * Attach proof controls without touching the running controller.
 *
 * @param element - Static proof container.
 * @param artifactBase - Published demo assets.
 */
export function attachProof(element, artifactBase)
{
	const config = JSON.parse(element.dataset.proofConfig);
	const files = { [config.proof]: element.querySelector('#proof-code').textContent };
	return hydrateRoot(element, createElement(StaticSources.Provider, { value: { files } },
		createElement(ProofViewer, { artifactBase, config })));
}
