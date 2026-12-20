/**
 * Theme choice for every page: the script that runs in the page head, and the values it needs.
 *
 * @file
 */

/** Browser storage key that holds the visitor's choice, "light" or "dark". */
export const themeStorageKey = "lean-bridge-theme";

/** Page background of each theme, for the browser's own chrome. Keep equal to --bg in app/styles.css. */
export const themeColors = { dark: "#09111f", light: "#f5f7fb" };

/**
 * Select the theme before the page paints, and switch it when a control marked data-theme-toggle is
 * clicked. A stored choice wins; without one the page follows the system setting. The class on the root
 * element, "dark" or "light", selects the palette and is also what the documentation assistant reads.
 * The function is inlined as text, so it uses nothing from this module.
 *
 * @param {string} key Storage key for the visitor's choice.
 * @param {{ dark: string, light: string }} colors Page background of each theme.
 */
export function selectTheme(key, colors)
{
	const { document } = globalThis;
	const root = document.documentElement;
	const system = globalThis.matchMedia("(prefers-color-scheme: light)");
	const stored = () => {
		try
		{
			const value = globalThis.localStorage.getItem(key);
			return value === "light" || value === "dark" ? value : null;
		}
		catch
		{
			return null;
		}
	};
	const current = () => stored() ?? (system.matches ? "light" : "dark");
	const apply = theme => {
		root.classList.remove("dark", "light");
		root.classList.add(theme, "theme-ready");
		document.querySelector('meta[name="theme-color"]')?.setAttribute("content", colors[theme]);
		const label = "Switch to " + (theme === "light" ? "dark" : "light") + " theme";
		for(const control of document.querySelectorAll("[data-theme-toggle]"))
		{
			control.setAttribute("aria-label", label);
			control.title = label;
		}
	};
	apply(current());
	// The controls do not exist yet while the head is parsed.
	document.addEventListener("DOMContentLoaded", () => apply(current()));
	system.addEventListener("change", () => apply(current()));
	// A choice made in another tab applies here too.
	globalThis.addEventListener("storage", event => {
		if(event.key === key || event.key === null) apply(current());
	});
	document.addEventListener("click", event => {
		if(!(event.target instanceof globalThis.Element) || !event.target.closest("[data-theme-toggle]")) return;
		const theme = root.classList.contains("light") ? "dark" : "light";
		try
		{
			globalThis.localStorage.setItem(key, theme);
		}
		catch
		{
			// Storage is unavailable: the choice still applies to this page.
		}
		apply(theme);
	});
}

/** The head script as text: the function above, called with its two values. */
export const themeScript = `(${selectTheme})(${JSON.stringify(themeStorageKey)},${JSON.stringify(themeColors)});`;
