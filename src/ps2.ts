// The PS2 clock theme's background: Richie Preece's PS2 system-menu clock (github.com/richiepreece/clock, 1f984cc), its
// React Three Fiber scene ported to plain three.js, drawn only while its canvas shows. main.ts imports it only when
// the theme is picked, so three is only downloaded then. Changed from the original: it shows the converted time, not the
// wall clock, and has no date and time overlay or fork link.
//
// MIT License, Copyright (c) 2020 Richard Preece
//
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
// documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
// rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
// persons to whom the Software is furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
// Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
// WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
// COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
// OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'

// The time to show: an offset from now in ms, and the shown zone's offset from UTC in minutes
export type ClockTime = { at: number; offset: number }

const TUBE_COUNT = 12
const TUBE_LENGTH = 2.0
const TUBE_RADIUS = 0.14
const CENTER_GAP = 0.75
const ORB_COUNT = 7
const TRAIL_LENGTH = 20

// The orbs' groups: the fewest that divide the minute evenly at this second, 7 (all apart) when none do
function getOrbGroupCount(seconds: number): number {
  if (seconds % 60 === 0) return 1
  if (seconds % 30 === 0) return 2
  if (seconds % 20 === 0) return 3
  if (seconds % 15 === 0) return 4
  if (seconds % 12 === 0) return 5
  if (seconds % 10 === 0) return 6
  return 7
}

const GROUPING_SECONDS = [0, 10, 12, 15, 20, 24, 30, 36, 40, 45, 48, 50, 60]

function nearestGroupingDistance(exactSecond: number): { dist: number; groupCount: number } {
  let bestDist = 60
  let bestSec = 0
  for (const gs of GROUPING_SECONDS) {
    const d = Math.abs(exactSecond - gs)
    if (d < bestDist) {
      bestDist = d
      bestSec = gs
    }
  }
  return { dist: bestDist, groupCount: getOrbGroupCount(bestSec % 60) }
}

// The wormhole tunnel behind the clock, as the original wrote it but drawn as a full-window quad rather than a plane in
// the scene. uScale is the part of the original's 20 x 20 plane the camera saw, so the clouds come out the same size
const TUNNEL_VERTEX = `
  uniform vec2 uScale;
  varying vec2 vUv;
  void main() {
    vUv = 0.5 + position.xy * uScale;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`
const TUNNEL_FRAGMENT = `
  uniform float uTime;
  uniform vec2 uResolution;
  varying vec2 vUv;

  float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    float frequency = 1.0;
    // 5 octaves, not the original's 7: the finer two are smaller than a pixel at the tunnel's quarter size
    for (int i = 0; i < 5; i++) {
      value += amplitude * noise(p * frequency);
      frequency *= 2.0;
      amplitude *= 0.5;
    }
    return value;
  }

  float cloudPattern(vec2 p, float t) {
    float n1 = fbm(p + vec2(t * 0.1, t * 0.05));
    float n2 = fbm(p * 1.5 + vec2(-t * 0.08, t * 0.12) + n1 * 0.5);
    float n3 = fbm(p * 0.7 + vec2(t * 0.06, -t * 0.04) + n2 * 0.3);
    return n1 * 0.5 + n2 * 0.3 + n3 * 0.2;
  }

  void main() {
    vec2 uv = vUv - 0.5;
    float aspect = uResolution.x / uResolution.y;
    float dist = length(uv);
    uv.x *= aspect;
    float depth = 0.5 / (dist + 0.05);
    float angle = atan(uv.y, uv.x);
    float tunnelSpeed = uTime * 0.4;
    float angFreq = 2.0;
    vec2 angCoord = vec2(cos(angle * angFreq), sin(angle * angFreq));
    vec2 tunnelUV = vec2(angCoord.x + angCoord.y * 0.5, depth + tunnelSpeed);
    vec2 tunnelUV2 = vec2(angCoord.x * 0.7 - angCoord.y * 0.3 + 3.0, depth * 1.3 + tunnelSpeed * 0.8);

    float cloud1 = cloudPattern(tunnelUV * 1.5, uTime * 0.3);
    float cloud2 = cloudPattern(tunnelUV2 * 2.5 + 5.0, uTime * 0.2);
    float cloud3 = cloudPattern(tunnelUV * 0.8 + tunnelUV2 * 0.4 + 10.0, uTime * 0.15);
    float clouds = cloud1 * 0.4 + cloud2 * 0.35 + cloud3 * 0.25;

    float streaks = noise(vec2(angCoord.x * 6.0 + angCoord.y * 3.0, depth * 2.0 + tunnelSpeed * 0.5));
    streaks = pow(streaks, 2.0) * 0.3;
    clouds += streaks;

    vec3 darkPurple = vec3(0.03, 0.01, 0.06);
    vec3 midPurple = vec3(0.14, 0.09, 0.25);
    vec3 lightLavender = vec3(0.30, 0.22, 0.48);
    vec3 blueHint = vec3(0.08, 0.10, 0.22);

    float sharpClouds = smoothstep(0.3, 0.7, clouds);
    vec3 color = mix(darkPurple, midPurple, sharpClouds);
    color = mix(color, lightLavender, pow(clouds, 3.0) * 0.6);
    color = mix(color, blueHint, streaks * 0.5);
    color *= 0.25 + clouds * 0.6;

    float centerGlow = smoothstep(0.2, 0.0, dist);
    centerGlow = pow(centerGlow, 2.5);
    color = mix(color, vec3(0.18, 0.12, 0.30), centerGlow * 0.4);

    float fog = smoothstep(0.35, 0.02, dist);
    color = mix(color, vec3(0.10, 0.06, 0.18), fog * 0.5);

    gl_FragColor = vec4(color, 1.0);
  }
`

let started = false

export function start(time: () => ClockTime): void {
  if (started) return
  started = true
  const c = document.getElementById('ps2') as HTMLCanvasElement
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas: c, antialias: true })
  } catch {
    // Without WebGL 2 the theme just has its background colour behind it
    return
  }
  // One pixel per CSS pixel even on high-DPI screens: it's a background under the page, blurred by the bloom anyway, and
  // twice the density is four times the work
  renderer.setPixelRatio(1)
  renderer.toneMapping = THREE.ACESFilmicToneMapping

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 1000)
  camera.position.set(0, 0, 7)

  scene.add(new THREE.AmbientLight('#5566aa', 0.3))
  for (const [x, y, z, intensity, color] of [
    [5, 5, 5, 1.2, '#6688cc'],
    [-4, -3, 4, 0.6, '#5566aa'],
    [0, 0, 5, 1.0, '#7799cc'],
    [0, 0, -5, 0.5, '#5566aa'],
  ] as const) {
    // R3F's lights don't fade with distance the way three's physically correct default does
    const light = new THREE.PointLight(color, intensity, 0, 0)
    light.position.set(x, y, z)
    scene.add(light)
  }

  // A purple-blue gradient for the crystals to reflect
  const size = 64
  const env = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const [fx, fy] = [x / size, y / size]
      env.set([30 + fx * 40 + fy * 20, 20 + fx * 30 + fy * 40, 60 + fx * 60 + fy * 80, 255], i)
    }
  }
  const envMap = new THREE.DataTexture(env, size, size)
  envMap.needsUpdate = true
  envMap.mapping = THREE.EquirectangularReflectionMapping
  scene.environment = envMap

  // The tunnel is the expensive part, dozens of noise lookups a pixel, so it's drawn once a frame into a quarter-size
  // target that's the scene's background, rather than as a plane in the scene, which the rods' transmission would also
  // have drawn a second time
  // ponytail: a quarter of the window's size; raise TUNNEL_SCALE if the clouds look soft on a big screen
  const TUNNEL_SCALE = 0.25
  const tunnelTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  scene.background = tunnelTarget.texture
  const tunnel = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uScale: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: TUNNEL_VERTEX,
    fragmentShader: TUNNEL_FRAGMENT,
    depthWrite: false,
    depthTest: false,
  })
  const tunnelScene = new THREE.Scene()
  tunnelScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), tunnel))

  // The rods: a lit "filled" part and a dimmer "drained" one for the current hour, plain for the rest
  const crystal = (
    color: string,
    emissive: string,
    emissiveIntensity: number,
    more: THREE.MeshPhysicalMaterialParameters,
  ) =>
    new THREE.MeshPhysicalMaterial({
      color,
      emissive,
      emissiveIntensity,
      transparent: true,
      opacity: 0.9,
      roughness: 0.02,
      metalness: 0.15,
      transmission: 0.35,
      thickness: 2.0,
      ior: 2.2,
      clearcoat: 1,
      clearcoatRoughness: 0.01,
      envMapIntensity: 2.0,
      specularIntensity: 1.5,
      specularColor: '#aaddff',
      sheen: 0.3,
      sheenColor: '#4488cc',
      ...more,
    })
  const baseMaterial = crystal('#1858a0', '#0a3868', 0.7, {})
  const fillMaterial = crystal('#70c8f0', '#50a8d8', 2.5, {
    metalness: 0.1,
    transmission: 0.3,
    specularColor: '#ffffff',
    sheenColor: '#88ccff',
  })
  const drainedMaterial = crystal('#2870a0', '#185888', 0.9, {
    opacity: 0.88,
    metalness: 0.12,
    envMapIntensity: 1.8,
    specularIntensity: 1.2,
  })
  // Unit length, scaled to each part's length; lying along x like the original's rotated cylinders
  const rodGeometry = new THREE.CylinderGeometry(TUBE_RADIUS, TUBE_RADIUS, 1, 6).rotateZ(Math.PI / 2)
  const face = new THREE.Group()
  const rods = Array.from({ length: TUBE_COUNT }, (_, i) => {
    const angle = (i / TUBE_COUNT) * Math.PI * 2 - Math.PI / 2
    const arm = new THREE.Group()
    arm.rotation.z = -angle
    const spinner = new THREE.Group()
    spinner.position.x = CENTER_GAP + 0.15 + TUBE_LENGTH / 2
    const solid = new THREE.Mesh(rodGeometry, baseMaterial)
    solid.scale.x = TUBE_LENGTH
    const filled = new THREE.Mesh(rodGeometry, fillMaterial)
    const drained = new THREE.Mesh(rodGeometry, drainedMaterial)
    spinner.add(solid, filled, drained)
    arm.add(spinner)
    face.add(arm)
    return { spinner, solid, filled, drained }
  })
  const clockGroup = new THREE.Group()
  clockGroup.add(face)
  scene.add(clockGroup)

  // The orbs, each trailed by smaller fading spheres where it's been
  const orbMaterial = new THREE.MeshStandardMaterial({ color: '#ddeeff', emissive: '#ddeeff', emissiveIntensity: 3 })
  const orbGeometry = new THREE.SphereGeometry(0.05, 10, 10)
  const trailGeometry = new THREE.SphereGeometry(0.035, 6, 6)
  const trailMaterials = Array.from({ length: TRAIL_LENGTH }, (_, j) => {
    const fade = (1 - j / TRAIL_LENGTH) ** 2
    return new THREE.MeshStandardMaterial({
      color: '#ddeeff',
      emissive: '#ddeeff',
      emissiveIntensity: 0.8 * fade,
      transparent: true,
      opacity: 0.25 * fade,
      depthWrite: false,
    })
  })
  const orbs = Array.from({ length: ORB_COUNT }, (_, i) => {
    const orb = new THREE.Mesh(orbGeometry, orbMaterial)
    const trail = trailMaterials.map((material, j) => {
      const mesh = new THREE.Mesh(trailGeometry, material)
      mesh.scale.setScalar(0.6 * (1 - (j / TRAIL_LENGTH) * 0.8))
      return mesh
    })
    clockGroup.add(orb, ...trail)
    return {
      orb,
      trail,
      history: Array.from({ length: TRAIL_LENGTH }, () => new THREE.Vector3()),
      thetaSpeed: 2.0 + i * 0.08,
      thetaOffset: (i / ORB_COUNT) * Math.PI * 2,
    }
  })

  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 1.3, 0.4, 0.2)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  const axis = new THREE.Vector3()
  let frameCount = 0

  // Everything but the rods' roll and the tunnel's drift follows the shown time
  function draw(elapsed: number): void {
    const { at, offset } = time()
    const now = new Date(Date.now() + at + offset * 60_000)
    const h = now.getUTCHours() % 12
    const m = now.getUTCMinutes()
    const exactSecond = now.getUTCSeconds() + now.getUTCMilliseconds() / 1000
    const secondsInHour = m * 60 + exactSecond

    tunnel.uniforms.uTime.value = elapsed

    // The face spins once a minute about the current hour's rod, so that rod stays put like a coin's edge
    const hourRodAngle = (h / 12) * Math.PI * 2 - Math.PI / 2
    axis.set(Math.cos(hourRodAngle), -Math.sin(hourRodAngle), 0)
    face.quaternion.setFromAxisAngle(axis, (exactSecond / 60) * Math.PI * 2)

    // The current hour's rod drains over the hour, filling back up over the hour's first 5 seconds
    const fill = (1 - secondsInHour / 3600) * Math.min(secondsInHour / 5, 1)
    rods.forEach(({ spinner, solid, filled, drained }, i) => {
      spinner.rotation.x = elapsed * 0.4 + i * (Math.PI / 6)
      const lit = i === h && fill > 0.01
      solid.visible = !lit
      const filledLen = TUBE_LENGTH * fill
      const emptyLen = TUBE_LENGTH - filledLen
      filled.visible = lit
      filled.scale.x = filledLen
      filled.position.x = -TUBE_LENGTH / 2 + filledLen / 2
      drained.visible = lit && emptyLen > 0.01
      drained.scale.x = emptyLen
      drained.position.x = TUBE_LENGTH / 2 - emptyLen / 2
    })

    // The orbs swirl wider through the hour, pulling into groups near the seconds that divide the minute
    const t = h * 3600 + secondsInHour
    const orbitRadius = 0.2 + (secondsInHour / 3600) * 0.5
    const hourAngle = ((h + m / 60) / 12) * Math.PI * 2 - Math.PI / 2
    const { groupCount, dist } = nearestGroupingDistance(exactSecond)
    const strength = Math.max(0, 1 - dist / 2)
    const pull = strength * strength * (3 - 2 * strength)
    const updateTrail = ++frameCount % 2 === 0

    orbs.forEach(({ orb, trail, history, thetaSpeed, thetaOffset }, i) => {
      const theta = t * thetaSpeed + thetaOffset
      const freeX = Math.cos(theta) * orbitRadius
      const freeY = Math.sin(theta) * orbitRadius
      const tiltAmount = 0.5 + Math.sin(t * 0.15 + i * 0.4) * 0.3
      const tiltAxis = t * 0.2 + i * 0.9
      const y1 = freeY * Math.cos(tiltAmount)
      const z = freeY * Math.sin(tiltAmount)
      const x = freeX * Math.cos(tiltAxis) - y1 * Math.sin(tiltAxis)
      const y = freeX * Math.sin(tiltAxis) + y1 * Math.cos(tiltAxis)

      // At :00 they all meet where an hour hand would point
      const groupAngle = groupCount === 1 ? hourAngle : ((i % groupCount) / groupCount) * Math.PI * 2 - Math.PI / 2
      const groupX = Math.cos(groupAngle) * orbitRadius * 0.6
      const groupY = Math.sin(groupAngle) * orbitRadius * 0.6
      orb.position.set(x + (groupX - x) * pull, y + (groupY - y) * pull, z - z * pull)

      if (updateTrail) {
        history.unshift(history.pop() as THREE.Vector3)
        history[0].copy(orb.position)
      }
      for (const [j, mesh] of trail.entries()) mesh.position.copy(history[j])
    })

    renderer.setRenderTarget(tunnelTarget)
    renderer.render(tunnelScene, camera)
    renderer.setRenderTarget(null)
    composer.render()
  }

  // With reduced motion, a still frame redrawn once a second so the clock still tells the time
  // ponytail: the shown zone's offset is fixed when the time is converted, so a DST change while it runs isn't followed
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  let last = -Infinity
  let [w, h] = [0, 0]
  const frame = (ms: number) => {
    requestAnimationFrame(frame)
    if (!c.checkVisibility()) return
    if (w !== c.clientWidth || h !== c.clientHeight) {
      ;[w, h] = [c.clientWidth, c.clientHeight]
      renderer.setSize(w, h, false)
      composer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      tunnel.uniforms.uResolution.value.set(w, h)
      tunnelTarget.setSize(Math.ceil(w * TUNNEL_SCALE), Math.ceil(h * TUNNEL_SCALE))
      // Half the original plane's visible height over its 20 units, from the camera 12 units away with a 40° view
      const half = (12 * Math.tan(THREE.MathUtils.degToRad(20))) / 20
      tunnel.uniforms.uScale.value.set(half * camera.aspect, half)
      last = -Infinity
    }
    if (still.matches && ms - last < 1000) return
    last = ms
    draw(still.matches ? 0 : ms / 1000)
  }
  requestAnimationFrame(frame)
}
