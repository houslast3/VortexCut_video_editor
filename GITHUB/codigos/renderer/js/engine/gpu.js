/*
 * VortexGPU — pós-processamento nativo por GPU.
 *
 * No Windows o Chromium usa ANGLE sobre Direct3D 11 para WebGL2, então estes
 * shaders rodam na GPU (DirectX) sem sair do renderer. O Canvas2D continua
 * cuidando das camadas, textos e efeitos faciais; o resultado é enviado para
 * a GPU uma vez por quadro e volta pronto para o canvas do preview/export.
 *
 * Se WebGL2 não existir, `available` fica falso e o compositor simplesmente
 * ignora os efeitos GPU (o app continua funcionando no Canvas2D).
 */

const VERT = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const COMMON = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_tex;
uniform sampler2D u_tex2;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_p0;
uniform float u_p1;
uniform float u_p2;
uniform float u_p3;
uniform float u_p4;
uniform float u_p5;
uniform float u_p6;
uniform float u_p7;
uniform vec3 u_color;
uniform vec4 u_color2;
float hash(float n) { return fract(sin(n * 12.9898 + 78.233) * 43758.5453); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

const FRAG = {
  distortion: COMMON + `
void main() {
  vec2 uv = v_uv;
  vec2 c = uv - 0.5;
  float r = length(c);
  float amount = u_p0;
  float freq = max(0.01, u_p1);
  float speed = u_p2;
  int mode = int(u_p3 + 0.5);
  if (mode == 0) {
    uv.x += sin(uv.y * freq + u_time * speed) * amount;
    uv.y += cos(uv.x * freq + u_time * speed * 0.87) * amount;
  } else if (mode == 1) {
    float wave = sin(r * freq - u_time * speed) * amount;
    uv = 0.5 + c * (1.0 + wave);
  } else if (mode == 2) {
    uv = 0.5 + c * (1.0 + amount * (r * r * 4.0));
  } else {
    float band = floor(uv.y * 42.0);
    float g = hash(band + floor(u_time * 14.0));
    uv.x += (g - 0.5) * amount * step(0.72, g);
  }
  uv = clamp(uv, 0.0015, 0.9985);
  vec3 col = texture(u_tex, uv).rgb;
  if (mode == 3) {
    float split = amount * 0.35;
    col.r = texture(u_tex, uv + vec2(split, 0.0)).r;
    col.b = texture(u_tex, uv - vec2(split, 0.0)).b;
  }
  outColor = vec4(col, 1.0);
}`,

  color: COMMON + `
vec3 hueRotate(vec3 c, float angle) {
  float s = sin(angle);
  float co = cos(angle);
  mat3 m = mat3(
    0.213 + co * 0.787 - s * 0.213, 0.213 - co * 0.213 + s * 0.143, 0.213 - co * 0.213 - s * 0.787,
    0.715 - co * 0.715 - s * 0.715, 0.715 + co * 0.285 + s * 0.140, 0.715 - co * 0.715 + s * 0.715,
    0.072 - co * 0.072 + s * 0.928, 0.072 - co * 0.072 - s * 0.283, 0.072 + co * 0.928 + s * 0.072
  );
  return clamp(m * c, 0.0, 1.0);
}
void main() {
  vec3 col = texture(u_tex, v_uv).rgb;
  float brightness = u_p0;
  float contrast = u_p1;
  float saturation = u_p2;
  float hue = u_p3;
  float vignette = u_p4;
  float grain = u_p5;
  col = (col - 0.5) * (1.0 + contrast) + 0.5 + brightness;
  float l = luma(col);
  col = mix(vec3(l), col, 1.0 + saturation);
  if (abs(hue) > 0.0001) col = hueRotate(col, hue * 3.14159265);
  float v = smoothstep(0.92, 0.18, length(v_uv - 0.5) * 1.45);
  col *= mix(1.0, v, vignette);
  float n = hash(dot(v_uv * u_resolution, vec2(12.9898, 78.233)) + u_time * 7.0);
  col += (n - 0.5) * grain;
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`,

  particles: COMMON + `
void main() {
  vec3 col = texture(u_tex, v_uv).rgb;
  float kind = u_p0;
  float count = clamp(u_p1, 1.0, 300.0);
  float size = max(0.0005, u_p2);
  float speed = u_p3;
  float gravity = u_p4;
  float alpha = u_p5;
  float aspect = u_resolution.x / max(1.0, u_resolution.y);
  vec3 tint = u_color;
  for (int i = 0; i < 300; i++) {
    if (float(i) >= count) break;
    float fi = float(i);
    float seed = hash(fi * 3.17 + 1.0);
    float seed2 = hash(fi * 7.91 + 4.0);
    float seed3 = hash(fi * 13.37 + 9.0);
    float x = fract(seed + u_time * speed * (0.05 + 0.22 * seed2) + fi * 0.6180339);
    float y;
    if (kind < 0.5) {
      y = fract(seed2 + u_time * speed * (0.12 + 0.28 * seed3));
    } else if (kind < 1.5) {
      y = fract(seed2 - u_time * speed * (0.10 + 0.22 * seed3));
    } else if (kind < 2.5) {
      y = fract(seed2 - u_time * speed * (0.55 + 0.55 * seed3));
      x = fract(x + sin(u_time * 0.8 + fi) * 0.006);
    } else if (kind < 3.5) {
      y = fract(seed2 - u_time * speed * (0.08 + 0.20 * seed3) - gravity * 0.02);
      x = fract(x + sin(u_time * 1.7 + fi) * 0.02);
    } else {
      y = fract(seed2 - u_time * speed * (0.05 + 0.14 * seed3));
      x = fract(x + sin(u_time * 1.1 + fi) * 0.012);
    }
    vec2 p = vec2(x, y);
    vec2 d = (v_uv - p) * vec2(aspect, 1.0);
    float r = size * (0.45 + 0.9 * seed3);
    float a = 0.0;
    if (kind > 3.5) {
      vec2 q = d / max(0.0001, r);
      q.y = -q.y;
      float heart = pow(q.x * q.x + q.y * q.y - 0.5, 3.0) - q.x * q.x * q.y * q.y * q.y;
      a = smoothstep(0.02, -0.02, heart);
    } else if (kind > 2.5) {
      vec2 q = abs(d) / max(0.0001, r);
      a = step(q.x + q.y, 1.0);
    } else {
      a = smoothstep(r, 0.0, length(d));
    }
    vec3 pc = tint;
    if (kind > 3.5) pc = mix(vec3(1.0, 0.18, 0.45), vec3(1.0, 0.65, 0.15), seed2);
    else if (kind > 2.5) pc = mix(tint, vec3(1.0), seed3 * 0.65);
    col += pc * a * alpha;
  }
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`,

  transition: COMMON + `
void main() {
  vec4 outgoing = texture(u_tex, v_uv);
  vec4 incoming = texture(u_tex2, v_uv);
  int kind = int(u_p0 + 0.5);
  float progress = clamp(u_p1, 0.0, 1.0);
  if (progress <= 0.0) { outColor = outgoing; return; }
  if (progress >= 1.0) { outColor = incoming; return; }
  float softness = max(0.0005, u_p2);
  float m;
  if (kind == 0) m = v_uv.x;
  else if (kind == 1) m = 1.0 - v_uv.x;
  else if (kind == 2) m = length(v_uv - 0.5) * 1.41421356;
  else if (kind == 3) m = v_uv.y;
  else if (kind == 4) m = hash(dot(v_uv, vec2(12.9898, 78.233)));
  else if (kind == 5) m = abs(v_uv.x - 0.5) + abs(v_uv.y - 0.5);
  else if (kind == 6) m = (v_uv.x + v_uv.y) * 0.5;
  else if (kind == 7) m = v_uv.x * 0.92 + fract(v_uv.y * 10.0) * 0.08;
  else if (kind == 8) {
    vec2 cell = floor(v_uv * vec2(24.0, 14.0));
    m = hash(dot(cell, vec2(12.9898, 78.233)));
  }
  else if (kind == 9) m = fract(atan(v_uv.y - 0.5, v_uv.x - 0.5) / 6.2831853 + 1.0);
  else m = clamp((v_uv.x + 0.08 * sin(v_uv.y * 18.0)) / 1.16 + 0.03, 0.0, 1.0);
  float threshold = mix(-softness, 1.0 + softness, progress);
  float edge = smoothstep(threshold - softness, threshold + softness, m);
  float reveal = 1.0 - edge;
  outColor = mix(outgoing, incoming, reveal);
}`,

  bloom: COMMON + `
void main() {
  vec3 col = texture(u_tex, v_uv).rgb;
  float threshold = u_p0;
  float intensity = u_p1;
  float radius = max(0.5, u_p2);
  vec2 px = radius / u_resolution;
  vec3 glow = vec3(0.0);
  float total = 0.0;
  for (int i = -2; i <= 2; i++) {
    for (int j = -2; j <= 2; j++) {
      vec2 off = vec2(float(i), float(j)) * px;
      vec3 s = texture(u_tex, clamp(v_uv + off, 0.001, 0.999)).rgb;
      float w = step(threshold, luma(s)) * (1.0 - abs(float(i)) / 3.0) * (1.0 - abs(float(j)) / 3.0);
      glow += s * w;
      total += w;
    }
  }
  col += (glow / max(1.0, total)) * intensity;
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`,
};

const UNIFORM_KEYS = {
  distortion: ['amount', 'frequency', 'speed', 'mode'],
  color: ['brightness', 'contrast', 'saturation', 'hue', 'vignette', 'grain'],
  particles: ['kind', 'count', 'size', 'speed', 'gravity', 'alpha'],
  transition: ['kind', 'progress', 'softness'],
  bloom: ['threshold', 'intensity', 'radius'],
};

const DEFAULT_COLOR = [1, 1, 1];

export class GpuEngine {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 16;
    this.canvas.height = 16;
    this.gl = null;
    this.programs = new Map();
    this.available = false;
    this._buffer = null;
    this._texture = null;
    this._texture2 = null;
    this._lastError = '';
    try {
      const gl = this.canvas.getContext('webgl2', {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: false,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
      });
      if (gl) {
        this.gl = gl;
        this.available = true;
        this._setup();
      }
    } catch (e) {
      this._lastError = e.message;
      this.available = false;
    }
  }

  _setup() {
    const gl = this.gl;
    this._buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this._buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this._texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this._texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this._texture2 = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this._texture2);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, this._texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  }

  _compile(type, source) {
    const gl = this.gl;
    const sh = gl.createShader(type);
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh) || 'shader inválido';
      gl.deleteShader(sh);
      throw new Error(log);
    }
    return sh;
  }

  _program(kind) {
    if (this.programs.has(kind)) return this.programs.get(kind);
    const frag = FRAG[kind];
    if (!frag) throw new Error('shader GPU desconhecido: ' + kind);
    const gl = this.gl;
    const vs = this._compile(gl.VERTEX_SHADER, VERT);
    const fs = this._compile(gl.FRAGMENT_SHADER, frag);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog) || 'programa inválido';
      gl.deleteProgram(prog);
      throw new Error(log);
    }
    const rec = {
      prog,
      pos: gl.getAttribLocation(prog, 'a_pos'),
      tex: gl.getUniformLocation(prog, 'u_tex'),
      tex2: gl.getUniformLocation(prog, 'u_tex2'),
      resolution: gl.getUniformLocation(prog, 'u_resolution'),
      time: gl.getUniformLocation(prog, 'u_time'),
      color: gl.getUniformLocation(prog, 'u_color'),
      color2: gl.getUniformLocation(prog, 'u_color2'),
      p: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => gl.getUniformLocation(prog, 'u_p' + i)),
    };
    this.programs.set(kind, rec);
    return rec;
  }

  _num(v, d = 0) {
    const n = Number(v);
    return Number.isFinite(n) ? n : d;
  }

  _uniforms(kind, params, env) {
    const out = [0, 0, 0, 0, 0, 0, 0, 0];
    const keys = UNIFORM_KEYS[kind] || [];
    for (let i = 0; i < keys.length && i < 8; i++) out[i] = this._num(params[keys[i]], 0);
    // Transições podem usar o progresso automático do clipe se o parâmetro
    // não tiver sido animado manualmente.
    if (kind === 'transition' && !params.__progressSet && env) {
      out[1] = this._num(env.progress, 0.5);
    }
    return out;
  }

  /**
   * Aplica um shader no canvas de destino.
   * @param {string} kind distortion|color|particles|transition|bloom
   * @param {CanvasRenderingContext2D} ctx canvas de destino (fonte = ctx.canvas)
   * @returns {boolean}
   */
  apply(kind, ctx, w, h, params = {}, env = {}) {
    if (!this.available || !this.gl || !ctx || !ctx.canvas) return false;
    if (!FRAG[kind]) return false;
    const gl = this.gl;
    const cw = Math.max(2, Math.round(w || ctx.canvas.width));
    const ch = Math.max(2, Math.round(h || ctx.canvas.height));
    try {
      if (this.canvas.width !== cw || this.canvas.height !== ch) {
        this.canvas.width = cw;
        this.canvas.height = ch;
      }
      const rec = this._program(kind);
      gl.viewport(0, 0, cw, ch);
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(rec.prog);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this._texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ctx.canvas);
      gl.uniform1i(rec.tex, 0);
      gl.uniform2f(rec.resolution, cw, ch);
      gl.uniform1f(rec.time, this._num(env.time, 0));
      const p = this._uniforms(kind, params, env);
      for (let i = 0; i < 8; i++) gl.uniform1f(rec.p[i], p[i]);
      const c = Array.isArray(params.color) ? params.color : null;
      const hex = typeof params.color === 'string' ? params.color : '';
      if (c && c.length >= 3) gl.uniform3f(rec.color, c[0], c[1], c[2]);
      else if (/^#?[0-9a-f]{6}$/i.test(hex)) {
        const s = hex.replace('#', '');
        gl.uniform3f(rec.color, parseInt(s.slice(0, 2), 16) / 255, parseInt(s.slice(2, 4), 16) / 255, parseInt(s.slice(4, 6), 16) / 255);
      } else gl.uniform3f(rec.color, DEFAULT_COLOR[0], DEFAULT_COLOR[1], DEFAULT_COLOR[2]);
      gl.uniform4f(rec.color2, 0, 0, 0, 1);

      gl.bindBuffer(gl.ARRAY_BUFFER, this._buffer);
      gl.enableVertexAttribArray(rec.pos);
      gl.vertexAttribPointer(rec.pos, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.flush();

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(this.canvas, 0, 0, cw, ch, 0, 0, cw, ch);
      ctx.restore();
      return true;
    } catch (e) {
      if (!this._lastError || performance.now() - (this._lastErrorAt || 0) > 4000) {
        this._lastError = e.message;
        this._lastErrorAt = performance.now();
        console.warn('[gpu]', kind, e.message);
      }
      return false;
    }
  }

  applyTransition(fromCanvas, toCanvas, ctx, w, h, params = {}, env = {}) {
      if (!this.available || !this.gl || !fromCanvas || !toCanvas || !ctx) return false;
      const gl = this.gl;
      const cw = Math.max(2, Math.round(w || ctx.canvas.width));
      const ch = Math.max(2, Math.round(h || ctx.canvas.height));
      try {
        if (this.canvas.width !== cw || this.canvas.height !== ch) {
          this.canvas.width = cw;
          this.canvas.height = ch;
        }
        const rec = this._program('transition');
        gl.viewport(0, 0, cw, ch);
        gl.disable(gl.BLEND);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(rec.prog);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this._texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fromCanvas);
        gl.uniform1i(rec.tex, 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this._texture2);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, toCanvas);
        gl.uniform1i(rec.tex2, 1);
        gl.uniform2f(rec.resolution, cw, ch);
        gl.uniform1f(rec.time, this._num(env.time, 0));
        const shaderParams = { ...params, __progressSet: true };
        const p = this._uniforms('transition', shaderParams, env);
        for (let i = 0; i < 8; i++) gl.uniform1f(rec.p[i], p[i]);
        gl.uniform3f(rec.color, 0, 0, 0);
        gl.uniform4f(rec.color2, 0, 0, 0, 1);
        gl.bindBuffer(gl.ARRAY_BUFFER, this._buffer);
        gl.enableVertexAttribArray(rec.pos);
        gl.vertexAttribPointer(rec.pos, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.flush();
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'copy';
        ctx.drawImage(this.canvas, 0, 0, cw, ch, 0, 0, cw, ch);
        ctx.restore();
        return true;
      } catch (e) {
        if (!this._lastError || performance.now() - (this._lastErrorAt || 0) > 4000) {
          this._lastError = e.message;
          this._lastErrorAt = performance.now();
          console.warn('[gpu] transition', e.message);
        }
        return false;
    }
  }
}
