/**
 * Draw the Lean Bridge model in the home hero and turn it a few degrees
 * toward the pointer. Dragging it sideways spins it to any angle; it settles
 * back when the pointer leaves it. The model is the poster's bridge: flat colors under one
 * sun, with ink lines on its hard edges. It needs no library; where WebGL is
 * missing, the figure shows a picture of the same view.
 *
 * @file
 */
const { document } = globalThis;

// The poster's camera: an orthographic view from the left, above the deck.
const azimuth = Math.atan(Math.sqrt(.278 / .37));
const elevation = Math.asin(Math.sqrt(.278 * .37));
const pixelsPerUnit = 25 / Math.cos(azimuth);
const aim = [0, .82 + 212 / (pixelsPerUnit * Math.cos(elevation)), 0];
// Half the poster frame, 1020 by 680 poster pixels, with room for the model to turn.
const halfWidth = 510 / pixelsPerUnit * 1.07;
const halfHeight = 340 / pixelsPerUnit * 1.07;
// How far the model turns when the pointer is at an edge of the window, in radians.
const reach = { turn: .16, tilt: .05 };

// Ink lines on these parts, with their widths in model units, as on the poster.
const inked = { Lambda: .049, Footings: .022, Caps: .027, Deck: .025, Girder: .022 };
const ink = [14 / 255, 34 / 255, 43 / 255];
// The thin parts: cables, rails, balusters, and the trim under the deck. Each piece is a prism narrower
// than a pixel or two, which flickers as it turns if drawn as a solid. They are drawn as lines along
// their middles instead. Near black on the pale page, a light slate on the dark one.
const fine = new Set(['Stays', 'Rails', 'Balusters', 'Trim']);
const fineTone = { light: [16 / 255, 30 / 255, 44 / 255], dark: [148 / 255, 166 / 255, 190 / 255] };

const surfaceVertex = `
attribute vec3 position, normal, color;
uniform mat4 view, projection;
varying vec3 shade, face;
void main()
{
	shade = color;
	face = normal;
	gl_Position = projection * view * vec4(position, 1.0);
}`;
// One sun and a sky, as the poster's light rig sets them; colors are linear until the last line.
const surfaceFragment = `
precision mediump float;
varying vec3 shade, face;
void main()
{
	vec3 n = normalize(face);
	float sun = max(dot(n, normalize(vec3(-14.0, 26.0, 13.0))), 0.0);
	vec3 sky = mix(vec3(1.0, 0.855, 0.738), vec3(0.887, 1.0, 0.973), 0.5 + 0.5 * n.y);
	vec3 lit = shade * (sky * 0.82 + vec3(1.0, 0.982, 0.939) * 2.85 * sun) / 3.14159;
	gl_FragColor = vec4(pow(min(lit, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;
// A line is a quad between its two ends, widened across its direction on screen by half its width
// and one more pixel. The fragment shader fills each pixel by the share of it the line covers, so a
// line of any width, even under a pixel, has a smooth edge and does not flicker as it turns.
const lineVertex = `
attribute vec3 from, to, corner;
attribute float kind;
uniform mat4 view, projection;
uniform float gain, scale;
varying float across, radius, part;
void main()
{
	vec3 a = (view * vec4(from, 1.0)).xyz;
	vec3 b = (view * vec4(to, 1.0)).xyz;
	vec2 along = b.xy - a.xy;
	float span = length(along);
	along = span > 0.00001 ? along / span : vec2(1.0, 0.0);
	// Half the width in pixels; only ink lines are widened on a small canvas.
	radius = corner.z * (kind > 0.5 ? 1.0 : gain) * scale * 0.5;
	across = corner.y * (radius + 1.0);
	part = kind;
	vec3 point = mix(a, b, corner.x);
	point.xy += (vec2(-along.y, along.x) * across + along * (corner.x * 2.0 - 1.0) * radius) / scale;
	// Nearer by a hair, so a line is not lost in the face it borders.
	point.z += 0.06;
	gl_Position = projection * vec4(point, 1.0);
}`;
const lineFragment = `
precision mediump float;
uniform vec3 ink, fine;
varying float across, radius, part;
void main()
{
	float off = abs(across);
	float cover = clamp(min(off + 0.5, radius) - max(off - 0.5, -radius), 0.0, 1.0);
	gl_FragColor = vec4((part > 0.5 ? fine : ink) * cover, cover);
}`;

/**
 * Read the meshes of a binary glTF file whose nodes carry no transform:
 * positions, normals, indices, a base color, and vertex colors where present.
 *
 * @param buffer - Contents of the .glb file.
 */
function readModel(buffer)
{
	const data = new DataView(buffer);
	if(data.getUint32(0, true) !== 0x46546c67) throw new Error('Not a binary glTF file');
	const jsonLength = data.getUint32(12, true);
	const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)));
	const binary = 20 + jsonLength + 8;
	const sizes = { SCALAR: 1, VEC3: 3 };
	const read = (index, Type) => {
		const accessor = json.accessors[index];
		const view = json.bufferViews[accessor.bufferView];
		const start = binary + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
		const length = accessor.count * sizes[accessor.type];
		return new Type(buffer.slice(start, start + length * Type.BYTES_PER_ELEMENT));
	};
	return json.nodes.filter(node => node.mesh !== undefined).map(node => {
		const [part] = json.meshes[node.mesh].primitives;
		const base = json.materials[part.material].pbrMetallicRoughness.baseColorFactor ?? [1, 1, 1];
		return {
			name: node.name
			, base: base.slice(0, 3)
			, positions: read(part.attributes.POSITION, Float32Array)
			, normals: read(part.attributes.NORMAL, Float32Array)
			, colors: part.attributes.COLOR_0 === undefined ? null : read(part.attributes.COLOR_0, Float32Array)
			, indices: read(part.indices, Uint16Array)
		};
	});
}

/**
 * Find the hard edges of a mesh: where two faces meet at more than 22 degrees,
 * or where a face has no neighbor. Returns the end points of each edge.
 *
 * @param mesh - One mesh from readModel.
 * @param mesh.positions - Three coordinates per vertex.
 * @param mesh.indices - Three vertex numbers per triangle.
 */
function hardEdges({ positions, indices })
{
	const point = index => [positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2]];
	const name = index => point(index).map(value => Math.round(value * 1e4)).join();
	const open = new Map();
	const edges = [];
	const limit = Math.cos(22 * Math.PI / 180);
	for(let offset = 0; offset < indices.length; offset += 3)
	{
		const corners = [indices[offset], indices[offset + 1], indices[offset + 2]];
		const [a, b, c] = corners.map(point);
		const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
		const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
		const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
		const length = Math.hypot(...cross);
		if(length === 0) continue;
		const normal = cross.map(value => value / length);
		for(let side = 0; side < 3; side++)
		{
			const start = corners[side];
			const end = corners[(side + 1) % 3];
			const key = [name(start), name(end)].sort().join('|');
			const other = open.get(key);
			if(other === undefined)
			{
				open.set(key, { normal, ends: [point(start), point(end)] });
				continue;
			}
			open.delete(key);
			if(normal[0] * other.normal[0] + normal[1] * other.normal[1] + normal[2] * other.normal[2] <= limit) edges.push(other.ends);
		}
	}
	return [...edges, ...[...open.values()].map(edge => edge.ends)];
}

/**
 * Reduce a mesh of separate thin prisms to one line per prism: the middles of
 * its two ends, and its width.
 *
 * @param mesh - One mesh from readModel.
 * @param mesh.positions - Three coordinates per vertex.
 * @param mesh.indices - Three vertex numbers per triangle.
 */
function middleLines({ positions, indices })
{
	const point = index => [positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2]];
	// Corners at the same place are one corner; corners joined by a triangle are one piece.
	const corners = new Map();
	const owner = [];
	const find = corner => {
		while(owner[corner] !== corner) corner = owner[corner] = owner[owner[corner]];
		return corner;
	};
	const cornerOf = index => {
		const at = point(index);
		const name = at.map(value => Math.round(value * 1e4)).join();
		if(!corners.has(name))
		{
			corners.set(name, { at, number: owner.length });
			owner.push(owner.length);
		}
		return corners.get(name).number;
	};
	for(let offset = 0; offset < indices.length; offset += 3)
	{
		const [a, b, c] = [0, 1, 2].map(step => cornerOf(indices[offset + step]));
		owner[find(a)] = find(b);
		owner[find(b)] = find(c);
	}
	const pieces = new Map();
	for(const { at, number } of corners.values())
	{
		const piece = find(number);
		if(!pieces.has(piece)) pieces.set(piece, []);
		pieces.get(piece).push(at);
	}
	const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
	const farthest = (points, origin) => points.reduce((best, candidate) => distance(candidate, origin) > distance(best, origin) ? candidate : best);
	const middle = points => [0, 1, 2].map(axis => points.reduce((sum, at) => sum + at[axis], 0) / points.length);
	return [...pieces.values()].map(points => {
		// The two corners farthest apart lie at opposite ends; every corner belongs to the nearer end.
		const one = farthest(points, points[0]);
		const other = farthest(points, one);
		const from = middle(points.filter(at => distance(at, one) <= distance(at, other)));
		const to = middle(points.filter(at => distance(at, one) > distance(at, other)));
		const length = distance(from, to);
		const axis = from.map((value, index) => (to[index] - value) / length);
		const outward = points.map(at => {
			const offset = at.map((value, index) => value - from[index]);
			const run = offset[0] * axis[0] + offset[1] * axis[1] + offset[2] * axis[2];
			return Math.sqrt(Math.max(0, offset[0] ** 2 + offset[1] ** 2 + offset[2] ** 2 - run ** 2));
		});
		// Corner to corner, and a tenth more: a flat line needs it to weigh what the lit prism did.
		return { from, to, width: 2.2 * outward.reduce((sum, value) => sum + value, 0) / outward.length };
	});
}

/**
 * Compile one shader program and look up its attributes and uniforms.
 *
 * @param gl - WebGL context.
 * @param vertex - Vertex shader source.
 * @param fragment - Fragment shader source.
 * @param names - Attribute and uniform names.
 * @param names.attributes - Attribute names.
 * @param names.uniforms - Uniform names.
 */
function program(gl, vertex, fragment, { attributes, uniforms })
{
	const linked = gl.createProgram();
	for(const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]])
	{
		const shader = gl.createShader(type);
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		if(!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
		gl.attachShader(linked, shader);
	}
	gl.linkProgram(linked);
	if(!gl.getProgramParameter(linked, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(linked));
	return {
		linked
		, attributes: Object.fromEntries(attributes.map(name => [name, gl.getAttribLocation(linked, name)]))
		, uniforms: Object.fromEntries(uniforms.map(name => [name, gl.getUniformLocation(linked, name)]))
	};
}

/**
 * The camera's view matrix after turning it about the point it looks at.
 *
 * @param turn - Added azimuth, in radians.
 * @param tilt - Added elevation, in radians.
 */
function viewMatrix(turn, tilt)
{
	const a = azimuth + turn;
	const e = elevation + tilt;
	// Unit vector from the aim point to the camera, then the camera's right and up.
	const back = [-Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
	const right = [Math.cos(a), 0, Math.sin(a)];
	const up = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];
	const eye = aim.map((value, axis) => value + back[axis] * 68);
	const along = axis => -(axis[0] * eye[0] + axis[1] * eye[1] + axis[2] * eye[2]);
	return new Float32Array([
		right[0], up[0], back[0], 0
		, right[1], up[1], back[1], 0
		, right[2], up[2], back[2], 0
		, along(right), along(up), along(back), 1
	]);
}

/**
 * Upload the model once and return a function that draws it from an angle.
 *
 * @param gl - WebGL context.
 * @param meshes - Meshes from readModel.
 */
function prepare(gl, meshes)
{
	const surface = program(gl, surfaceVertex, surfaceFragment, { attributes: ['position', 'normal', 'color'], uniforms: ['view', 'projection'] });
	const line = program(gl, lineVertex, lineFragment, { attributes: ['from', 'to', 'corner', 'kind'], uniforms: ['view', 'projection', 'ink', 'fine', 'gain', 'scale'] });
	const buffer = (target, data) => {
		const made = gl.createBuffer();
		gl.bindBuffer(target, made);
		gl.bufferData(target, data, gl.STATIC_DRAW);
		return made;
	};
	const parts = meshes.filter(mesh => !fine.has(mesh.name)).map(mesh => {
		// A mesh without vertex colors is its base color at every vertex.
		const colors = new Float32Array(mesh.positions.length);
		for(let index = 0; index < colors.length; index++) colors[index] = (mesh.colors?.[index] ?? 1) * mesh.base[index % 3];
		return {
			count: mesh.indices.length
			, position: buffer(gl.ARRAY_BUFFER, mesh.positions)
			, normal: buffer(gl.ARRAY_BUFFER, mesh.normals)
			, color: buffer(gl.ARRAY_BUFFER, colors)
			, index: buffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indices)
		};
	});
	// Each line is two triangles: its ends, which end and side a corner is on, its width, and its kind.
	const quads = [];
	const add = (from, to, width, kind) => {
		for(const [end, side] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) quads.push(...from, ...to, end, side, width, kind);
	};
	// Ink lines first, so a thin part in front of an edge is drawn over it.
	for(const mesh of meshes.filter(candidate => inked[candidate.name] !== undefined))
	{
		for(const [from, to] of hardEdges(mesh)) add(from, to, inked[mesh.name], 0);
	}
	for(const mesh of meshes.filter(candidate => fine.has(candidate.name)))
	{
		for(const { from, to, width } of middleLines(mesh)) add(from, to, width, 1);
	}
	const lines = buffer(gl.ARRAY_BUFFER, new Float32Array(quads));
	const projection = new Float32Array([
		1 / halfWidth, 0, 0, 0
		, 0, 1 / halfHeight, 0, 0
		, 0, 0, -2 / 179.9, 0
		, 0, 0, -180.1 / 179.9, 1
	]);
	// Every corner of the model, to find how much of the frame it fills from an angle.
	const corners = meshes.map(mesh => mesh.positions);
	// The poster's frame holds the model at the poster's angle and a little either side. Seen nearer to
	// face on, the deck is wider than the frame, so the model is drawn smaller by just enough to fit.
	const fitTo = view => {
		let across = 0;
		let upward = 0;
		for(const positions of corners)
		{
			for(let index = 0; index < positions.length; index += 3)
			{
				const [x, y, z] = [positions[index], positions[index + 1], positions[index + 2]];
				across = Math.max(across, Math.abs(view[0] * x + view[4] * y + view[8] * z + view[12]));
				upward = Math.max(upward, Math.abs(view[1] * x + view[5] * y + view[9] * z + view[13]));
			}
		}
		return Math.min(1, (halfWidth - .6) / across, (halfHeight - .6) / upward);
	};
	gl.enable(gl.DEPTH_TEST);
	gl.depthFunc(gl.LEQUAL);
	gl.enable(gl.CULL_FACE);
	// Colors leave the shaders already multiplied by their coverage.
	gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
	gl.clearColor(0, 0, 0, 0);
	return (turn, tilt, darkPage) => {
		const view = viewMatrix(turn, tilt);
		const fit = fitTo(view);
		projection[0] = fit / halfWidth;
		projection[5] = fit / halfHeight;
		// Pixels of the canvas per model unit.
		const scale = gl.drawingBufferWidth / (2 * halfWidth) * fit;
		gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
		gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
		gl.useProgram(surface.linked);
		gl.uniformMatrix4fv(surface.uniforms.view, false, view);
		gl.uniformMatrix4fv(surface.uniforms.projection, false, projection);
		gl.disableVertexAttribArray(line.attributes.kind);
		for(const part of parts)
		{
			for(const name of ['position', 'normal', 'color'])
			{
				gl.bindBuffer(gl.ARRAY_BUFFER, part[name]);
				gl.enableVertexAttribArray(surface.attributes[name]);
				gl.vertexAttribPointer(surface.attributes[name], 3, gl.FLOAT, false, 0, 0);
			}
			gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, part.index);
			gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_SHORT, 0);
		}
		gl.useProgram(line.linked);
		gl.uniformMatrix4fv(line.uniforms.view, false, view);
		gl.uniformMatrix4fv(line.uniforms.projection, false, projection);
		gl.uniform3fv(line.uniforms.ink, ink);
		gl.uniform3fv(line.uniforms.fine, darkPage ? fineTone.dark : fineTone.light);
		gl.uniform1f(line.uniforms.scale, scale);
		// On a small canvas the poster's ink widths fall under a pixel; keep the widest at 1.25 pixels or more.
		gl.uniform1f(line.uniforms.gain, Math.max(1, 1.25 / (inked.Lambda * scale)));
		gl.bindBuffer(gl.ARRAY_BUFFER, lines);
		for(const [name, size, offset] of [['from', 3, 0], ['to', 3, 12], ['corner', 3, 24], ['kind', 1, 36]])
		{
			gl.enableVertexAttribArray(line.attributes[name]);
			gl.vertexAttribPointer(line.attributes[name], size, gl.FLOAT, false, 40, offset);
		}
		// A line faces the camera whichever way it runs, and its soft edge must not hide what is behind it.
		gl.disable(gl.CULL_FACE);
		gl.enable(gl.BLEND);
		gl.depthMask(false);
		gl.drawArrays(gl.TRIANGLES, 0, quads.length / 10);
		gl.depthMask(true);
		gl.disable(gl.BLEND);
		gl.enable(gl.CULL_FACE);
	};
}

/**
 * Show the model in a figure. The figure names the model file and the two
 * pictures to fall back on in its data attributes.
 *
 * @param figure - Element marked data-hero-model.
 */
async function mountHeroModel(figure)
{
	const root = document.documentElement;
	const darkPage = () => !root.classList.contains('light');
	const picture = () => {
		const image = document.createElement('img');
		const show = () => { image.src = darkPage() ? figure.dataset.dark : figure.dataset.light; };
		image.alt = '';
		show();
		new globalThis.MutationObserver(show).observe(root, { attributes: true, attributeFilter: ['class'] });
		figure.replaceChildren(image);
		figure.dataset.state = 'picture';
	};
	const canvas = document.createElement('canvas');
	const gl = canvas.getContext('webgl', { alpha: true, antialias: true });
	if(!gl) return picture();
	let draw;
	try
	{
		const response = await globalThis.fetch(figure.dataset.heroModel);
		if(!response.ok) throw new Error('Model request failed: ' + response.status);
		draw = prepare(gl, readModel(await response.arrayBuffer()));
	}
	catch(error)
	{
		globalThis.console.warn(error);
		return picture();
	}
	const still = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
	// `turn` and `tilt` follow the pointer by a few degrees. `spin` is what a drag has added.
	const now = { turn: 0, tilt: 0, spin: 0 };
	const goal = { turn: 0, tilt: 0, spin: 0 };
	let drag = null;
	let pending = 0;
	const frame = () => {
		pending = 0;
		const width = Math.round(canvas.clientWidth * Math.min(globalThis.devicePixelRatio, 2));
		const height = Math.round(canvas.clientHeight * Math.min(globalThis.devicePixelRatio, 2));
		if(width === 0 || height === 0) return;
		if(canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
		let settled = true;
		for(const axis of ['turn', 'tilt', 'spin'])
		{
			const gap = goal[axis] - now[axis];
			now[axis] = Math.abs(gap) < .0004 ? goal[axis] : now[axis] + gap * .08;
			settled &&= now[axis] === goal[axis];
		}
		draw(now.turn + now.spin, now.tilt, darkPage());
		figure.dataset.state = 'model';
		if(!settled) pending = globalThis.requestAnimationFrame(frame);
	};
	// Nothing is drawn while the hero is scrolled out of view.
	let seen = true;
	const redraw = () => {
		if(seen) pending ||= globalThis.requestAnimationFrame(frame);
	};
	const point = event => {
		if(drag || still.matches || event.pointerType === 'touch') return;
		goal.turn = (event.clientX / globalThis.innerWidth - .5) * 2 * reach.turn;
		goal.tilt = (event.clientY / globalThis.innerHeight - .5) * 2 * reach.tilt;
		redraw();
	};
	globalThis.addEventListener('pointermove', point, { passive: true });
	// Return to the poster's angle by the shorter way round.
	const settle = () => {
		now.spin -= Math.round(now.spin / (2 * Math.PI)) * 2 * Math.PI;
		goal.spin = 0;
		if(still.matches) now.spin = 0;
		redraw();
	};
	// When the pointer leaves the window the model returns to the poster's angle.
	root.addEventListener('pointerleave', () => {
		Object.assign(goal, { turn: 0, tilt: 0 });
		if(!drag) settle();
		redraw();
	});
	// Dragging sideways spins the model to any angle: across its own width is half a turn.
	canvas.addEventListener('pointerdown', event => {
		if(event.button !== 0 || !event.isPrimary) return;
		event.preventDefault();
		drag = { id: event.pointerId, x: event.clientX };
		canvas.setPointerCapture(event.pointerId);
		figure.dataset.dragging = '';
	});
	canvas.addEventListener('pointermove', event => {
		if(drag?.id !== event.pointerId) return;
		now.spin += (event.clientX - drag.x) / canvas.clientWidth * Math.PI;
		goal.spin = now.spin;
		drag.x = event.clientX;
		redraw();
	});
	const release = event => {
		if(drag?.id !== event.pointerId) return;
		drag = null;
		delete figure.dataset.dragging;
		const box = figure.getBoundingClientRect();
		const outside = event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
		if(outside || event.type === 'pointercancel') settle();
	};
	canvas.addEventListener('pointerup', release);
	canvas.addEventListener('pointercancel', release);
	// After a drag the model keeps its angle until the pointer leaves it, then settles back.
	figure.addEventListener('pointerleave', () => {
		if(!drag && goal.spin !== 0) settle();
	});
	new globalThis.IntersectionObserver(([entry]) => {
		seen = entry.isIntersecting;
		redraw();
	}).observe(figure);
	new globalThis.ResizeObserver(redraw).observe(canvas);
	new globalThis.MutationObserver(redraw).observe(root, { attributes: true, attributeFilter: ['class'] });
	canvas.addEventListener('webglcontextlost', event => {
		event.preventDefault();
		globalThis.cancelAnimationFrame(pending);
		picture();
	});
	figure.replaceChildren(canvas);
	redraw();
}

/**
 * Load the model once the hero has two columns: it stands beside the text, so
 * a narrow page never fetches it.
 *
 * @param figure - Element marked data-hero-model.
 */
function showHeroModel(figure)
{
	const wide = globalThis.matchMedia('(min-width: 1040px)');
	const start = () => {
		if(!wide.matches || figure.dataset.state) return;
		figure.dataset.state = 'loading';
		mountHeroModel(figure);
	};
	wide.addEventListener('change', start);
	start();
}

const marked = document.querySelector('[data-hero-model]');
if(marked) showHeroModel(marked);
