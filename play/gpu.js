// Draws ImGui's triangles with WebGPU, or with WebGL 2 where the browser has no WebGPU.
// Both take the same block of numbers, packed by WebRenderer.cs.

const VERTEX = 20; // position (2 floats), texture place (2 floats), color (4 bytes)

/** Copies the vertices and indices of every list into one pair of buffers and lists what to draw. */
function gather(heap, block, length, state) {
  const n = new Int32Array(heap.buffer, block, length);
  let vertices = 0, indices = 0;
  for (let i = 0; i < length;) { vertices += n[i + 1]; indices += n[i + 3]; i += 5 + n[i + 4] * 8; }
  const vb = vertices * VERTEX, ib = (indices * 2 + 3) & ~3;
  if (state.v.length < vb) state.v = new Uint8Array(vb * 2);
  if (state.i.length < ib) state.i = new Uint8Array(ib * 2);
  const calls = state.calls; calls.length = 0;
  let v = 0, x = 0;
  for (let i = 0; i < length;) {
    const vp = n[i], vc = n[i + 1], ip = n[i + 2], ic = n[i + 3], count = n[i + 4]; i += 5;
    state.v.set(heap.subarray(vp, vp + vc * VERTEX), v * VERTEX);
    state.i.set(heap.subarray(ip, ip + ic * 2), x * 2);
    for (let c = 0; c < count; c++, i += 8) calls.push(n[i], n[i + 1], n[i + 2], n[i + 3], n[i + 4], n[i + 5], n[i + 6] + x, n[i + 7] + v);
    v += vc; x += ic;
  }
  state.vb = vb; state.ib = ib;
}

const packed = (heap, x, w, h, pointer, row) => {
  if (w === row) return heap.subarray(pointer, pointer + w * h * 4);
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) out.set(heap.subarray(pointer + y * row * 4, pointer + (y * row + w) * 4), y * w * 4);
  return out;
};

async function webgpu(canvas, lost) {
  if (!navigator.gpu) return null;
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) return null;
  const size = Math.min(8192, adapter.limits.maxTextureDimension2D);
  const device = await adapter.requestDevice({ requiredLimits: { maxTextureDimension2D: size } });
  const context = canvas.getContext('webgpu');
  if (!context) { device.destroy(); return null; }
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: 'opaque' });
  let closed = false;
  device.lost.then(() => { if (!closed) lost(); });
  const module = device.createShaderModule({ code: `
    struct View { origin: vec2f, size: vec2f };
    @group(0) @binding(0) var<uniform> view: View;
    @group(0) @binding(1) var smooth_: sampler;
    @group(1) @binding(0) var image: texture_2d<f32>;
    struct Out { @builtin(position) at: vec4f, @location(0) uv: vec2f, @location(1) color: vec4f };
    @vertex fn vertex(@location(0) p: vec2f, @location(1) uv: vec2f, @location(2) color: vec4f) -> Out {
      let q = (p - view.origin) / view.size * 2 - 1;
      return Out(vec4f(q.x, -q.y, 0, 1), uv, color);
    }
    @fragment fn fragment(i: Out) -> @location(0) vec4f { return i.color * textureSampleLevel(image, smooth_, i.uv, 0); }` });
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: { module, entryPoint: 'vertex', buffers: [{ arrayStride: VERTEX, attributes: [
      { shaderLocation: 0, offset: 0, format: 'float32x2' }, { shaderLocation: 1, offset: 8, format: 'float32x2' }, { shaderLocation: 2, offset: 16, format: 'unorm8x4' }] }] },
    fragment: { module, entryPoint: 'fragment', targets: [{ format, blend: {
      color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } }] },
    primitive: { topology: 'triangle-list' }
  });
  const uniforms = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const view = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [
    { binding: 0, resource: { buffer: uniforms } }, { binding: 1, resource: device.createSampler({ magFilter: 'linear', minFilter: 'linear' }) }] });
  const textures = new Map(), state = { v: new Uint8Array(1 << 20), i: new Uint8Array(1 << 18), calls: [] };
  let vertices, indices;
  const room = (buffer, bytes, usage) => {
    if (buffer && buffer.size >= bytes) return buffer;
    buffer?.destroy();
    return device.createBuffer({ size: Math.max(65536, bytes * 2 + 3 & ~3), usage: usage | GPUBufferUsage.COPY_DST });
  };
  const write = (texture, x, y, w, h, data, offset, row) =>
    device.queue.writeTexture({ texture, origin: [x, y] }, data, { offset, bytesPerRow: row * 4, rowsPerImage: h }, [w, h]);
  return {
    name: 'WebGPU' + (adapter.info?.vendor ? ` / ${adapter.info.vendor} ${adapter.info.architecture ?? ''}`.trimEnd() : ''),
    largest: size,
    texture(heap, id, w, h, pixels) {
      const texture = device.createTexture({ size: [w, h], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
      write(texture, 0, 0, w, h, heap, pixels, w);
      textures.set(id, { texture, group: device.createBindGroup({ layout: pipeline.getBindGroupLayout(1), entries: [{ binding: 0, resource: texture.createView() }] }) });
    },
    update(heap, id, x, y, w, h, pixels, row) { const t = textures.get(id); if (t) write(t.texture, x, y, w, h, heap, pixels, row); },
    drop(id) { textures.get(id)?.texture.destroy(); textures.delete(id); },
    render(heap, block, length, x, y, w, h) {
      gather(heap, block, length, state);
      vertices = room(vertices, state.vb, GPUBufferUsage.VERTEX);
      indices = room(indices, state.ib, GPUBufferUsage.INDEX);
      if (state.vb) device.queue.writeBuffer(vertices, 0, state.v, 0, state.vb);
      if (state.ib) device.queue.writeBuffer(indices, 0, state.i, 0, state.ib);
      device.queue.writeBuffer(uniforms, 0, new Float32Array([x, y, w, h]));
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({ colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: [.045, .06, .085, 1] }] });
      pass.setPipeline(pipeline); pass.setBindGroup(0, view);
      pass.setVertexBuffer(0, vertices); pass.setIndexBuffer(indices, 'uint16');
      const c = state.calls; let bound = -1;
      for (let i = 0; i < c.length; i += 8) {
        if (c[i + 4] !== bound) { const t = textures.get(c[i + 4]); if (!t) continue; pass.setBindGroup(1, t.group); bound = c[i + 4]; }
        pass.setScissorRect(c[i], c[i + 1], c[i + 2], c[i + 3]);
        pass.drawIndexed(c[i + 5], 1, c[i + 6], c[i + 7]);
      }
      pass.end();
      device.queue.submit([encoder.finish()]);
    },
    close() { closed = true; device.destroy(); }
  };
}

function webgl(canvas, lost) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const textures = new Map(), state = { v: new Uint8Array(1 << 20), i: new Uint8Array(1 << 18), calls: [] };
  const shader = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, `#version 300 es
    layout(location=0) in vec2 p; layout(location=1) in vec2 uv; layout(location=2) in vec4 color;
    uniform vec4 view; out vec2 at; out vec4 tint;
    void main() { at = uv; tint = color; vec2 q = (p - view.xy) / view.zw * 2. - 1.; gl_Position = vec4(q.x, -q.y, 0, 1); }`));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float; precision highp sampler2D;
    in vec2 at; in vec4 tint; uniform sampler2D image; out vec4 color;
    void main() { color = tint * texture(image, at); }`));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(program)); return null; }
  gl.useProgram(program);
  const view = gl.getUniformLocation(program, 'view'), vertices = gl.createBuffer(), indices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i);
  // WebGL 2 has no base vertex, so the attributes start there instead.
  const from = base => {
    const at = base * VERTEX;
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, VERTEX, at); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, VERTEX, at + 8);
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, VERTEX, at + 16);
  };
  gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.SCISSOR_TEST); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  let closed = false;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!closed) lost(); }, { once: true });
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return {
    name: 'WebGL 2' + (info ? ` / ${gl.getParameter(info.UNMASKED_RENDERER_WEBGL)}` : ''),
    largest: Math.min(8192, gl.getParameter(gl.MAX_TEXTURE_SIZE)),
    texture(heap, id, w, h, pixels) {
      const t = gl.createTexture(); textures.set(id, t);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, heap.subarray(pixels, pixels + w * h * 4));
    },
    update(heap, id, x, y, w, h, pixels, row) {
      const t = textures.get(id); if (!t) return;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, packed(heap, x, w, h, pixels, row));
    },
    drop(id) { gl.deleteTexture(textures.get(id)); textures.delete(id); },
    render(heap, block, length, x, y, w, h) {
      gather(heap, block, length, state);
      const height = canvas.height;
      gl.viewport(0, 0, canvas.width, height); gl.scissor(0, 0, canvas.width, height);
      gl.clearColor(.045, .06, .085, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4f(view, x, y, w, h);
      gl.bufferData(gl.ARRAY_BUFFER, state.v, gl.STREAM_DRAW, 0, state.vb || 1);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, state.i, gl.STREAM_DRAW, 0, state.ib || 1);
      const c = state.calls; let bound = -1, base = -1;
      for (let i = 0; i < c.length; i += 8) {
        if (c[i + 4] !== bound) { const t = textures.get(c[i + 4]); if (!t) continue; gl.bindTexture(gl.TEXTURE_2D, t); bound = c[i + 4]; }
        if (c[i + 7] !== base) from(base = c[i + 7]);
        gl.scissor(c[i], height - c[i + 1] - c[i + 3], c[i + 2], c[i + 3]);
        gl.drawElements(gl.TRIANGLES, c[i + 5], gl.UNSIGNED_SHORT, c[i + 6] * 2);
      }
    },
    close() { closed = true; }
  };
}

/** Opens the best renderer. `wanted` may name one: ?gpu=webgl or ?gpu=webgpu. */
export async function openGraphics(canvas, wanted, lost) {
  if (wanted !== 'webgl') {
    try { const g = await webgpu(canvas, lost); if (g) return g; }
    catch (e) { console.warn('WebGPU could not start, so Tapeout uses WebGL.', e); }
  }
  return webgl(canvas, lost);
}

/** Reads part of what was just drawn, from the bottom row up. Works for both, in the same task as the drawing. */
export function readPixels(canvas, x, y, w, h, into) {
  const flat = new OffscreenCanvas(w, h), pen = flat.getContext('2d', { willReadFrequently: true });
  pen.drawImage(canvas, x, canvas.height - y - h, w, h, 0, 0, w, h);
  const rows = pen.getImageData(0, 0, w, h).data;
  for (let r = 0; r < h; r++) into.set(rows.subarray((h - 1 - r) * w * 4, (h - r) * w * 4), r * w * 4);
}
