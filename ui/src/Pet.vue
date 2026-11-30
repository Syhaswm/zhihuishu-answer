<script setup>
import { onMounted, onUnmounted, ref } from "vue";
import { petPlaceRect } from "./pet-snap";
import "./pet.css";

const side = ref("right");
const menuOpen = ref(false);
const tucked = ref(false);
let stopMove = () => {};
let snapTimer = null;
let placing = 0;
let dragTimer = null;
let dragged = false;
let placeResult = null;

async function windowApi() {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  return getCurrentWindow();
}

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
  const win = await windowApi();
  const pos = await win.outerPosition();
  const size = await win.outerSize();
  const monitor = await win.currentMonitor();
  const area = monitor?.workArea;
  if (!area) return null;
    const scale = Number(monitor.scaleFactor) || 1;
  return {
    win,
    pos: { x: pos.x, y: pos.y },
    size: { width: size.width, height: size.height },
    work: {
      x: area.position.x,
      y: area.position.y,
      width: area.size.width,
      height: area.size.height,
    },
    peek: Math.round(36 * scale),
    threshold: Math.round(110 * scale),
  };
}

async function moveTo(x, y) {
  const frame = await readFrame();
  if (!frame) return;
  if (Math.abs(x - frame.pos.x) < 2 && Math.abs(y - frame.pos.y) < 2) return;
  placing += 1;
  try {
    const { PhysicalPosition } = await import("@tauri-apps/api/dpi");
    const startX = frame.pos.x;
    const startY = frame.pos.y;
    const steps = 7;
    for (let i = 1; i <= steps; i += 1) {
      const t = 1 - (1 - i / steps) ** 3;
      await frame.win.setPosition(
        new PhysicalPosition(Math.round(startX + (x - startX) * t), Math.round(startY + (y - startY) * t))
      );
    }
  } finally {
    setTimeout(() => {
      placing = Math.max(0, placing - 1);
    }, 80);
  }
}

async function placePet(preferShown) {
  const frame = await readFrame();
  if (!frame) return;
  const next = petPlaceRect({
    pos: frame.pos,
    size: frame.size,
    work: frame.work,
    peek: frame.peek,
    threshold: frame.threshold,
  });
  side.value = next.side;
  tucked.value = next.tucked;
  placeResult = next;
  const show = preferShown && next.tucked;
  await moveTo(show ? next.shownX : next.x, show ? next.shownY : next.y);
}

async function onEnter() {
  if (dragged || !placeResult?.tucked) return;
  await moveTo(placeResult.shownX, placeResult.shownY);
}

async function onLeave() {
  if (menuOpen.value || dragged || !placeResult?.tucked) return;
  await moveTo(placeResult.x, placeResult.y);
}

async function onContextMenu() {
  if (placeResult?.tucked) await moveTo(placeResult.shownX, placeResult.shownY);
  menuOpen.value = true;
}

function onHitClick() {
  if (dragged) {
    dragged = false;
    return;
  }
  openApp();
}

function onHitPointerDown(event) {
  if (event.button !== 0) return;
  const originX = event.screenX;
  const originY = event.screenY;
  const onMove = (ev) => {
    if (Math.hypot(ev.screenX - originX, ev.screenY - originY) < 5) return;
    window.removeEventListener("pointermove", onMove);
    dragged = true;
    menuOpen.value = false;
    windowApi()
      .then((win) => win.startDragging())
      .catch(() => {});
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener(
    "pointerup",
    () => {
      window.removeEventListener("pointermove", onMove);
      clearTimeout(dragTimer);
      dragTimer = setTimeout(() => {
        dragged = false;
      }, 400);
    },
    { once: true }
  );
}

onMounted(async () => {
  document.documentElement.classList.add("is-pet");
  try {
    const win = await windowApi();
    await placePet(false);
    stopMove = await win.onMoved(() => {
      if (placing || !dragged) return;
      clearTimeout(snapTimer);
      snapTimer = setTimeout(() => {
        placePet(false).catch(() => {});
      }, 160);
    });
  } catch {
    /* 浏览器里预览时没有窗口接口 */
  }
});

onUnmounted(() => {
  clearTimeout(snapTimer);
  clearTimeout(dragTimer);
  stopMove();
});
</script>

<template>
  <div
    class="pet"
    :class="[`pet--${side}`, { 'pet--tucked': tucked }]"
    @mouseenter="onEnter"
    @mouseleave="onLeave"
    @contextmenu.prevent="onContextMenu"
    @click.self="menuOpen = false"
  >
    <button
      class="pet-hit"
      type="button"
      title="打开智慧树答题，拖动可移动"
      @pointerdown="onHitPointerDown"
      @click="onHitClick"
    >
      <img class="pet-avatar" src="/icon.png" alt="智慧树答题" width="64" height="64" />
      <span class="pet-badge" aria-hidden="true" />
    </button>
    <div v-if="menuOpen" class="menu">
      <button type="button" @click="openApp">打开</button>
      <button type="button" @click="quitApp">退出</button>
    </div>
  </div>
</template>
