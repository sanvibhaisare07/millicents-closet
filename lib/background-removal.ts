/** Removes a border-connected, nearly uniform backdrop from a browser canvas. */
export function removeBorderBackground(canvas: HTMLCanvasElement, tolerance: number): number {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context || canvas.width === 0 || canvas.height === 0) return 0;
  const width = canvas.width;
  const height = canvas.height;
  const frame = context.getImageData(0, 0, width, height);
  const { data } = frame;
  const stride = Math.max(1, Math.floor(Math.max(width, height) / 160));
  const red: number[] = [];
  const green: number[] = [];
  const blue: number[] = [];
  const sample = (x: number, y: number) => {
    const offset = (y * width + x) * 4;
    if (data[offset + 3] < 8) return;
    red.push(data[offset]); green.push(data[offset + 1]); blue.push(data[offset + 2]);
  };
  for (let x = 0; x < width; x += stride) { sample(x, 0); sample(x, height - 1); }
  for (let y = 0; y < height; y += stride) { sample(0, y); sample(width - 1, y); }
  if (!red.length) return 0;
  const median = (values: number[]) => { values.sort((a, b) => a - b); return values[Math.floor(values.length / 2)]; };
  const background = [median(red), median(green), median(blue)];
  const limit = Math.max(0, Math.min(120, tolerance));
  const closeToBackground = (pixel: number) => data[pixel + 3] < 8 || Math.max(
    Math.abs(data[pixel] - background[0]),
    Math.abs(data[pixel + 1] - background[1]),
    Math.abs(data[pixel + 2] - background[2]),
  ) <= limit;
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;
  const enqueue = (index: number) => {
    if (index < 0 || index >= width * height || visited[index]) return;
    visited[index] = 1;
    const pixel = index * 4;
    if (!closeToBackground(pixel)) return;
    queue[tail] = index;
    tail += 1;
  };
  for (let x = 0; x < width; x += 1) { enqueue(x); enqueue((height - 1) * width + x); }
  for (let y = 1; y < height - 1; y += 1) { enqueue(y * width); enqueue(y * width + width - 1); }
  while (head < tail) {
    const index = queue[head++];
    data[index * 4 + 3] = 0;
    const x = index % width;
    if (x > 0) enqueue(index - 1);
    if (x + 1 < width) enqueue(index + 1);
    if (index >= width) enqueue(index - width);
    if (index + width < width * height) enqueue(index + width);
  }
  context.putImageData(frame, 0, 0);
  return tail;
}
