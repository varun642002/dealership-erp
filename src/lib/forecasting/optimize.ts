/**
 * Nelder-Mead simplex minimiser (derivative-free). Used to fit ARIMA / SARIMA parameters by conditional
 * sum of squares. Small, deterministic, dependency-free; adequate for the 1-4 parameters used here.
 */

export type NMOptions = {
  maxIter?: number;
  /** stop when the spread of function values in the simplex is below this */
  tol?: number;
  /** size of the initial simplex step */
  step?: number;
};

export type NMResult = { x: number[]; fx: number; iterations: number };

export function nelderMead(f: (x: number[]) => number, x0: number[], opts: NMOptions = {}): NMResult {
  const n = x0.length;
  if (n === 0) return { x: [], fx: f([]), iterations: 0 };
  const maxIter = opts.maxIter ?? 250 * n;
  const tol = opts.tol ?? 1e-9;
  const step = opts.step ?? 0.15;

  // Initial simplex: x0 plus n points each moved along one axis.
  const pts: { x: number[]; fx: number }[] = [{ x: x0.slice(), fx: f(x0) }];
  for (let i = 0; i < n; i++) {
    const x = x0.slice();
    x[i] += step;
    pts.push({ x, fx: f(x) });
  }

  let iter = 0;
  for (; iter < maxIter; iter++) {
    pts.sort((a, b) => a.fx - b.fx);
    const best = pts[0];
    const worst = pts[n];
    if (Math.abs(worst.fx - best.fx) <= tol * (1 + Math.abs(best.fx))) break;

    // centroid of all points except the worst
    const c = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) c[j] += pts[i].x[j] / n;

    const along = (t: number) => c.map((cj, j) => cj + t * (worst.x[j] - cj));

    const xr = along(-1); // reflection
    const fr = f(xr);
    if (fr < best.fx) {
      const xe = along(-2); // expansion
      const fe = f(xe);
      pts[n] = fe < fr ? { x: xe, fx: fe } : { x: xr, fx: fr };
    } else if (fr < pts[n - 1].fx) {
      pts[n] = { x: xr, fx: fr };
    } else {
      const outside = fr < worst.fx;
      const xc = outside ? along(-0.5) : along(0.5); // contraction
      const fc = f(xc);
      if (fc < (outside ? fr : worst.fx)) {
        pts[n] = { x: xc, fx: fc };
      } else {
        // shrink towards the best point
        for (let i = 1; i <= n; i++) {
          const x = pts[i].x.map((v, j) => best.x[j] + 0.5 * (v - best.x[j]));
          pts[i] = { x, fx: f(x) };
        }
      }
    }
  }
  pts.sort((a, b) => a.fx - b.fx);
  return { x: pts[0].x, fx: pts[0].fx, iterations: iter };
}
