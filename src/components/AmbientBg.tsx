import { onCleanup, onMount } from 'solid-js';

const VERT_SHADER = `
  attribute vec2 p;
  void main() {
    gl_Position = vec4(p, 0.0, 1.0);
  }
`;

const FRAG_SHADER = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif

  uniform vec2 u_res;
  uniform float u_time;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / u_res;
    vec2 aspect = vec2(u_res.x / u_res.y, 1.0);

    // Deep cosmic obsidian base (#07080d)
    vec3 col = vec3(0.027, 0.031, 0.051);

    // Subtle sovereign gold & warm amber Odinforce ambient glows
    vec2 drift = vec2(0.75 + 0.12 * sin(u_time * 0.16), 0.25 + 0.1 * cos(u_time * 0.13));
    float dDrift = length((uv - drift) * aspect);
    col += vec3(0.14, 0.095, 0.025) * exp(-dDrift * 2.0) * 0.42;

    vec2 drift2 = vec2(0.24 + 0.10 * cos(u_time * 0.12), 0.72 + 0.09 * sin(u_time * 0.15));
    float dDrift2 = length((uv - drift2) * aspect);
    col += vec3(0.11, 0.072, 0.018) * exp(-dDrift2 * 2.15) * 0.35;

    // Subtle warm-gold dot-matrix grid
    vec2 grid = fract(gl_FragCoord.xy / 28.0) - 0.5;
    float dotMask = smoothstep(0.09, 0.03, length(grid));
    col += vec3(0.22, 0.16, 0.06) * dotMask * 0.15;

    // Subtle animated film grain
    float grain = (hash(gl_FragCoord.xy + fract(u_time) * 100.0) - 0.5) * 0.02;
    col += grain;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function AmbientBg() {
  let canvasRef!: HTMLCanvasElement;

  onMount(() => {
    const gl = canvasRef.getContext('webgl', { alpha: false, antialias: false });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vert = compile(gl.VERTEX_SHADER, VERT_SHADER);
    const frag = compile(gl.FRAGMENT_SHADER, FRAG_SHADER);
    if (!vert || !frag) {
      if (vert) gl.deleteShader(vert);
      if (frag) gl.deleteShader(frag);
      return;
    }

    const prog = gl.createProgram();
    if (!prog) {
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      return;
    }
    gl.attachShader(prog, vert);
    gl.attachShader(prog, frag);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      return;
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uTime = gl.getUniformLocation(prog, 'u_time');

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;
    let contextLost = false;
    let rafId = 0;
    const t0 = performance.now();

    const drawFrame = (elapsedSec: number) => {
      if (contextLost) return;
      gl.uniform2f(uRes, canvasRef.width, canvasRef.height);
      gl.uniform1f(uTime, elapsedSec);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = (now: number) => {
      if (contextLost || reducedMotion || document.hidden) {
        rafId = 0;
        return;
      }
      drawFrame((now - t0) * 0.001);
      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (contextLost || reducedMotion || document.hidden || rafId) return;
      rafId = requestAnimationFrame(tick);
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvasRef.width = Math.max(1, Math.round(window.innerWidth * dpr));
      canvasRef.height = Math.max(1, Math.round(window.innerHeight * dpr));
      gl.viewport(0, 0, canvasRef.width, canvasRef.height);
      drawFrame(reducedMotion ? 0 : (performance.now() - t0) * 0.001);
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (reducedMotion) {
        stopLoop();
        drawFrame(0);
      } else {
        startLoop();
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) stopLoop();
      else startLoop();
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      stopLoop();
    };

    window.addEventListener('resize', resize);
    motionQuery.addEventListener('change', onMotionChange);
    document.addEventListener('visibilitychange', onVisibilityChange);
    canvasRef.addEventListener('webglcontextlost', onContextLost);

    resize();
    startLoop();

    onCleanup(() => {
      stopLoop();
      window.removeEventListener('resize', resize);
      motionQuery.removeEventListener('change', onMotionChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      canvasRef.removeEventListener('webglcontextlost', onContextLost);
      if (!contextLost) {
        gl.deleteBuffer(buf);
        gl.deleteProgram(prog);
        gl.deleteShader(vert);
        gl.deleteShader(frag);
      }
    });
  });

  return <canvas ref={canvasRef} class="ambient-bg" aria-hidden="true" />;
}
