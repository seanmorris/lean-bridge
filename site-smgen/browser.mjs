/** @file Use the same local Chromium for social cards and browser checks. */
import { access } from 'node:fs/promises';
import { chromium } from 'playwright';

/** Start the configured Chromium or Playwright's bundled browser. */
export async function openBrowser()
{
	const executablePath = process.env.CHROMIUM_PATH
		?? await access('/usr/bin/chromium').then(() => '/usr/bin/chromium', () => chromium.executablePath());
	return chromium.launch({ executablePath });
}

/**
 * Render a share card from the site's own hero and styles, without network access.
 *
 * @param path - Output PNG path.
 * @param styles - Compiled site CSS.
 */
export async function renderCard(path, styles)
{
	const browser = await openBrowser();
	try
	{
		const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, offline: true });
		await page.setContent(`<meta charset="utf-8"><style>${styles}
			body { padding: 74px; background: radial-gradient(ellipse at 90% 0%, #17395a, var(--bg) 68%); }
			strong { font-size: 38px; letter-spacing: -.04em; }
			.home-hero { margin-top: 84px; max-width: none; }
			.home-hero h1 { font-size: 68px; line-height: 1.16; }
			.eyebrow { font-size: 20px; }
		</style><strong><em>λ</em> Lean Bridge</strong>
		<header class="home-hero"><p class="eyebrow">Lean 4 → WebAssembly</p>
		<h1>Prove it in Lean.<br><em>Use it in your application.</em></h1></header>`);
		await page.screenshot({ path });
	} finally
	{
		await browser.close();
	}
}
