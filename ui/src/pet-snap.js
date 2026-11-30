function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function petPlaceRect({ pos, size, work, peek = 36, threshold = 96 }) {
  const width = size.width;
  const height = size.height;
  const cx = pos.x + width / 2;
  const cy = pos.y + height / 2;
  const edges = [
    ["left", cx - work.x],
    ["right", work.x + work.width - cx],
    ["top", cy - work.y],
    ["bottom", work.y + work.height - cy],
  ].sort((a, b) => a[1] - b[1]);
  const [edge, distance] = edges[0];
  const maxX = work.x + work.width - width;
  const maxY = work.y + work.height - height;
  if (distance > threshold) {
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
