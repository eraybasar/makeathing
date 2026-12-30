// The room's own small renderer (WebGL 2, no library): each object lit from above, its shadow on the floor and its
// mirror image under it, on a see-through ground, so that the page's light shines through. It draws when it is told to.

import type { Solid } from "./solid.ts";

export type Placed = {
	readonly solid: Solid;
	readonly x: number;
	readonly z: number;
	readonly turn: number;
	/** Its size, 1 as the model is. */
	readonly fit: number;
	readonly here: number;
	readonly lit: number;
	/** What its groups do now (see `Moves`); without it, all of it is at rest. */
	readonly pose?: Float32Array;
};

const OBJECT = `#version 300 es
layout(location=0) in vec3 spot; layout(location=1) in vec3 normal; layout(location=2) in vec4 color;
layout(location=3) in vec2 group; layout(location=4) in float share;
uniform mat4 camera; uniform vec4 place; uniform float fit; uniform float mirror; uniform float moving; uniform vec4 pose[192];
out vec3 n; out vec3 w; out vec4 paint;
vec3 upright(vec3 p) { p = vec3(p.x, p.z, -p.y); return vec3(p.x * place.z + p.z * place.w, p.y, p.z * place.z - p.x * place.w); }
vec3 going(float g, vec4 p) { int k = int(g + 0.5) * 3; return vec3(dot(pose[k], p), dot(pose[k + 1], p), dot(pose[k + 2], p)); }
vec3 moved(vec4 p) { return moving > 0.5 ? mix(going(group.x, p), going(group.y, p), share) : p.xyz; }
void main() {
	w = upright(moved(vec4(spot, 1.0))) * fit; n = upright(moved(vec4(normal, 0.0))); paint = color;
	gl_Position = camera * vec4(w.x + place.x, w.y * mirror, w.z + place.y, 1.0);
}`;
const PAINT = `#version 300 es
precision highp float;
in vec3 n; in vec3 w; in vec4 paint; uniform float here; uniform float lit; uniform float mirror; out vec4 o;
void main() {
	vec3 eye = normalize(vec3(0.0, 0.17, 1.0)), N = normalize(n); if (dot(N, eye) < 0.0) N = -N;
	vec3 key = normalize(vec3(-0.55, 0.9, 0.75)), base = pow(paint.rgb, vec3(2.2));
	float high = N.y * 0.5 + 0.5, sun = max(dot(N, key), 0.0), rim = pow(1.0 - max(dot(N, eye), 0.0), 3.0);
	float shine = pow(max(dot(N, normalize(key + eye)), 0.0), 42.0);
	float ground = mix(0.62, 1.0, smoothstep(0.0, 0.22, w.y));
	vec3 c = base * (mix(vec3(0.16, 0.15, 0.15), vec3(0.42, 0.45, 0.5), high) * ground + sun * vec3(1.0, 0.96, 0.9) * 0.95);
	c += shine * 0.16 + rim * high * vec3(0.55, 0.7, 0.9) * 0.16;
	c = pow(clamp(c * lit, 0.0, 1.0), vec3(1.0 / 2.2));
	float a = here * paint.a * (mirror < 0.0 ? 0.3 * pow(max(1.0 - w.y / 0.55, 0.0), 1.6) : 1.0);
	o = vec4(c * a, a);
}`;
const FLOOR = `#version 300 es
layout(location=0) in vec2 at; uniform mat4 camera; uniform vec4 place; uniform vec2 foot; out vec2 q;
void main() { q = at; vec2 p = at * foot; gl_Position = camera * vec4(place.x + p.x * place.z + p.y * place.w, 0.0, place.y + p.y * place.z - p.x * place.w, 1.0); }`;
const SHADOW = `#version 300 es
precision highp float; in vec2 q; uniform float here; out vec4 o;
void main() { float a = 1.0 - smoothstep(0.35, 1.0, length(q)); o = vec4(0.0, 0.0, 0.0, a * a * 0.62 * here); }`;

type Kept = { readonly array: WebGLVertexArrayObject; readonly buffers: readonly WebGLBuffer[]; used: number };
type Program = { readonly program: WebGLProgram; readonly at: (name: string) => WebGLUniformLocation | null };

export class Scene {
	readonly #gl: WebGL2RenderingContext;
	readonly #object: Program;
	readonly #floor: Program;
	readonly #square: WebGLVertexArrayObject;
	readonly #kept = new Map<Solid, Kept>();
	#turn = 0;

	/** Throws where the page can't draw in 3D. */
	constructor(canvas: HTMLCanvasElement) {
		const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
		if (gl === null) throw new Error("makeathing studio: no WebGL 2 here");
		this.#gl = gl;
		this.#object = this.#program(OBJECT, PAINT);
		this.#floor = this.#program(FLOOR, SHADOW);
		this.#square = gl.createVertexArray();
		gl.bindVertexArray(this.#square);
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
		gl.enableVertexAttribArray(0);
		gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
		gl.enable(gl.BLEND);
		gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
		gl.enable(gl.DEPTH_TEST);
		gl.depthFunc(gl.LEQUAL);
	}

	/** Draws `all`, the farthest first. */
	draw(all: readonly Placed[], camera: readonly number[]): void {
		const gl = this.#gl;
		this.#turn++;
		gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
		gl.clearColor(0, 0, 0, 0);
		gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
		const order = [...all].sort((a, b) => a.z - b.z);
		for (const { program, at } of [this.#object, this.#floor]) {
			this.#use(program);
			gl.uniformMatrix4fv(at("camera"), false, camera as number[]);
		}
		this.#use(this.#object.program);
		for (const each of order) this.#put(each, -1);
		// The mirror images lie under the floor: nothing above it is behind them.
		gl.clear(gl.DEPTH_BUFFER_BIT);
		this.#use(this.#floor.program);
		gl.bindVertexArray(this.#square);
		gl.depthMask(false);
		for (const each of order) {
			if (each.solid.airy) continue;
			const [w = 0, d = 0] = each.solid.size;
			this.#place(this.#floor, each);
			gl.uniform2f(this.#floor.at("foot"), w * each.fit * 0.66 + 0.06, d * each.fit * 0.66 + 0.06);
			gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		}
		gl.depthMask(true);
		this.#use(this.#object.program);
		for (const each of order) this.#put(each, 1);
		gl.bindVertexArray(null);
		for (const [solid, kept] of this.#kept) {
			// Out of sight for a while: its memory is for others.
			if (this.#turn - kept.used < 240) continue;
			gl.deleteVertexArray(kept.array);
			for (const buffer of kept.buffers) gl.deleteBuffer(buffer);
			this.#kept.delete(solid);
		}
	}

	/** Gives the graphics memory back. */
	close(): void {
		this.#gl.getExtension("WEBGL_lose_context")?.loseContext();
	}

	#use(program: WebGLProgram): void {
		this.#gl.useProgram(program);
	}

	#place({ at }: Program, { x, z, turn, here }: Placed): void {
		this.#gl.uniform4f(at("place"), x, z, Math.cos(turn), Math.sin(turn));
		this.#gl.uniform1f(at("here"), here);
	}

	#put(each: Placed, mirror: 1 | -1): void {
		const gl = this.#gl;
		const { at } = this.#object;
		const { solid } = each;
		const kept = this.#kept.get(solid) ?? this.#keep(solid);
		kept.used = this.#turn;
		this.#place(this.#object, each);
		gl.uniform1f(at("fit"), each.fit);
		gl.uniform1f(at("lit"), each.lit);
		gl.uniform1f(at("mirror"), mirror);
		gl.uniform1f(at("moving"), each.pose === undefined ? 0 : 1);
		if (each.pose !== undefined) gl.uniform4fv(at("pose"), each.pose);
		gl.bindVertexArray(kept.array);
		const opaque = () => gl.drawElements(gl.TRIANGLES, solid.solid, gl.UNSIGNED_INT, 0);
		// Half gone or mirrored, it is laid down in depth first: else its far side shines through its near one.
		if (each.here < 1 || mirror < 0) {
			gl.colorMask(false, false, false, false);
			opaque();
			gl.colorMask(true, true, true, true);
		}
		opaque();
		const clear = solid.triangles.length - solid.solid;
		if (clear === 0) return;
		gl.depthMask(false);
		gl.drawElements(gl.TRIANGLES, clear, gl.UNSIGNED_INT, solid.solid * 4);
		gl.depthMask(true);
	}

	#keep(solid: Solid): Kept {
		const gl = this.#gl;
		const array = gl.createVertexArray();
		const buffers = [gl.createBuffer(), gl.createBuffer()];
		gl.bindVertexArray(array);
		gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]!);
		gl.bufferData(gl.ARRAY_BUFFER, solid.corners, gl.STATIC_DRAW);
		gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]!);
		gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, solid.triangles, gl.STATIC_DRAW);
		for (const [n, size, type, from, part] of [
			[0, 3, gl.SHORT, 0, true],
			[1, 3, gl.BYTE, 8, true],
			[2, 4, gl.UNSIGNED_BYTE, 12, true],
			[3, 2, gl.UNSIGNED_BYTE, 6, false],
			[4, 1, gl.UNSIGNED_BYTE, 11, true],
		] as const) {
			gl.enableVertexAttribArray(n);
			gl.vertexAttribPointer(n, size, type, part, 16, from);
		}
		const kept = { array, buffers, used: this.#turn };
		this.#kept.set(solid, kept);
		return kept;
	}

	#program(vertex: string, fragment: string): Program {
		const gl = this.#gl;
		const program = gl.createProgram();
		for (const [type, text] of [
			[gl.VERTEX_SHADER, vertex],
			[gl.FRAGMENT_SHADER, fragment],
		] as const) {
			const shader = gl.createShader(type)!;
			gl.shaderSource(shader, text);
			gl.compileShader(shader);
			gl.attachShader(program, shader);
		}
		gl.linkProgram(program);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost())
			throw new Error(`makeathing studio: ${gl.getProgramInfoLog(program)}`);
		const known = new Map<string, WebGLUniformLocation | null>();
		const at = (name: string) => {
			if (!known.has(name)) known.set(name, gl.getUniformLocation(program, name));
			return known.get(name) ?? null;
		};
		return { program, at };
	}
}
