/** Require a WebGL2 context and synchronize the backing store with CSS size. */
export function createContext(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl)
    throw new Error("WebGL2 is unavailable. Enable browser hardware acceleration and reload.");
  return gl;
}
export function resizeCanvas(canvas) {
  const scale = Math.min(devicePixelRatio, 1.7);
  const w = Math.round(canvas.clientWidth * scale),
    h = Math.round(canvas.clientHeight * scale);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}
