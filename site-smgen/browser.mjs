/** @file Use the same local Chromium for social cards and browser checks. */
import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

/**
 * Start the configured Chromium or Playwright's bundled browser.
 *
 * @param args - Extra command-line switches.
 */
export async function openBrowser(args = [])
{
	const executablePath = process.env.CHROMIUM_PATH
		?? await access('/usr/bin/chromium').then(() => '/usr/bin/chromium', () => chromium.executablePath());
	return chromium.launch({ executablePath, args });
}

/**
 * Render the site's cards in one offline browser. Use only the existing
 * demo screenshots and the same titles that appear in search results.
 *
 * @param assets - Staging directory for static assets.
 * @param pages - Route catalog.
 */
export async function renderCards(assets, pages)
{
	const browser = await openBrowser();
	try
	{
		const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, offline: true });
		await page.setContent(`<!doctype html><style>
			body { margin: 0; background: #09111f; color: #eff6ff; font: 600 32px system-ui; }
			main { height: 630px; box-sizing: border-box; padding: 65px; border-top: 10px solid #adf7b6;
				display: flex; align-items: center; gap: 40px; }
			em { font-style: normal; color: #adf7b6; }
			h1 { font-size: 62px; letter-spacing: -.035em; line-height: 1.12; margin: 32px 0; text-wrap: balance; }
			p { font-size: 27px; font-weight: 400; color: #b7c9dc; margin: 0; }
			img { width: 530px; border: 1px solid #47617e; border-radius: 8px; }
			main:has(img:not([hidden])) h1 { font-size: 48px; }
		</style><main><div><em>λ</em> Lean Bridge<h1></h1><p></p></div><img hidden></main>`);
		for(const entry of Object.values(pages))
		{
			if(!entry.card) continue;
			const image = entry.kind === 'demo'
				? (await readFile(join(assets, 'thumbnails', entry.slug + '.jpg'))).toString('base64') : '';
			await page.evaluate(async ({ title, subtitle, image }) => {
				const doc = globalThis.document;
				doc.querySelector('h1').textContent = title;
				doc.querySelector('p').textContent = subtitle;
				const img = doc.querySelector('img');
				img.hidden = !image;
				if(image)
				{
					img.src = 'data:image/jpeg;base64,' + image;
					await img.decode();
				}
				if(doc.body.scrollWidth > 1200 || doc.querySelector('main > div').offsetHeight > 550)
					throw Error('Clipped social card: ' + title);
			}, { title: entry.searchTitle ?? entry.title, subtitle: entry.scenario ?? entry.group ?? entry.summary, image });
			await page.screenshot({ path: join(assets, entry.card) });
		}
	} finally
	{
		await browser.close();
	}
}
