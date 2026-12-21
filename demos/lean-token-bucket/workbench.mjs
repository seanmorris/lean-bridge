/**
 * Scoped token-bucket editor; React owns the surrounding page and controller lifetime.
 *
 * @file
 */

import * as runtimeModule from "./runtime.mjs";
import { mountBenchmark } from "./browser-benchmark.mjs";
import { CREDITS_PER_TOKEN, EXAMPLE_CONFIG, EXAMPLE_REQUESTS, formatTime, formatTokens } from "./scenario.mjs";
import { createUndoLine } from "../shared/undo-line.mjs";

/**
 * Mount the existing editor within one route-owned scaffold.
 *
 * @param root Workbench element containing the controls and drawing surfaces.
 * @param scope Resource lifetime, including late prepared Wasm handles.
 * @param saved Page-memory input snapshot, empty on a new document.
 */
export const mountWorkbench = async (root, scope, saved = {}) => {
	const { createBucket } = scope.runtime(runtimeModule);
	const byId = id => root.querySelector("#" + id);
	const elements = Object.fromEntries([
		"runtime-status"
		, "result-title"
		, "result-copy"
		, "allowed-count"
		, "throttled-count"
		, "scenario-copy"
		, "replay-example"
		, "token-balance"
		, "refill-label"
		, "capacity-scale"
		, "reservoir"
		, "reservoir-fill"
		, "reservoir-lines"
		, "reservoir-state"
		, "reservoir-copy"
		, "clock-value"
		, "clock-state"
		, "play-clock"
		, "capacity"
		, "capacity-value"
		, "rate"
		, "rate-value"
		, "request-cost"
		, "send-request"
		, "reset-bucket"
		, "request-timeline"
		, "decision-label"
		, "decision-title"
		, "decision-explanation"
		, "decision-available"
		, "decision-cost"
		, "decision-remaining"
		, "decision-retry"
		, "interaction-status"
	].map(id => [id, byId(id)]));
	const decisionPanel = root.querySelector(".decision-panel");
	const labControls = [...root.querySelectorAll(".bucket-workbench button,.bucket-workbench input")];
	const HISTORY_LIMIT = 120;
	const element = (tag, className, text) => {
		const node = globalThis.document.createElement(tag);
		if(className) node.className = className;
		if(text !== undefined) node.textContent = text;
		return node;
	};
	const duration = milliseconds => milliseconds < 1000 ? `${milliseconds} ms` : `${formatTokens(milliseconds)} s`;
	const tokenCount = credits => `${formatTokens(credits)} ${credits === CREDITS_PER_TOKEN ? "token" : "tokens"}`;

	let bucket;
	let capacity = saved.capacity ?? EXAMPLE_CONFIG.capacity;
	let rate = saved.rate ?? EXAMPLE_CONFIG.rate;
	let cost = saved.cost ?? EXAMPLE_CONFIG.cost;
	let now = 0;
	let tokens = 0;
	let busy = true;
	let alive = true;
	let revision = 0;
	let history = [];
	let allowedCount = 0;
	let throttledCount = 0;
	let requestCount = 0;
	let selected = null;
	let playing = false;
	let frame = 0;
	let previousFrame = 0;
	let frameRemainder = 0;
	let example = null;
	const snapshot = () => ({
		capacity
		, rate
		, cost
		, now
		, tokens
		, history
		, allowedCount
		, throttledCount
		, requestCount
		, selected
		, scenarioCopy: elements["scenario-copy"].textContent
	});
	scope.remember(() => bucket ? snapshot() : saved);
	elements.capacity.value = String(capacity);
	elements.rate.value = String(rate);
	elements["request-cost"].value = String(cost);

	const renderControls = () => {
		for(const control of labControls) control.disabled = busy;
		elements["play-clock"].textContent = playing ? "Pause clock" : "Play clock";
		elements["play-clock"].setAttribute("aria-pressed", String(playing));
		elements["clock-state"].textContent = playing ? "Running" : "Paused";
		elements["clock-state"].classList.toggle("playing", playing);
		elements["capacity-value"].textContent = `${capacity} tokens`;
		elements["rate-value"].textContent = `${rate} ${rate === 1 ? "token" : "tokens"} / second`;
		elements["refill-label"].textContent = elements["rate-value"].textContent;
		for(const button of elements["request-timeline"].querySelectorAll("button")) button.disabled = busy;
	};

	const stopClock = () => {
		scope.cancelAnimationFrame(frame);
		frame = 0;
		previousFrame = 0;
		frameRemainder = 0;
		playing = false;
		renderControls();
	};

	const renderScale = () => {
		const marks = Array.from({ length: capacity + 1 }, (_, index) => index);
		elements["capacity-scale"].replaceChildren(...marks.filter(mark => capacity <= 10 || mark % 2 === 0 || mark === capacity).map(mark => {
			const label = element("span", "", String(mark));
			label.style.bottom = `${mark / capacity * 100}%`;
			return label;
		}));
		elements["reservoir-lines"].replaceChildren(...marks.slice(1, -1).map(mark => {
			const line = element("i");
			line.style.bottom = `${mark / capacity * 100}%`;
			return line;
		}));
		elements.reservoir.setAttribute("aria-valuemax", String(capacity));
	};

	const renderBalance = () => {
		elements["token-balance"].textContent = formatTokens(tokens);
		elements["clock-value"].textContent = formatTime(now);
		elements["reservoir-fill"].style.height = `${tokens / (capacity * CREDITS_PER_TOKEN) * 100}%`;
		elements.reservoir.setAttribute("aria-valuenow", String(tokens / CREDITS_PER_TOKEN));
		elements.reservoir.setAttribute("aria-valuetext", `${tokenCount(tokens)} of ${capacity}`);
		elements.reservoir.classList.toggle("empty", tokens === 0);
		const full = tokens === capacity * CREDITS_PER_TOKEN;
		elements["reservoir-state"].textContent = full ? "Full bucket" : tokens === 0 ? "Empty bucket" : "Tokens available";
		elements["reservoir-copy"].textContent = full
			? `Capacity is ${capacity} tokens. Further refill is discarded.`
			: rate === 0 ? "Refill is off. Only the stored balance can be spent."
				: playing ? "The clock adds tokens until the bucket is full."
					: tokens === 0 ? "Advance the clock to add tokens before the next request."
						: "Advance the clock to refill, or spend the current balance.";
	};

	const renderSummary = () => {
		elements["allowed-count"].textContent = String(allowedCount);
		elements["throttled-count"].textContent = String(throttledCount);
		elements["result-title"].textContent = requestCount
			? requestCount === 1 ? `Lean ${allowedCount ? "allowed" : "throttled"} the only request so far.`
				: `Lean allowed ${allowedCount} of ${requestCount} requests and throttled ${throttledCount}.`
			: `A full bucket can spend ${capacity} tokens.`;
		elements["result-copy"].textContent = requestCount
			? `The clock is at ${formatTime(now)}. ${requestCount > HISTORY_LIMIT ? `Showing the last ${HISTORY_LIMIT} arrivals.` : "Select any arrival to inspect Lean's decision."}`
			: "Send one request or a simultaneous burst. Move the clock to see the balance recover.";
	};

	const renderDecision = () => {
		const event = history.find(item => item.id === selected);
		decisionPanel.classList.toggle("throttled", event?.status === "throttled");
		if(!event)
		{
			elements["decision-label"].textContent = "Selected request";
			elements["decision-title"].textContent = "Send a request to inspect its decision.";
			elements["decision-explanation"].textContent = "The current balance is above. Each arrival records the tokens available before and after that request.";
			for(const name of ["available", "cost", "remaining", "retry"]) elements[`decision-${name}`].textContent = "—";
			return;
		}
		elements["decision-label"].textContent = `Request #${event.id} · ${formatTime(event.at)}`;
		elements["decision-title"].textContent = event.allowed ? `Lean allowed this request, and it spent ${tokenCount(event.cost)}.` : event.status === "clock-regression" ? "Lean rejected this request because its timestamp moved backward." : "Lean throttled this request, and it spent no tokens.";
		elements["decision-available"].textContent = tokenCount(event.available);
		elements["decision-cost"].textContent = tokenCount(event.cost);
		elements["decision-remaining"].textContent = tokenCount(event.tokens);
		elements["decision-retry"].textContent = event.allowed ? "Not needed" : event.retryAfter === null ? "Cannot refill" : duration(event.retryAfter);
		const refill = event.refilled ? `Elapsed time added ${tokenCount(event.refilled)} before this request. ` : "";
		if(event.allowed)
			elements["decision-explanation"].textContent = `${refill}${tokenCount(event.available)} covered the ${tokenCount(event.cost)} cost. ${tokenCount(event.tokens)} remained immediately afterward.`;
		else if(event.status === "clock-regression")
			elements["decision-explanation"].textContent = "Lean rejected a timestamp earlier than the bucket's last update. The stored time and balance did not change.";
		else if(event.cost > capacity * CREDITS_PER_TOKEN)
			elements["decision-explanation"].textContent = `The ${formatTokens(event.cost)}-token cost exceeds the ${capacity}-token capacity. Waiting cannot make this request fit. Reduce its cost or increase capacity.`;
		else if(event.retryAfter === null)
			elements["decision-explanation"].textContent = `${refill}The available balance was ${tokenCount(event.available)}. With refill set to zero, waiting adds nothing. Change the refill rate or reduce the cost.`;
		else
			elements["decision-explanation"].textContent = `${refill}The available balance was ${tokenCount(event.available)}. This request could retry after ${duration(event.retryAfter)}, at ${formatTime(event.at + event.retryAfter)}, if no other request spends tokens first. It is not queued.`;
	};

	const renderTimeline = () => {
		if(!history.length)
		{
			elements["request-timeline"].replaceChildren(element("p", "timeline-empty", "No requests yet. Try a burst to see which arrivals the current balance covers."));
			return;
		}
		elements["request-timeline"].replaceChildren(...history.map(event => {
			const button = element("button", `request-event ${event.status}`);
			button.type = "button";
			button.disabled = busy;
			button.dataset.request = String(event.id);
			button.setAttribute("aria-pressed", String(event.id === selected));
			button.setAttribute("aria-label", `Request ${event.id} at ${formatTime(event.at)}: ${event.status}, cost ${tokenCount(event.cost)}. Inspect decision.`);
			button.append(element("span", "event-index", `#${event.id}`), element("b", "", event.allowed ? "✓" : "×"), element("span", "event-time", `${formatTokens(event.at)} s`));
			scope.listen(button, "click", () => {
				selected = event.id;
				for(const item of elements["request-timeline"].children) item.setAttribute("aria-pressed", String(item === button));
				renderDecision();
			});
			return button;
		}));
		const active = elements["request-timeline"].querySelector('[aria-pressed="true"]');
		if(active)
		{
			const bounds = active.getBoundingClientRect();
			const viewport = elements["request-timeline"].getBoundingClientRect();
			if(bounds.bottom > viewport.bottom) elements["request-timeline"].scrollTop += bounds.bottom - viewport.bottom + 5;
			if(bounds.top < viewport.top) elements["request-timeline"].scrollTop -= viewport.top - bounds.top + 5;
		}
	};

	const render = () => {
		renderControls();
		renderBalance();
		renderSummary();
		renderTimeline();
		renderDecision();
	};

	const showError = error => {
		busy = true;
		stopClock();
		elements["runtime-status"].classList.add("failed");
		elements["runtime-status"].textContent = "Lean/Wasm could not complete the request";
		elements["result-title"].textContent = "The request did not complete.";
		elements["result-copy"].textContent = error instanceof Error ? error.message : String(error);
		console.error(error);
	};

	const advance = timestamp => {
		const result = bucket.advance(timestamp);
		now = result.timestamp;
		tokens = result.tokens;
	};

	const applyRequest = (timestamp, requestCost) => {
		const result = bucket.request(timestamp, requestCost * CREDITS_PER_TOKEN);
		now = result.timestamp;
		tokens = result.tokens;
		const event = { ...result, id: ++requestCount, at: timestamp, cost: requestCost * CREDITS_PER_TOKEN };
		history.push(event);
		if(history.length > HISTORY_LIMIT) history.shift();
		if(result.allowed) allowedCount++;
		else throttledCount++;
		selected = event.id;
		return event;
	};

	const tick = frameTime => {
		if(!playing || busy || !alive) return;
		if(!previousFrame) previousFrame = frameTime;
		frameRemainder += Math.min(100, frameTime - previousFrame);
		previousFrame = frameTime;
		if(frameRemainder >= 32)
		{
			const delta = Math.floor(frameRemainder);
			frameRemainder -= delta;
			try
			{
				let arrivals = false;
				if(example)
				{
					example.elapsed += delta;
					while(example.index < 8 && example.elapsed >= example.index * 110)
					{
						applyRequest(0, 1);
						example.index++;
						arrivals = true;
					}
					if(example.elapsed >= 880)
					{
						const target = Math.min(1000, example.elapsed - 880);
						while(example.index < EXAMPLE_REQUESTS.length && EXAMPLE_REQUESTS[example.index].timestamp <= target)
						{
							const request = EXAMPLE_REQUESTS[example.index++];
							applyRequest(request.timestamp, request.cost);
							arrivals = true;
						}
						advance(target);
					}
					if(example.index === EXAMPLE_REQUESTS.length)
					{
						example = null;
						stopClock();
						elements["scenario-copy"].textContent = "The eight-request burst passed five and throttled three. Refill admitted another request at 0.5 s and at 1 s.";
						elements["interaction-status"].textContent = "Example complete. Seven requests allowed, three throttled. The clock is paused at one second.";
					}
				}
				else advance(now + delta);
				renderBalance();
				if(arrivals)
				{
					renderSummary();
					renderTimeline();
					renderDecision();
				}
			}
			catch(error)
			{
				if(!scope.active) return; showError(error); }
		}
		if(playing) frame = scope.requestAnimationFrame(tick);
	};

	const startClock = () => {
		if(busy || playing) return;
		playing = true;
		previousFrame = 0;
		frameRemainder = 0;
		renderControls();
		renderBalance();
		frame = scope.requestAnimationFrame(tick);
	};

	const reset = async ({ initial = false, replay = false, restore } = {}) => {
		const currentRevision = ++revision;
		busy = true;
		stopClock();
		example = null;
		bucket?.dispose();
		bucket = undefined;
		if(initial || replay)
		{
			({ capacity, rate, cost } = EXAMPLE_CONFIG);
			elements.capacity.value = String(capacity);
			elements.rate.value = String(rate);
			elements["request-cost"].value = String(cost);
		}
		try
		{
			const created = await createBucket({ capacity: capacity * CREDITS_PER_TOKEN, rate, now: restore?.now ?? 0 });
			if(currentRevision !== revision || !alive)
			{
				created.dispose();
				return;
			}
			bucket = created;
			({ tokens, timestamp: now } = bucket.snapshot());
			history = [];
			allowedCount = 0;
			throttledCount = 0;
			requestCount = 0;
			selected = null;
			if(restore)
			{
				// Restore through the compiled API: debit a full bucket at the saved time.
				bucket.request(restore.now, capacity * CREDITS_PER_TOKEN - restore.tokens);
				({ tokens, timestamp: now } = bucket.snapshot());
				({ history, allowedCount, throttledCount, requestCount, selected } = restore);
			}
			if(initial) for(const request of EXAMPLE_REQUESTS.slice(0, 8)) applyRequest(request.timestamp, request.cost);
			busy = false;
			elements["runtime-status"].classList.remove("failed");
			elements["runtime-status"].textContent = "Lean/Wasm ready · decisions checked in Lean";
			elements["scenario-copy"].textContent = initial
				? "Eight requests just arrived together at 0 s. Replay the example to watch refill admit two later arrivals."
				: replay ? "Eight requests arrive at 0 s, then one at 0.5 s and one at 1 s. The display separates simultaneous arrivals so you can inspect them."
					: `Your bucket starts full at 0 s. Each request costs ${cost} ${cost === 1 ? "token" : "tokens"}.`;
			if(restore) elements["scenario-copy"].textContent = restore.scenarioCopy;
			renderScale();
			render();
			if(replay)
			{
				example = { elapsed: 0, index: 0 };
				startClock();
			}
		}
		catch(error)
		{
			if(!scope.active) return; if(currentRevision === revision && alive) showError(error); }
	};

	const send = count => {
		if(busy) return;
		undo.edited();
		try
		{
			example = null;
			let passed = 0;
			for(let index = 0; index < count; index++) if(applyRequest(now, cost).allowed) passed++;
			elements["scenario-copy"].textContent = count === 1 ? `One request arrived at ${formatTime(now)} and was ${passed ? "allowed" : "throttled"}.`
				: `A burst of ${count} requests arrived at ${formatTime(now)}: ${passed} allowed, ${count - passed} throttled.`;
			elements["interaction-status"].textContent = elements["scenario-copy"].textContent;
			render();
		}
		catch(error)
		{
			if(!scope.active) return; showError(error); }
	};

	scope.listen(elements["send-request"], "click", () => send(1));
	for(const button of root.querySelectorAll("[data-burst]")) scope.listen(button, "click", () => send(Number(button.dataset.burst)));
	for(const button of root.querySelectorAll("[data-advance]")) scope.listen(button, "click", () => {
		if(busy) return;
		undo.edited();
		stopClock();
		example = null;
		try
		{
			advance(now + Number(button.dataset.advance));
			renderBalance();
			elements["interaction-status"].textContent = `Clock advanced to ${formatTime(now)}. ${tokenCount(tokens)} available.`;
		}
		catch(error)
	{
	if(!scope.active) return; showError(error); }
	});
	scope.listen(elements["play-clock"], "click", () => {
		undo.edited();
		if(playing) stopClock();
		else startClock();
		renderBalance();
	});
	const undo = createUndoLine(elements["scenario-copy"], {
		text: elements["scenario-copy"]
		, listen: scope.listen
		, onDispose: scope.onDispose
		, restored: "Restored the previous requests and settings."
		, restore: snapshot => {
			({ capacity, rate, cost } = snapshot);
			elements.capacity.value = String(capacity);
			elements.rate.value = String(rate);
			elements["request-cost"].value = String(cost);
			void reset({ restore: snapshot });
		}
	});
	const keep = message => { if(requestCount) undo.replaced(message, structuredClone(snapshot())); };
	scope.listen(elements["reset-bucket"], "click", () => {
		keep("Refilled the bucket and cleared the requests.");
		void reset();
	});
	scope.listen(elements["replay-example"], "click", () => {
		keep("Replaying the example burst.");
		void reset({ replay: true });
	});
	for(const name of ["capacity", "rate"])
	{
		scope.listen(elements[name], "input", () => {
			const value = Number(elements[name].value);
			elements[`${name}-value`].textContent = name === "capacity" ? `${value} tokens` : `${value} ${value === 1 ? "token" : "tokens"} / second`;
		});
		scope.listen(elements[name], "change", () => {
			keep("The new setting starts a full bucket and clears the requests.");
			capacity = Number(elements.capacity.value);
			rate = Number(elements.rate.value);
			void reset();
		});
	}
	scope.listen(elements["request-cost"], "change", () => {
		undo.edited();
		cost = Math.min(20, Math.max(1, Math.round(Number(elements["request-cost"].value) || 1)));
		elements["request-cost"].value = String(cost);
		example = null;
	});
	scope.listen(globalThis.document, "visibilitychange", () => {
		if(globalThis.document.hidden)
		{
			stopClock();
			renderBalance();
		}
	});
	scope.listen(globalThis, "pagehide", () => {
		alive = false;
		busy = true;
		revision++;
		stopClock();
		bucket?.dispose();
		bucket = undefined;
	});
	scope.listen(globalThis, "pageshow", event => {
		if(event.persisted)
		{
			alive = true;
			void reset({ restore: snapshot() });
		}
	});

	mountBenchmark(scope);
	void reset(saved.history ? { restore: saved } : { initial: true });
};
