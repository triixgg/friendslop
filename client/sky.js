// The sky: a clear gradient, baked clouds (scripts/prepare-sky.py) turned to face the map's sun, and light for reflections.
import * as THREE from 'three';
import { picture } from './surfaces.js';

const SUN_AT = 48;                                             // degrees up, where the clouds were lit from
export function makeSky(map, sunDir) {
  const clouds = picture('clouds'), sun = new THREE.Color(map.sunColor), top = new THREE.Color(map.sky[0]), low = new THREE.Color(map.sky[1]);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: true,
    uniforms: { top: { value: top }, low: { value: low }, sun: { value: sun }, dir: { value: sunDir.clone().normalize() }, clouds: { value: clouds }, have: { value: clouds ? 1 : 0 }, disc: { value: 1 }, dusk: { value: map.indoor || map.night ? 1 : 0 }, night: { value: map.night ? 1 : 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 top, low, sun, dir; uniform sampler2D clouds; uniform float have, disc, dusk, night; float spot(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main(){
        vec3 v = normalize(d); float h = max(v.y, 0.), k = max(0., dot(v, dir));
        vec3 deep = top * vec3(.42, .56, .82), mid = mix(top, low, .25), hor = mix(low, vec3(.82,.9,1.), .55 * (1. - dusk));
        vec3 c = mix(hor, mid, 1. - exp(-h * 7.)); c = mix(c, deep, 1. - exp(-h * 2.1));
        c *= mix(1., .55, night); float stars = 0.;
        if (night > .5 && v.y > 0.) { vec3 g = v * 170., q = floor(g); float r = spot(q); stars = step(.9945, r) * smoothstep(.5, .1, length(fract(g) - .5)) * fract(r * 971.) * 2.2 * smoothstep(0., .25, v.y); }
        c += sun * (pow(k, 6.) * .1 + pow(k, 48.) * .22) * mix(1., .35, night);
        if (have > .5 && v.y > .004) {
          float e = asin(v.y) / 1.5707963, u = (atan(v.x, v.z) - atan(dir.x, dir.z)) / 6.2831853 + .5;
          vec4 t = texture2D(clouds, vec2(u, pow(e, .6666667)));
          vec3 lit = sun * t.r * 1.6 * 1.55 + mix(top, vec3(.8,.86,.95), .55) * t.g * .62;
          c = mix(c, mix(hor * 1.05, lit, smoothstep(0., .16, h)) * mix(1., .16, night), t.a * smoothstep(.0, .05, h));
          c += (disc * sun * (night > .5 ? smoothstep(.99955, .9997, k) * 3.2 : pow(k, 2600.) * 26.) + stars * disc) * (1. - t.a);
        } else c += disc * (sun * pow(k, 2600.) * mix(26., 3., night) + stars) * step(0., v.y);
        if (v.y < 0.) c = mix(hor, low * .3, smoothstep(0., -.12, v.y));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), mat); mesh.renderOrder = 9; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; return mesh;
}
/** Light and reflections taken from the sky itself. */
export function skyLight(renderer, sky) {
  const p = new THREE.PMREMGenerator(renderer), s = new THREE.Scene(), m = sky.clone(); m.scale.setScalar(.05); m.updateMatrix(); s.add(m); sky.material.uniforms.disc.value = 0;
  const was = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; const t = p.fromScene(s, .01, .1, 100); renderer.toneMapping = was; sky.material.uniforms.disc.value = 1; p.dispose(); return t;
}
