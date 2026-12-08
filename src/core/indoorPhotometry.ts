import type { CUTable, LuminanceRow } from "./types";

const RAD = Math.PI / 180;
type CandelaSampler = (gamma: number, plane: number) => number;

export function luminousOpeningShape(length: number, width: number, height: number) {
  // LM-63-1995 encoded a circular opening with a negative width and zero length.
  if (length === 0 && width < 0 && height >= 0) length = width;
  if (length === 0 && width === 0 && height === 0) return "Point";
  if (length > 0 && width > 0 && height >= 0) return height === 0 ? "Rectangular" : "Rectangular with luminous sides";
  if (length < 0 && width < 0 && height >= 0) {
    if (length === width) return height === 0 ? "Circular" : "Vertical cylinder";
    return height === 0 ? "Elliptical" : "Vertical elliptical cylinder";
  }
  return null;
}

/** Average luminance from intensity divided by projected luminous area (IES LM-37).
 * Rectangular C0 views the end face (width × height). For LDT the caller
 * supplies the existing representative height. Unknown openings have no result.
 */
export function computeAverageLuminance(sample: CandelaSampler, length: number, width: number, height: number): LuminanceRow[] {
  const shape = luminousOpeningShape(length, width, height);
  if (shape === "Circular" || shape === "Vertical cylinder") length = width;
  const rectangular = length > 0 && width > 0;
  const baseArea = Math.abs(length * width) * (rectangular ? 1 : Math.PI / 4);
  function luminance(gamma: number, plane: number): number | null {
    if (!shape || shape === "Point") return null;
    const w = Math.abs(width * Math.cos(plane * RAD));
    const l = Math.abs(length * Math.sin(plane * RAD));
    const side = height * (rectangular ? w + l : Math.hypot(w, l));
    const area = baseArea * Math.cos(gamma * RAD) + side * Math.sin(gamma * RAD);
    return area > 0 ? Math.round(sample(gamma, plane) / area) : null;
  }
  return [45, 55, 65, 75, 85].map(angle => ({
    angle, cd0: luminance(angle, 0), cd45: luminance(angle, 45), cd90: luminance(angle, 90),
  }));
}

/** ANSI/IES LS-6-20 Annex A.4, equal direct illuminance under one luminaire
 * and at the midpoint of a pair or center of a square. Sum each actual ray
 * so asymmetric webs retain the orientation of every luminaire in the array.
 */
export function computeSpacingCriteria(sample: CandelaSampler): CUTable["spacingCriteria"] {
  const nadir = sample(0, 0);
  function spacing(planes: number[], geometry: number): number | null {
    if (nadir <= 0) return null;
    const residual = (gamma: number) => Math.cos(gamma * RAD) ** 3
      * planes.reduce((sum, plane) => sum + sample(gamma, plane), 0) - nadir;
    // Find the first downward crossing, including for nonmonotonic distributions.
    for (let upper = 0.25; upper <= 90; upper += 0.25) {
      if (residual(upper) > 0) continue;
      let lower = upper - 0.25;
      for (let i = 0; i < 20; i++) {
        const mid = (lower + upper) / 2;
        if (residual(mid) > 0) lower = mid;
        else upper = mid;
      }
      return Math.round(100 * geometry * Math.tan((lower + upper) * RAD / 2)) / 100;
    }
    return null;
  }
  return {
    along0: spacing([0, 180], 2),
    across90: spacing([90, 270], 2),
    diagonal: spacing([45, 135, 225, 315], Math.SQRT2),
  };
}
