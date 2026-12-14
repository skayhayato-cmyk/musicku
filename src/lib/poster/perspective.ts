/**
 * Canvas 2D has no perspective transform, so a card is cut into small triangles
 * and each one is mapped onto its projected position.
 */
export type Point = [number, number];
export type Projector = (u: number, v: number) => Point;

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Maps (u, v) in 0..1 on a flat w x h card to poster coordinates */
export function createProjector(
  width: number,
  height: number,
  center: Point,
  tiltX: number,
  tiltY: number,
  rotate: number
): Projector {
  const focal = Math.max(width, height) * 1.9;
  const [sx, cx, sy, cy, sz, cz] = [tiltX, tiltY, rotate].flatMap((a) => [
    Math.sin(rad(a)),
    Math.cos(rad(a)),
  ]);

  return (u, v) => {
    const x = (u - 0.5) * width;
    const y = (v - 0.5) * height;
    const x1 = x * cy;
    const z1 = x * sy;
    const y2 = y * cx - z1 * sx;
    const z2 = y * sx + z1 * cx;
    const k = focal / (focal + z2);
    const px = x1 * k;
    const py = y2 * k;
    return [center[0] + px * cz - py * sz, center[1] + px * sz + py * cz];
  };
}

/** Outline of the projected card, following its rounded corners */
export function projectOutline(project: Projector, width: number, height: number, radius: number) {
  const ru = radius / width;
  const rv = radius / height;
  const points: Point[] = [];
  const corners = [
    [1 - ru, rv, -90],
    [1 - ru, 1 - rv, 0],
    [ru, 1 - rv, 90],
    [ru, rv, 180],
  ];
  for (const [u, v, start] of corners) {
    for (let step = 0; step <= 6; step++) {
      const angle = rad(start + step * 15);
      points.push(project(u + Math.cos(angle) * ru, v + Math.sin(angle) * rv));
    }
  }
  return points;
}

export function tracePolygon(ctx: CanvasRenderingContext2D, points: Point[], dx = 0, dy = 0) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x + dx, y + dy) : ctx.moveTo(x + dx, y + dy)));
  ctx.closePath();
}

export function isInPolygon([x, y]: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function drawTriangle(
  ctx: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  src: [Point, Point, Point],
  dst: [Point, Point, Point]
) {
  const [[u0, v0], [u1, v1], [u2, v2]] = src;
  const [[x0, y0], [x1, y1], [x2, y2]] = dst;
  const det = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
  if (!det) return;

  const a = ((x1 - x0) * (v2 - v0) - (x2 - x0) * (v1 - v0)) / det;
  const c = ((x2 - x0) * (u1 - u0) - (x1 - x0) * (u2 - u0)) / det;
  const b = ((y1 - y0) * (v2 - v0) - (y2 - y0) * (v1 - v0)) / det;
  const d = ((y2 - y0) * (u1 - u0) - (y1 - y0) * (u2 - u0)) / det;

  // Grow the clip slightly so no hairline shows between neighbouring triangles
  const mx = (x0 + x1 + x2) / 3;
  const my = (y0 + y1 + y2) / 3;
  const grown = dst.map(([x, y]) => {
    const length = Math.hypot(x - mx, y - my) || 1;
    return [x + ((x - mx) / length) * 0.8, y + ((y - my) / length) * 0.8] as Point;
  });

  ctx.save();
  tracePolygon(ctx, grown);
  ctx.clip();
  ctx.transform(a, b, c, d, x0 - a * u0 - c * v0, y0 - b * u0 - d * v0);
  ctx.drawImage(image, 0, 0);
  ctx.restore();
}

export function drawWarped(
  ctx: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  project: Projector,
  columns = 10,
  rows = 16
) {
  const { width, height } = image;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const u0 = col / columns;
      const u1 = (col + 1) / columns;
      const v0 = row / rows;
      const v1 = (row + 1) / rows;
      const src = (u: number, v: number): Point => [u * width, v * height];
      drawTriangle(
        ctx,
        image,
        [src(u0, v0), src(u1, v0), src(u0, v1)],
        [project(u0, v0), project(u1, v0), project(u0, v1)]
      );
      drawTriangle(
        ctx,
        image,
        [src(u1, v0), src(u1, v1), src(u0, v1)],
        [project(u1, v0), project(u1, v1), project(u0, v1)]
      );
    }
  }
}

/**
 * A card lying on the ground. All cards share one camera, so a card moved further up the
 * poster also gets smaller. `rotate` turns the card on the ground.
 */
export function createFloorProjector(
  width: number,
  height: number,
  center: Point,
  rotate: number,
  sceneWidth: number,
  sceneHeight: number
): Projector {
  const horizon = sceneHeight * 0.12;
  // At this height on the poster a card is drawn at its set width
  const camera = sceneHeight * 0.66 - horizon;
  const focal = sceneHeight;
  const z0 = (camera * focal) / Math.max(center[1] - horizon, camera * 0.35);
  const x0 = ((center[0] - sceneWidth / 2) * z0) / focal;
  const sin = Math.sin(rad(rotate));
  const cos = Math.cos(rad(rotate));

  return (u, v) => {
    const x = (u - 0.5) * width;
    const y = (v - 0.5) * height;
    const z = Math.max(z0 - (x * sin + y * cos), focal * 0.2);
    return [
      sceneWidth / 2 + ((x0 + x * cos - y * sin) * focal) / z,
      horizon + (camera * focal) / z,
    ];
  };
}
