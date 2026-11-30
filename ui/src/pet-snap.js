function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function petPlaceRect({ pos, size, work, peek = 36, threshold = 28 }) {
  const width = size.width;
  const height = size.height;
  const gaps = [
    ["left", pos.x - work.x],
    ["right", work.x + work.width - (pos.x + width)],
    ["top", pos.y - work.y],
    ["bottom", work.y + work.height - (pos.y + height)],
  ].sort((a, b) => a[1] - b[1]);
  const [edge, gap] = gaps[0];
  const maxX = work.x + work.width - width;
  const maxY = work.y + work.height - height;
  if (gap > threshold) {
    return {
      x: pos.x,
      y: pos.y,
      shownX: pos.x,
      shownY: pos.y,
      side: "free",
      tucked: false,
    };
  }
  if (edge === "left") {
    const y = clamp(pos.y, work.y, maxY);
    return { x: work.x - width + peek, y, shownX: work.x, shownY: y, side: "left", tucked: true };
  }
  if (edge === "right") {
    const y = clamp(pos.y, work.y, maxY);
    return {
      x: work.x + work.width - peek,
      y,
      shownX: maxX,
      shownY: y,
      side: "right",
      tucked: true,
    };
  }
  if (edge === "bottom") {
    const x = clamp(pos.x, work.x, maxX);
    return {
      x,
      y: work.y + work.height - peek,
      shownX: x,
      shownY: maxY,
      side: "bottom",
      tucked: true,
    };
  }
  const x = clamp(pos.x, work.x, maxX);
  return { x, y: work.y - height + peek, shownX: x, shownY: work.y, side: "top", tucked: true };
}
