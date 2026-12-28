// Draws the world in high dynamic range, then adds contact shadows and glow and brings it back to what a screen can show.
import * as THREE from 'three';

const VERT = 'varying vec2 uv0; void main(){ uv0 = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (uniforms, fragmentShader, more = {}) => new THREE.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), vertexShader: VERT, fragmentShader: 'varying vec2 uv0;\n' + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...more });
const AO = `uniform sampler2D depth; uniform mat4 inv, proj; uniform vec2 px; uniform float near, far;
  vec3 at(vec2 uv){ float z = texture2D(depth, uv).x; vec4 p = inv * vec4(vec3(uv, z) * 2. - 1., 1.); return p.xyz / p.w; }
  void main(){
    if (texture2D(depth, uv0).x >= .99999) { gl_FragColor = vec4(1.); return; }
    vec3 p = at(uv0); if (p.z < -55.) { gl_FragColor = vec4(1., min(1., -p.z / 64.), 0., 1.); return; }
    vec3 r = at(uv0 + vec2(px.x, 0.)) - p, l = p - at(uv0 - vec2(px.x, 0.)), u = at(uv0 + vec2(0., px.y)) - p, d = p - at(uv0 - vec2(0., px.y));
    vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
    float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853, sum = 0., R = .75;
    vec2 size = R * vec2(proj[0][0], proj[1][1]) * .5 / -p.z; size = min(size, vec2(.18));
    for (int i = 0; i < 10; i++) {
      float f = (float(i) + .5) / 10., a = turn + float(i) * 2.399963; vec3 v = at(uv0 + vec2(cos(a), sin(a)) * size * sqrt(f)) - p;
      float q = dot(v, v); sum += max(0., dot(v, n) - .012 * -p.z * .12 - .01) / (sqrt(q) + .02) * smoothstep(R * R * 1.4, 0., q);
    }
    gl_FragColor = vec4(clamp(1. - sum / 10. * 2.1, 0., 1.), min(1., -p.z / 64.), 0., 1.);
  }`;
const BLUR = `uniform sampler2D src; uniform vec2 px; void main(){ vec2 c = texture2D(src, uv0).xy; float s = 0., w = 0.;
  for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) { vec2 t = texture2D(src, uv0 + (vec2(x, y) + .5) * px).xy; float k = 1. / (1. + abs(t.y - c.y) * 260.); s += t.x * k; w += k; } gl_FragColor = vec4(s / w, c.y, 0., 1.); }`;
const DOWN = `uniform sampler2D src; uniform vec2 px; uniform float first; vec3 g(vec2 o){ vec3 c = min(texture2D(src, uv0 + o * px).rgb, vec3(30.)); if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.2, 3.2, l); } return c; }
  void main(){ gl_FragColor = vec4(g(vec2(0.)) * .5 + (g(vec2(1.)) + g(vec2(-1.)) + g(vec2(1., -1.)) + g(vec2(-1., 1.))) * .125, 1.); }`;
const UP = `uniform sampler2D src; uniform vec2 px; void main(){ vec3 c = vec3(0.); for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) c += texture2D(src, uv0 + vec2(x, y) * px).rgb * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); gl_FragColor = vec4(c / 16., 1.); }`;
const FINAL = `uniform sampler2D src, ao, glow; uniform float useAo;
  void main(){
    vec3 c = texture2D(src, uv0).rgb; if (useAo > .5) { float a = texture2D(ao, uv0).x; c *= mix(vec3(1.), vec3(a) + (1. - a) * vec3(.1, .07, .05), .9); }
    c += texture2D(glow, uv0).rgb * .55; vec2 q = uv0 - .5; c *= 1. - dot(q, q) * .32;
    gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    float l = dot(gl_FragColor.rgb, vec3(.2126, .7152, .0722)); gl_FragColor.rgb = max(vec3(0.), mix(vec3(l), gl_FragColor.rgb, 1.05));
    #include <colorspace_fragment>
    gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
  }`;
const LEVELS = 5;

export class Post {
  constructor(renderer, { samples = 4, ao = true } = {}) {
    this.r = renderer; this.useAo = ao; this.samples = samples; this.size = new THREE.Vector2(); this.w = 0; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))); this.tri.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.tri);
    const V = () => new THREE.Vector2(); this.m = { ao: pass({ depth: null, inv: new THREE.Matrix4(), proj: new THREE.Matrix4(), px: V(), near: .1, far: 100 }, AO), blur: pass({ src: null, px: V() }, BLUR), down: pass({ src: null, px: V(), first: 0 }, DOWN), up: pass({ src: null, px: V() }, UP, { blending: THREE.AdditiveBlending, transparent: true }), final: pass({ src: null, ao: null, glow: null, useAo: ao ? 1 : 0 }, FINAL, { toneMapped: true }) };
  }
  resize() {
    this.r.getDrawingBufferSize(this.size); const { x: w, y: h } = this.size; if (w === this.w && h === this.h) return; this.free(); this.w = w; this.h = h; const half = v => Math.max(1, v >> 1), opt = { depthBuffer: false, type: THREE.HalfFloatType };
    this.world = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    if (this.useAo) this.ao = [0, 1].map(() => new THREE.WebGLRenderTarget(half(w), half(h), { depthBuffer: false }));
    this.chain = []; for (let i = 0, a = half(w), b = half(h); i < LEVELS; i++, a = half(a), b = half(b)) this.chain.push(new THREE.WebGLRenderTarget(a, b, opt));
  }
  draw(mat, to) { this.tri.material = mat; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  render(scene, cam) {
    this.resize(); const r = this.r, m = this.m, U = k => m[k].uniforms, clear = r.autoClear; r.autoClear = false;
    r.setRenderTarget(this.world); r.clear(); r.render(scene, cam); const shadows = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    if (this.useAo) { const [a, b] = this.ao; U('ao').depth.value = this.world.depthTexture; U('ao').inv.value.copy(cam.projectionMatrixInverse); U('ao').proj.value.copy(cam.projectionMatrix); U('ao').px.value.set(1 / this.w, 1 / this.h); this.draw(m.ao, a); U('blur').src.value = a.texture; U('blur').px.value.set(1 / a.width, 1 / a.height); this.draw(m.blur, b); U('final').ao.value = b.texture; }
    let from = this.world; this.chain.forEach((t, i) => { U('down').src.value = from.texture; U('down').first.value = i ? 0 : 1; U('down').px.value.set(1 / from.width, 1 / from.height); this.draw(m.down, t); from = t; });
    for (let i = LEVELS - 1; i > 0; i--) { const s = this.chain[i]; U('up').src.value = s.texture; U('up').px.value.set(1 / s.width, 1 / s.height); this.draw(m.up, this.chain[i - 1]); }
    U('final').src.value = this.world.texture; U('final').glow.value = this.chain[0].texture; this.draw(m.final, null); r.shadowMap.autoUpdate = shadows; r.autoClear = clear;
  }
  free() { this.world?.depthTexture.dispose(); this.world?.dispose(); for (const t of [...(this.ao ?? []), ...(this.chain ?? [])]) t.dispose(); }
  dispose() { this.free(); for (const m of Object.values(this.m)) m.dispose(); this.tri.geometry.dispose(); }
}
