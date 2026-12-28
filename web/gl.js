import * as S from './shaders.js'
export function boot(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' })
  if (!gl) return null
  const hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float')
  gl.getExtension('OES_texture_float_linear')
  const sh = (t, s) => {
    const x = gl.createShader(t)
    gl.shaderSource(x, s)
    gl.compileShader(x)
    if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x))
    return x
  }
  const prog = (v, f) => {
    const p = gl.createProgram()
    gl.attachShader(p, sh(gl.VERTEX_SHADER, v))
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f))
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
    const u = {}
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const n = gl.getActiveUniform(p, i).name
      u[n] = gl.getUniformLocation(p, n)
    }
    return { p, u }
  }
  const P = {
    sky: prog(S.FULL, S.SKY),
    lens: prog(S.FULL, S.LENS),
    copy: prog(S.FULL, S.COPY),
    final: prog(S.FULL, S.FINAL),
    down: prog(S.FULL, S.DOWN),
    gauss: prog(S.FULL, S.GAUSS),
    pane: prog(S.PANE_V, S.PANE),
    orb: prog(S.ORB_V, S.ORB),
    wire: prog(S.WIRE_V, S.WIRE),
    word: prog(S.WORD_V, S.WORD),
    dots: prog(S.DOTS_V, S.DOTS),
  }
  const tex = (w, h, float) => {
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, float ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, float ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
    const f = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, f)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
    return { t, f, w, h }
  }
  let R = {},
    W = 0,
    HH = 0,
    D = 1,
    skyAt = -1,
    lastH = -99,
    marks = null,
    norms = null,
    still = null
  const size = (w, h, d) => {
    for (const k in R) {
      gl.deleteTexture(R[k].t)
      gl.deleteFramebuffer(R[k].f)
    }
    canvas.width = W = Math.round(w * d)
    canvas.height = HH = Math.round(h * d)
    D = d
    const q = Math.min(1, 1500 / Math.max(w, h)),
      a = Math.round(w * q),
      b = Math.round(h * q),
      c = Math.ceil(w / 4),
      e = Math.ceil(h / 4)
    R = { sky: tex(a, b, hdr), bg: tex(a, b), back: tex(W, HH), scene: tex(W, HH), b1: tex(c, e), b2: tex(c, e) }
    skyAt = -1
  }
  const vao = gl.createVertexArray(),
    mk = (attrs, inst) => {
      const v = gl.createVertexArray(),
        b = gl.createBuffer()
      gl.bindVertexArray(v)
      gl.bindBuffer(gl.ARRAY_BUFFER, b)
      const st = attrs.reduce((x, y) => x + y, 0) * 4
      let o = 0
      attrs.forEach((n, i) => {
        gl.enableVertexAttribArray(i)
        gl.vertexAttribPointer(i, n, gl.FLOAT, false, st, o)
        if (inst) gl.vertexAttribDivisor(i, 1)
        o += n * 4
      })
      return { v, b, n: 0 }
    }
  const orbA = mk([4, 4, 4, 4], true),
    orbB = mk([4, 4, 4, 4], true),
    wire = mk([4, 4, 4]),
    dots = mk([4, 4])
  const fill = (m, arr, st, use) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, m.b)
    gl.bufferData(gl.ARRAY_BUFFER, arr, use || gl.DYNAMIC_DRAW)
    m.n = arr.length / st
  }
  const to = r => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, r ? r.f : null)
    gl.viewport(0, 0, r ? r.w : W, r ? r.h : HH)
  }
  const use = p => {
    gl.useProgram(p.p)
    return p.u
  }
  const bind = (loc, t, i) => {
    gl.activeTexture(gl.TEXTURE0 + i)
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.uniform1i(loc, i)
  }
  const full = () => {
    gl.bindVertexArray(vao)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const words = new Map()
  const word = (s, font) => {
    if (words.has(s)) return words.get(s)
    const c = document.createElement('canvas'),
      x = c.getContext('2d')
    x.font = font
    if ('fontStretch' in x) x.fontStretch = 'expanded'
    const w = Math.ceil(x.measureText(s).width) + 60
    c.width = w
    c.height = 330
    x.font = font
    if ('fontStretch' in x) x.fontStretch = 'expanded'
    x.textBaseline = 'middle'
    x.fillStyle = '#fff'
    x.fillText(s, 30, 172)
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
    const r = { t, w, h: 330 }
    words.set(s, r)
    return r
  }
  const orbs = (m, arr, T, src) => {
    if (!arr.length) return
    fill(m, arr, 16)
    const u = use(P.orb)
    gl.uniform2f(u.uRes, W, HH)
    gl.uniform1f(u.uT, T)
    gl.uniform1f(u.uD, D)
    bind(u.uS, src, 0)
    gl.bindVertexArray(m.v)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, m.n)
  }
  return {
    gl,
    size,
    word,
    get d() {
      return D
    },
    setDots(a, n) {
      fill(dots, a, 8, gl.STATIC_DRAW)
      gl.bindVertexArray(dots.v)
      if (n) {
        norms ||= gl.createBuffer()
        gl.bindBuffer(gl.ARRAY_BUFFER, norms)
        gl.bufferData(gl.ARRAY_BUFFER, n, gl.STATIC_DRAW)
        gl.enableVertexAttribArray(3)
        gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 12, 0)
      } else gl.disableVertexAttribArray(3)
      gl.bindVertexArray(null)
      this.setMarks(new Float32Array(a.length / 8))
    },
    setMarks(a) {
      gl.bindVertexArray(dots.v)
      marks ||= gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, marks)
      gl.bufferData(gl.ARRAY_BUFFER, a, gl.DYNAMIC_DRAW)
      gl.enableVertexAttribArray(2)
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 4, 0)
      gl.bindVertexArray(null)
    },
    // One still picture of an agent. Phones use these wherever the page scrolls, so faces move with the text.
    shot(a, px, d) {
      if (!R.b1) return null
      if (still?.w !== px) {
        if (still) {
          gl.deleteTexture(still.t)
          gl.deleteFramebuffer(still.f)
        }
        still = tex(px, px)
      }
      const was = [W, HH, D]
      W = HH = px
      D = d
      gl.bindFramebuffer(gl.FRAMEBUFFER, still.f)
      gl.viewport(0, 0, px, px)
      gl.disable(gl.SCISSOR_TEST)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      orbs(orbB, a, 0, R.b1.t)
      const p = new Uint8Array(px * px * 4)
      gl.readPixels(0, 0, px, px, gl.RGBA, gl.UNSIGNED_BYTE, p)
      ;[W, HH, D] = was
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      const c = document.createElement('canvas'),
        x = c.getContext('2d')
      c.width = c.height = px
      const o = x.createImageData(px, px)
      for (let y = 0; y < px; y++)
        for (let i = 0; i < px; i++) {
          const s = ((px - 1 - y) * px + i) * 4,
            t = (y * px + i) * 4,
            k = p[s + 3]
          if (!k) continue
          for (let q = 0; q < 3; q++) o.data[t + q] = Math.min(255, (p[s + q] * 255) / k)
          o.data[t + 3] = k
        }
      x.putImageData(o, 0, 0)
      return c
    },
    // f: {T, hour, el, dim, par, word[], wires, orbs, front, panes, mem, quiet}
    frame(f) {
      gl.disable(gl.BLEND)
      gl.disable(gl.SCISSOR_TEST)
      if (skyAt < 0 || Math.abs(f.hour - lastH) > 0.004 || (!f.quiet && f.T - skyAt > (f.every || 0.045))) {
        skyAt = f.T
        lastH = f.hour
        let u = use(P.sky)
        to(R.sky)
        gl.uniform2f(u.uRes, R.sky.w, R.sky.h)
        gl.uniform1f(u.uT, f.quiet ? 0 : f.T)
        gl.uniform1f(u.uH, f.hour)
        gl.uniform1f(u.uEl, f.el)
        gl.uniform2f(u.uPar, f.par[0], f.par[1])
        full()
        u = use(P.lens)
        to(R.bg)
        bind(u.uA, R.sky.t, 0)
        gl.uniform2f(u.uRes, R.sky.w, R.sky.h)
        gl.uniform1f(u.uR, ((f.blur || 3.4) * R.sky.h) / 860)
        gl.uniform1f(u.uDim, f.dim)
        full()
      }
      let u = use(P.copy)
      to(R.back)
      bind(u.uA, R.bg.t, 0)
      full()
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      const cloud = side => {
        const m = f.mem,
          u = use(P.dots)
        gl.uniform2f(u.uRes, W, HH)
        gl.uniform2f(u.uC, m.x * D, m.y * D)
        gl.uniform1f(u.uScale, m.s * D)
        gl.uniform1f(u.uTilt, m.tilt)
        gl.uniform1f(u.uSpin, m.spin)
        gl.uniform1f(u.uT, f.quiet ? 0 : f.T)
        gl.uniform1f(u.uFocus, m.focus)
        gl.uniform1f(u.uHov, m.hov)
        gl.uniform1f(u.uIn, m.in)
        gl.uniform1f(u.uD, D)
        gl.uniform1f(u.uDeep, m.deep ? 1 : 0)
        gl.uniform1f(u.uSide, side)
        if (m.deep) {
          gl.uniform3f(u.uP, ...m.P)
          gl.uniform1f(u.uCam, m.cam)
          gl.uniform1f(u.uMid, m.mid)
        }
        gl.bindVertexArray(dots.v)
        gl.drawArrays(gl.POINTS, 0, dots.n)
      }
      if (f.mem) cloud(f.mem.deep ? -1 : 0)
      for (const w of f.words) {
        if (w.a < 0.01) continue
        u = use(P.word)
        gl.uniform2f(u.uRes, W, HH)
        gl.uniform4f(u.uRect, w.x * D, w.y * D, w.w * D, w.h * D)
        gl.uniform2f(u.uTs, w.tex.w, w.tex.h)
        gl.uniform1f(u.uAl, w.a)
        bind(u.uA, w.tex.t, 0)
        bind(u.uS, R.bg.t, 1)
        gl.bindVertexArray(vao)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
      if (f.wires.length) {
        fill(wire, f.wires, 12)
        u = use(P.wire)
        gl.uniform2f(u.uRes, W, HH)
        gl.uniform1f(u.uT, f.quiet ? 0 : f.T)
        gl.bindVertexArray(wire.v)
        gl.drawArrays(gl.TRIANGLES, 0, wire.n)
      }
      gl.disable(gl.BLEND)
      u = use(P.copy)
      to(R.scene)
      bind(u.uA, R.back.t, 0)
      full()
      gl.enable(gl.BLEND)
      orbs(orbA, f.orbs, f.quiet ? 0 : f.T, R.back.t)
      if (f.mem?.deep) cloud(1)
      gl.disable(gl.BLEND)
      u = use(P.down)
      to(R.b1)
      bind(u.uA, R.scene.t, 0)
      gl.uniform2f(u.uPx, (1.1 * D) / W, (1.1 * D) / HH)
      full()
      for (const k of [1, 1.9]) {
        u = use(P.gauss)
        to(R.b2)
        bind(u.uA, R.b1.t, 0)
        gl.uniform2f(u.uPx, (k * 0.62) / R.b1.w, 0)
        full()
        to(R.b1)
        bind(u.uA, R.b2.t, 0)
        gl.uniform2f(u.uPx, 0, (k * 0.62) / R.b1.h)
        full()
      }
      to(null)
      u = use(P.final)
      bind(u.uA, R.scene.t, 0)
      gl.uniform1f(u.uT, f.quiet ? 0 : f.T)
      full()
      gl.enable(gl.BLEND)
      u = use(P.pane)
      gl.uniform2f(u.uRes, W, HH)
      gl.uniform1f(u.uD, D)
      gl.uniform1f(u.uM, 48 * D)
      bind(u.uS, R.scene.t, 0)
      bind(u.uB, R.b1.t, 1)
      gl.bindVertexArray(vao)
      for (const p of f.panes) {
        if (p.a < 0.01 || p.w < 2) continue
        if (p.clip) {
          gl.enable(gl.SCISSOR_TEST)
          gl.scissor(0, HH - p.clip[1] * D, W, (p.clip[1] - p.clip[0]) * D)
        } else gl.disable(gl.SCISSOR_TEST)
        const r = Math.min(p.r, p.w / 2, p.h / 2)
        gl.uniform4f(u.uRect, p.x * D, p.y * D, p.w * D, p.h * D)
        gl.uniform1f(u.uRad, r * D)
        gl.uniform1f(u.uTint, p.tint)
        gl.uniform1f(u.uBez, Math.min(p.bez || 20, p.h / 2, p.w / 2) * D)
        gl.uniform1f(u.uA, p.a)
        gl.uniform1f(u.uFrost, p.frost || 0)
        gl.uniform3f(u.uTone, 0.05, 0.058, 0.08)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
      gl.disable(gl.SCISSOR_TEST)
      for (const g of f.front) {
        if (g.clip) {
          gl.enable(gl.SCISSOR_TEST)
          gl.scissor(
            Math.floor(g.clip[0] * D),
            Math.floor(HH - g.clip[3] * D),
            Math.ceil((g.clip[2] - g.clip[0]) * D),
            Math.ceil((g.clip[3] - g.clip[1]) * D),
          )
        } else gl.disable(gl.SCISSOR_TEST)
        orbs(orbB, g.orbs, f.quiet ? 0 : f.T, R.b1.t)
      }
      gl.disable(gl.SCISSOR_TEST)
    },
  }
}
