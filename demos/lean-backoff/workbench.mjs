/** @file Virtual retry traces with one clock, one scale and no network calls. */
/**
 * Attach controls and own the lifetime of the live simulation.
 *
 * @param root Workbench container.
 * @param busy Benchmark activity notifier.
 * @param signal Unmount signal.
 */
export async function mount(root, busy, signal)
{
	const inputs = {
		clients: [100, 10, 300]
		, capacity: [12, 1, 60]
		, outage: [6, 1, 20]
		, limit: [12, 2, 20]
		, seed: [42, 1, 999999]
	};
	const labels = ["Clients", "Capacity per tick", "Outage ticks", "Attempt limit", "Seed"];
	const policies = ["Next tick", "Exponential", "Seeded jitter"];
	root.innerHTML
		= '<div class="toolbar">'
		+ Object.entries(inputs)
			.map(
				([key, [value, min, max]], i) =>
					"<label>"
					+ labels[i]
					+ ' <input name="'
					+ key
					+ '" type="number" value="'
					+ value
					+ '" min="'
					+ min
					+ '" max="'
					+ max
					+ '" style="width:7em"></label>',
			)
			.join("")
		+ '</div><div class="toolbar"><button class="primary" data-start>Run</button><button data-pause>Replay</button><button data-step>Step</button><button data-cancel>Cancel</button><button data-reset>Reset</button><output aria-live="polite"></output></div>'
		+ policies
			.map(
				(name) =>
					'<section class="track"><div class="row"><strong>'
					+ name
					+ '</strong><span></span></div><svg viewBox="0 0 900 90" role="img" aria-label="'
					+ name
					+ ' attempts per tick"></svg></section>',
			)
			.join("")
		+ '<label>Virtual clock <input class="wide" type="range" min="0" max="0" value="0"></label><p>Each bar counts attempts. The shaded interval is the outage. The dashed line marks service capacity after recovery. All charts use the same scales.</p>';
	const $ = (s) => root.querySelector(s)
		,slider = $("[type=range]")
		,output = $("output");
	let worker, timer, traces, config;
	/** Stop playback and release the benchmark scheduler. */
	function stop()
	{
		clearInterval(timer);
		timer = null;
		worker?.terminate();
		worker = null;
		$("[data-pause]").textContent = +slider.value === +slider.max ? "Replay" : "Play";
		busy(false);
	}
	/** Refresh the current selection and statistics. */
	function paint()
	{
		const t = +slider.value;
		output.textContent = "Tick " + t + " / " + slider.max;
		root.querySelectorAll(".track").forEach((panel, i) => {
			const frames = traces[i]
				,f = frames[Math.min(t, frames.length - 1)];
			panel.querySelector("span").textContent
				= f.total + " attempts · " + f.done + " served · " + f.expired + " gave up";
			const w = 900 / (Number(slider.max) + 1)
				,h = 86 / Math.max(config.capacity, config.clients);
			let html = '<rect width="' + config.outage * w + '" height="90" fill="#3a1f28"/>';
			for(let k = 0; k <= t && k < frames.length; k++)
{
				const height = h * frames[k].hits;
				html
					+= '<rect x="'
					+ k * w
					+ '" y="'
					+ (90 - height)
					+ '" width="'
					+ w * 0.87
					+ '" height="'
					+ height
					+ '" fill="'
					+ ["#ff8b7b", "#72d8ff", "#adf7b6"][i]
					+ '"><title>Tick '
					+ k
					+ ": "
					+ frames[k].hits
					+ "</title></rect>";
}
			panel.querySelector("svg").innerHTML
				= html + '<path d="M0 ' + (90 - config.capacity * h) + 'h900" stroke="#fff" stroke-dasharray="5 4"/>';
		});
	}
	/** Toggle fixed-step playback. */
	function play()
	{
		if(!traces || worker) return;
		if(timer)
		{
			stop();
			return;
		}
		if(+slider.value === +slider.max) slider.value = 0;
		busy(true);
		$("[data-pause]").textContent = "Pause";
		paint();
		timer = setInterval(() => {
			slider.stepUp(Math.ceil(Number(slider.max) / 100));
			paint();
			if(slider.value === slider.max) stop();
		}, 80);
	}
	/**
	 * Submit the selected parameters to a fresh worker.
	 *
	 * @param animate Play the transition.
	 */
	function run(animate)
	{
		stop();
		traces = null;
		busy(true);
		output.textContent = "Calculating…";
		config = {};
		for(const [key, [, min, max]] of Object.entries(inputs))
		{
			const input = $("[name=" + key + "]");
			config[key] = Math.max(min, Math.min(max, Math.round(+input.value)));
			input.value = config[key];
		}
		const active = (worker = new Worker(new URL("worker.mjs", import.meta.url), { type: "module" }));
		active.onerror = () => {
			if(worker === active)
			{
				stop();
				output.textContent = "Worker failed. Select Run to retry.";
			}
		};
		active.onmessage = ({ data }) => {
			if(worker !== active) return;
			if(data.error)
			{ active.onerror(); return; }
			traces = data;
			slider.max = Math.max(...traces.map((t) => t.length)) - 1;
			slider.value = slider.max;
			stop();
			paint();
			if(animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) play();
		};
		active.postMessage(config);
	}
	$("[data-start]").onclick = () => run(true);
	$("[data-reset]").onclick = () => {
		for(const [key, [v]] of Object.entries(inputs)) $("[name=" + key + "]").value = v;
		run(false);
	};
	$("[data-pause]").onclick = play;
	$("[data-step]").onclick = () => {
		if(!traces) return;
		stop();
		slider.value = (+slider.value + 1) % (+slider.max + 1);
		paint();
	};
	$("[data-cancel]").onclick = () => {
		stop();
		output.textContent = "Cancelled";
	};
	slider.oninput = () => {
		if(traces)
		{
			stop();
			paint();
		}
	};
	document.addEventListener(
		"visibilitychange",
		() => {
			if(document.hidden && timer) stop();
		},
		{ signal },
	);
	run(false);
	return stop;
}
