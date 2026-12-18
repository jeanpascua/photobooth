// A stand-in for HTMLCanvasElement + CanvasRenderingContext2D. Every method
// call is recorded as [name, ...args] so tests can check what was drawn.
export function fakeCanvas(width = 1, height = 1) {
  const calls = [];
  const target = {
    calls,
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    measureText: (s) => ({ width: String(s).length * 10 }),
  };
  const ctx = new Proxy(target, {
    get(t, prop) {
      if (prop in t) return t[prop];
      return (...args) => {
        calls.push([prop, ...args]);
      };
    },
  });
  return { width, height, ctx, getContext: () => ctx };
}

export const createFakeCanvas = (w, h) => fakeCanvas(w, h);

export const callsNamed = (canvas, name) => canvas.ctx.calls.filter((c) => c[0] === name);
