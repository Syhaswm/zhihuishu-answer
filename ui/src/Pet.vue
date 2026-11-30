<script setup>
import { onMounted, onUnmounted, ref } from "vue";
import { petPlaceRect } from "./pet-snap";
import "./pet.css";

const side = ref("right");
const menuOpen = ref(false);
const root = ref(null);
let win = null;
let PhysicalPosition = null;
let placeResult = null;
let pressing = false;
let drag = null;
let moved = false;
let placing = 0;

async function invoke(cmd) {
  const { invoke: call } = await import("@tauri-apps/api/core");
  return call(cmd);
}

async function openApp() {
  menuOpen.value = false;
  try {
    await invoke("show_main");
  } catch {
    /* 主窗口还没起来时忽略 */
  }
}

async function quitApp() {
  try {
    await invoke("quit_app");
  } catch {
    window.close();
  }
}

function screenWork(scale) {
  const screen = window.screen;
  const left = Number(screen.availLeft) || 0;
  const top = Number(screen.availTop) || 0;
  const width = Number(screen.availWidth) || Number(screen.width) || 0;
  const height = Number(screen.availHeight) || Number(screen.height) || 0;
  return {
    x: Math.round(left * scale),
    y: Math.round(top * scale),
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  };
}

async function readFrame() {
  const pos = await win.outerPosition();
  const size = await win.outerSize();
  const scale = window.devicePixelRatio || 1;
  let work = screenWork(scale);
  if (work.width < 200 || work.height < 200) {
    const monitor = await win.currentMonitor();
    const area = monitor?.workArea;
    if (area?.size?.width) {
      work = {
        x: area.position.x,
        y: area.position.y,
        width: area.size.width,
        height: area.size.height,
      };
    }
  }
  return {
    pos: { x: pos.x, y: pos.y },
    size: { width: size.width, height: size.height },
    work,
    scale,
    peek: Math.round(48 * scale),
    threshold: Math.round(56 * scale),
  };
}

async function setPos(x, y) {
  if (!win || !PhysicalPosition) return;
  placing += 1;
  try {
    await win.setPosition(new PhysicalPosition(Math.round(x), Math.round(y)));
  } finally {
    setTimeout(() => {
      placing = Math.max(0, placing - 1);
    }, 200);
  }
}

async function settle(pos) {
  if (!win) return;
  const frame = await readFrame();
  const next = petPlaceRect({
    pos: pos || frame.pos,
    size: frame.size,
    work: frame.work,
    peek: frame.peek,
    threshold: frame.threshold,
  });
  side.value = next.side;
  placeResult = next;
  const show = next.tucked && root.value?.matches(":hover") && !pressing;
  await setPos(show ? next.shownX : next.x, show ? next.shownY : next.y);
}

async function onEnter() {
  if (pressing || !placeResult?.tucked) return;
  await setPos(placeResult.shownX, placeResult.shownY);
}

async function onLeave() {
  if (pressing || menuOpen.value || !placeResult?.tucked) return;
  await setPos(placeResult.x, placeResult.y);
}

async function onContextMenu() {
  if (placeResult?.tucked) await setPos(placeResult.shownX, placeResult.shownY);
  menuOpen.value = true;
}

function onPointerDown(event) {
  if (event.button !== 0 || !win) {
    if (event.button === 0) openApp();
    return;
  }
  pressing = true;
  moved = false;
  menuOpen.value = false;
  drag = {
    screenX: event.screenX,
    screenY: event.screenY,
    x: null,
    y: null,
    scale: window.devicePixelRatio || 1,
  };
  event.currentTarget.setPointerCapture?.(event.pointerId);
  win.outerPosition().then((pos) => {
    if (!drag) return;
    drag.x = pos.x;
    drag.y = pos.y;
    drag.scale = window.devicePixelRatio || drag.scale || 1;
  }).catch(() => {});
}

async function onPointerMove(event) {
  if (!drag) return;
  const dxCss = event.screenX - drag.screenX;
  const dyCss = event.screenY - drag.screenY;
  if (!moved && Math.hypot(dxCss, dyCss) < 4) return;
  moved = true;
  if (drag.x == null) return;
  const x = drag.x + dxCss * drag.scale;
  const y = drag.y + dyCss * drag.scale;
  drag.currentX = x;
  drag.currentY = y;
  await setPos(x, y);
}

async function onPointerUp() {
  const info = drag;
  drag = null;
  pressing = false;
  if (!info || !moved) {
    moved = false;
    await openApp();
    return;
  }
  moved = false;
  if (info.currentX == null) return;
  await settle({ x: info.currentX, y: info.currentY });
}

onMounted(async () => {
  document.documentElement.classList.add("is-pet");
  try {
    const api = await import("@tauri-apps/api/window");
    const dpi = await import("@tauri-apps/api/dpi");
    win = api.getCurrentWindow();
    PhysicalPosition = dpi.PhysicalPosition;
    await settle();
  } catch {
    /* 浏览器里预览时没有窗口接口 */
  }
});

onUnmounted(() => {
  drag = null;
});
</script>

<template>
  <div
    ref="root"
    class="pet"
    :class="`pet--${side}`"
    @pointerenter="onEnter"
    @pointerleave="onLeave"
    @contextmenu.prevent="onContextMenu"
    @click.self="menuOpen = false"
  >
    <div
      class="pet-hit"
      role="button"
      title="单击打开，按住拖动"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <img class="pet-avatar" src="/icon.png" alt="智慧树答题" width="64" height="64" draggable="false" />
      <span class="pet-badge" aria-hidden="true" />
    </div>
    <div v-if="menuOpen" class="menu" @pointerdown.stop>
      <button type="button" @click="openApp">打开</button>
      <button type="button" @click="quitApp">退出</button>
    </div>
  </div>
</template>
