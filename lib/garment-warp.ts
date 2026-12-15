import type { AvatarPlacement, ClothingCategory } from "@/lib/wardrobe";

interface WidthAnchor {
  at: number;
  width: number;
}

const bodyProfiles: Partial<Record<ClothingCategory, WidthAnchor[]>> = {
  Tops: [
    { at: 0, width: 0.76 },
    { at: 0.18, width: 0.91 },
    { at: 0.4, width: 1 },
    { at: 0.72, width: 0.78 },
    { at: 1, width: 0.86 },
  ],
  Outerwear: [
    { at: 0, width: 0.82 },
    { at: 0.18, width: 0.94 },
    { at: 0.42, width: 1 },
    { at: 0.74, width: 0.82 },
    { at: 1, width: 0.92 },
  ],
  Bottoms: [
    { at: 0, width: 0.72 },
    { at: 0.18, width: 0.92 },
    { at: 0.38, width: 1 },
    { at: 0.62, width: 0.9 },
    { at: 0.84, width: 0.82 },
    { at: 1, width: 0.74 },
  ],
  Dresses: [
    { at: 0, width: 0.62 },
    { at: 0.2, width: 0.88 },
    { at: 0.4, width: 0.96 },
    { at: 0.62, width: 0.72 },
    { at: 0.82, width: 0.9 },
    { at: 1, width: 1 },
  ],
};

interface Point {
  x: number;
  y: number;
}

function interpolateWidth(profile: WidthAnchor[], progress: number): number {
  const nextIndex = profile.findIndex((anchor) => anchor.at >= progress);
  if (nextIndex <= 0) return profile[Math.max(0, nextIndex)]?.width ?? 1;
  const before = profile[nextIndex - 1];
  const after = profile[nextIndex];
  const weight = (progress - before.at) / (after.at - before.at);
  return before.width + (after.width - before.width) * weight;
}

function drawTriangle(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  source: [Point, Point, Point],
  target: [Point, Point, Point],
) {
  const [s0, s1, s2] = source;
  const [t0, t1, t2] = target;
  const ux = s1.x - s0.x;
  const uy = s1.y - s0.y;
  const vx = s2.x - s0.x;
  const vy = s2.y - s0.y;
  const determinant = ux * vy - uy * vx;
  if (Math.abs(determinant) < 0.001) return;

  const targetUx = t1.x - t0.x;
  const targetUy = t1.y - t0.y;
  const targetVx = t2.x - t0.x;
  const targetVy = t2.y - t0.y;
  const a = (targetUx * vy - targetVx * uy) / determinant;
  const c = (targetVx * ux - targetUx * vx) / determinant;
  const b = (targetUy * vy - targetVy * uy) / determinant;
  const d = (targetVy * ux - targetUy * vx) / determinant;
  const e = t0.x - a * s0.x - c * s0.y;
  const f = t0.y - b * s0.x - d * s0.y;

  context.save();
  context.beginPath();
  context.moveTo(t0.x, t0.y);
  context.lineTo(t1.x, t1.y);
  context.lineTo(t2.x, t2.y);
  context.closePath();
  context.clip();
  context.setTransform(a, b, c, d, e, f);
  context.drawImage(image, 0, 0);
  context.restore();
}

/**
 * Maps a cleaned garment cutout onto the doll with a small triangle mesh.
 * Width anchors follow the doll's shoulders, waist, hips and legs.
 */
export function warpGarmentToAvatar(
  image: HTMLImageElement,
  category: ClothingCategory,
  placement: AvatarPlacement,
  canvas: HTMLCanvasElement,
) {
  const context = canvas.getContext("2d");
  if (!context) return;
  context.clearRect(0, 0, canvas.width, canvas.height);
  const profile = bodyProfiles[category];

  if (!profile) {
    context.drawImage(
      image,
      (placement.x / 100) * canvas.width,
      (placement.y / 100) * canvas.height,
      (placement.width / 100) * canvas.width,
      (placement.height / 100) * canvas.height,
    );
    return;
  }

  const columns = 8;
  const rows = 14;
  const targetPoint = (column: number, row: number): Point => {
    const sourceX = column / columns;
    const sourceY = row / rows;
    const fittedWidth = interpolateWidth(profile, sourceY);
    const x = placement.x + placement.width * (0.5 + (sourceX - 0.5) * fittedWidth);
    return {
      x: (x / 100) * canvas.width,
      y: ((placement.y + sourceY * placement.height) / 100) * canvas.height,
    };
  };

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const sx0 = (column / columns) * image.naturalWidth;
      const sx1 = ((column + 1) / columns) * image.naturalWidth;
      const sy0 = (row / rows) * image.naturalHeight;
      const sy1 = ((row + 1) / rows) * image.naturalHeight;
      const topLeft = targetPoint(column, row);
      const topRight = targetPoint(column + 1, row);
      const bottomLeft = targetPoint(column, row + 1);
      const bottomRight = targetPoint(column + 1, row + 1);
      drawTriangle(context, image, [{ x: sx0, y: sy0 }, { x: sx1, y: sy0 }, { x: sx0, y: sy1 }], [topLeft, topRight, bottomLeft]);
      drawTriangle(context, image, [{ x: sx1, y: sy0 }, { x: sx1, y: sy1 }, { x: sx0, y: sy1 }], [topRight, bottomRight, bottomLeft]);
    }
  }

  // Subtle side shading gives the mapped fabric more depth against the doll.
  const left = (placement.x / 100) * canvas.width;
  const top = (placement.y / 100) * canvas.height;
  const width = (placement.width / 100) * canvas.width;
  const height = (placement.height / 100) * canvas.height;
  const shade = context.createLinearGradient(left, top, left + width, top);
  shade.addColorStop(0, "rgba(38, 15, 34, 0.14)");
  shade.addColorStop(0.22, "rgba(255, 255, 255, 0.045)");
  shade.addColorStop(0.5, "rgba(255, 255, 255, 0)");
  shade.addColorStop(0.78, "rgba(255, 255, 255, 0.035)");
  shade.addColorStop(1, "rgba(38, 15, 34, 0.13)");
  context.save();
  context.globalCompositeOperation = "source-atop";
  context.fillStyle = shade;
  context.fillRect(left, top, width, height);
  context.restore();
}
