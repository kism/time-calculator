// The js1k theme's background: Piesku's voxel landscape (js1k.com/2019-x/details/4298), unpacked, drawn only while its
// canvas shows. Changed from the original: the mouse look is fixed, looking a little down, and the projection divides x by
// the window's aspect ratio (r) instead of assuming one
const c = document.getElementById('js1k') as HTMLCanvasElement
const g = c.getContext('webgl2')
// Without WebGL 2 the theme just has its fog colour behind it
if (g) start(g)

function start(g: WebGL2RenderingContext): void {
  const shader = (type: number, source: string) => {
    const s = g.createShader(type) as WebGLShader
    g.shaderSource(s, source)
    g.compileShader(s)
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(s))
    return s
  }
  const program = g.createProgram()
  g.attachShader(
    program,
    shader(
      g.VERTEX_SHADER,
      '#version 300 es\nuniform vec3 n;uniform float r;in vec3 p;out vec4 f;mat4 v=mat4(2.,0.,0.,0.,0.,2.,0.,0.,0.,0.,-1.,-1.,0.,0.,-2.,0.);vec3 s(float v,float s){float m=-707.+mod(v,707.)*2.,c=-707.+v/707.*2.,g=c+floor(s/2.)*2.;return vec3(m,floor(9.*sin(m/30.)*sin(g/20.)+99.*sin(m/99.)*sin(g/299.)+4.*fract(sin(g)*99.)),c-mod(s,2.));}void main(){float m=n.x/99.,c=9.*sin(-m/30.)+30.,g=n.y*.006,D=n.z*.002-.8;f=v*mat4(cos(g),sin(g)*sin(D),-sin(g)*cos(D),0.,0.,cos(D),sin(D),0.,sin(g),-cos(g)*sin(D),cos(g)*cos(D),0.,0.,-c,0.,1.)*vec4(p+s(float(gl_InstanceID),m),1.);f.x/=r;gl_Position=f;}',
    ),
  )
  g.attachShader(
    program,
    shader(
      g.FRAGMENT_SHADER,
      '#version 300 es\nprecision lowp float;in vec4 f;out vec4 c;void main(){c=mix(vec4(normalize(cross(dFdx(f).xyz,dFdy(f).xyz)),1.),vec4(1.,.7,0.,1.),clamp(length(f-vec4(0.))/999.,0.,1.));}',
    ),
  )
  g.linkProgram(program)
  g.useProgram(program)
  const n = g.getUniformLocation(program, 'n')
  const r = g.getUniformLocation(program, 'r')
  // A cube as a triangle strip, 18 high
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer())
  g.bufferData(
    g.ARRAY_BUFFER,
    Float32Array.of(
      -1,
      9,
      1,
      1,
      9,
      1,
      -1,
      -9,
      1,
      1,
      -9,
      1,
      1,
      -9,
      -1,
      1,
      9,
      1,
      1,
      9,
      -1,
      -1,
      9,
      1,
      -1,
      9,
      -1,
      -1,
      -9,
      1,
      -1,
      -9,
      -1,
      1,
      -9,
      -1,
      -1,
      9,
      -1,
      1,
      9,
      -1,
    ),
    g.STATIC_DRAW,
  )
  g.enableVertexAttribArray(0)
  g.vertexAttribPointer(0, 3, g.FLOAT, false, 0, 0)
  g.clearColor(1, 0.7, 0, 1)
  g.enable(g.DEPTH_TEST)

  // With reduced motion, one still frame
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  let drawn = false
  const frame = (ms: number) => {
    requestAnimationFrame(frame)
    if (!c.checkVisibility()) return
    if (c.width !== c.clientWidth || c.height !== c.clientHeight) {
      c.width = c.clientWidth
      c.height = c.clientHeight
      g.viewport(0, 0, c.width, c.height)
      drawn = false
    }
    if (still.matches && drawn) return
    drawn = true
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT)
    // Time, and a fixed mouse position: x turns it (yaw x * 0.006) to face where the land comes from, y 500 pitches it 0.2
    // down so the horizon sits about 70% up (the original's start, 0.6, 0.6, looks up into the sky and flies backwards)
    g.uniform3f(n, still.matches ? 0 : ms, Math.PI / 0.006, 500)
    g.uniform1f(r, c.width / c.height)
    // One cube per voxel, 707 x 707
    g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 14, 5e5)
  }
  requestAnimationFrame(frame)
}

// A module, so its names stay its own
export {}
