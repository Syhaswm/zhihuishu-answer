<script setup>
import { onMounted, onUnmounted, ref } from "vue";
import { petPlaceRect } from "./pet-snap";
import "./pet.css";

const side = ref("right");
const menuOpen = ref(false);
const tucked = ref(true);
const root = ref(null);
let win = null;
let PhysicalPosition = null;
let placeResult = null;
let pressing = false;
let drag = null;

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

async function readFrame() {
  const pos = await win.outerPosition();
  const size = await win.outerSize();
  const monitor = await win.currentMonitor();
  const area = monitor?.workArea;
  if (!area) return null;
  const scale = Number(monitor.scaleFactor) || window.devicePixelRatio || 1;
  return {
    pos: { x: pos.x, y: pos.y },
    size: { width: size.width, height: size.height },
    work: {
      x: area.position.x,
      y: area.position.y,
      width: area.size.width,
      height: area.size.height,
    },
    scale,
    peek: Math.round(36 * scale),
    threshold: Math.round(36 * scale),
  };
}

async function setPos(x, y) {
  if (!win || !PhysicalPosition) return;
  await win.setPosition(new PhysicalPosition(Math.round(x), Math.round(y)));
}

async function settle(pos) {
  const frame = await readFrame();
  if (!frame) return;
  const next = petPlaceRect({
    pos: pos || frame.pos,
    size: frame.size,
    work: frame.work,
    peek: frame.peek,
    threshold: frame.threshold,
  });
  side.value = next.side;
  tucked.value = next.tucked;
  placeResult = next;
  const hovering = root.value?.matches(":hover");
  const show = next.tucked && hovering && !pressing;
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

async function onPointerDown(event) {
  if (event.button !== 0 || !win) return;
  event.preventDefault();
  pressing = true;
  menuOpen.value = false;
  event.currentTarget.setPointerCapture(event.pointerId);
  const frame = await readFrame();
  if (!frame) {
    pressing = false;
    return;
  }
  drag = {
    screenX: event.screenX,
    screenY: event.screenY,
    x: frame.pos.x,
    y: frame.pos.y,
    scale: frame.scale,
    moved: false,
  };
  event.currentTarget.setPointerCapture(event.pointerId);
}

async function onPointerMove(event) {
  if (!drag) return;
  const dx = (event.screenX - drag.screenX) * drag.scale;
  const dy = (event.screenY - drag.screenY) * drag.scale;
  if (!drag.moved && Math.hypot(dx, dy) < 4 * drag.scale) return;
  drag.moved = true;
  const x = drag.x + dx;
  const y = drag.y + dy;
  drag.currentX = x;
  drag.currentY = y;
  await setPos(x, y);
}

async function onPointerUp() {
  const info = drag;
  drag = null;
  pressing = false;
  if (!info) return;
  if (!info.moved) {
    await openApp();
    return;
  }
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
    :class="[`pet--${side}`, { 'pet--tucked': tucked }]"
    @pointerenter="onEnter"
    @pointerleave="onLeave"
    @contextmenu.prevent="onContextMenu"
    @click.self="menuOpen = false"
  >
    <div
      class="pet-hit"
      role="button"
      title="按住拖动，单击打开智慧树答题"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <img class="pet-avatar" src="/icon.png" alt="智慧树答题" width="64" height="64" draggable="false" />
      <span class="pet-badge" aria-hidden="true" />
    </div>
    <div v-if="menuOpen" class="menu">
      <button type="button" @click="openApp">打开</button>
      <button type="button" @click="quitApp">退出</button>
    </div>
  </div>
</template>
