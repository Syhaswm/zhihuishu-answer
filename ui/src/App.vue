<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { BackTop, Banner, Button, Card, Checkbox, Input, Modal, Pagination, Select, Switch, Tag, TextArea, Toast } from "@kousum/semi-ui-vue";
import * as api from "./api";
import { applyAlwaysOnTop, applyDockLayout, applyWindowOpacity, DOCK_WIDTH_DEFAULT, runningInTauri, startEdgeSnap } from "./dock";
import { registerAnswerHotkeys, unregisterAnswerHotkeys, writeClipboard } from "./hotkey";

const url = ref("");
const apiKey = ref("");
const providerKeys = ref({});
const provider = ref("deepseek");
const modelName = ref("deepseek-flash");
const modelOptions = ref([]);
const loadingModels = ref(false);
const testingLink = ref(false);
const loadingUsage = ref(false);
const modelHint = ref("");
const connectHint = ref("");
const connectOk = ref(false);
const usageRows = ref([]);
const usageNote = ref("");
const usageConsole = ref("");
const usageSupported = ref(false);
const sessionUsageText = ref("");
const sessionCacheText = ref("");
const thinking = ref(false);
const baseUrl = ref("https://api.deepseek.com/chat/completions");
const providers = ref([
  { id: "deepseek", name: "DeepSeek", url: "https://api.deepseek.com/chat/completions", model: "deepseek-flash", needsKey: true, hint: "在 DeepSeek 开放平台创建的 Key" },
]);
const scroller = ref(null);
const loading = ref(false);
const loggingIn = ref(false);
const accountName = ref("");
const status = ref("先点登录账号，在弹出的窗口登录。之后获取答案会一直用这个账号。");
const error = ref("");
const batchFailKind = ref("");
const batchFailTitle = ref("");
const batchFailNext = ref("");
const papers = ref([]);
const saveAnswers = ref(true);
const resumeCheckpoint = ref(true);
const pendingRetryCount = ref(0);
const pendingRetryHint = ref("");
const answerFiles = ref([]);
const recentUrls = ref([]);
const questionQuery = ref("");
const exportingMarkdown = ref(false);
const showAllFiles = ref(false);
const selectedFiles = ref([]);
const confirmAll = ref(false);
const page = ref(1);
const paperAnchor = ref(null);
const helpOpen = ref(false);
const fullFetchConfirmOpen = ref(false);
const fullFetchConfirmItems = ref([]);
let fullFetchConfirmPending = null;
const tokenConfirmOpen = ref(false);
const tokenConfirmEstimate = ref(0);
const tokenConfirmLimit = ref(0);
let tokenConfirmPending = null;
const modelPresets = ref([]);
const presetName = ref("");
const tokenLimitWan = ref(2);
const monthUsage = ref(null);
const updateInfo = ref(null);
const updateCheckFailed = ref("");
const checkingUpdate = ref(false);
const downloadingUpdate = ref(false);
const appVersionText = ref("");
const selectedQuestionN = ref(null);
const selectedPartIndex = ref(0);
const hotkeyHint = "Ctrl+Shift+C";
let stopEdgeSnap = () => {};
const hotkeyNavHint = "Ctrl+Shift+↑/↓ 换题，←/→ 换空";
const keyPage = "https://platform.deepseek.com/api_keys";
const dockSide = ref("off");
const dockWidth = ref(DOCK_WIDTH_DEFAULT);
const dockOnTop = ref(true);
const petEnabled = ref(true);
const tauriChrome = ref(false);
const dockOpacity = ref(100);
const dockOpacityOptions = [
  { value: 100, label: "不透明" },
  { value: 95, label: "95%" },
  { value: 90, label: "90%" },
  { value: 85, label: "85%（最透）" },
];
const showDockSettings = ref(true);
const showDockUrlPanel = ref(true);
const dockShowAllQuestions = ref(false);
const answerShowReason = ref(false);
const answerFontSize = ref("medium");
const answerDisplayOptions = [
  { value: "answers", label: "仅答案" },
  { value: "reason", label: "含解析" },
];
const answerFontOptions = [
  { value: "small", label: "小" },
  { value: "medium", label: "中" },
  { value: "large", label: "大" },
];
const dockModeOptions = [
  { value: "off", label: "常规窗口" },
  { value: "left", label: "贴在屏幕左侧" },
  { value: "right", label: "贴在屏幕右侧" },
];

const currentPaper = computed(() => papers.value[page.value - 1] || null);
const currentProvider = computed(() => providers.value.find((item) => item.id === provider.value) || providers.value[0]);
function modelSupportsThinking(providerId, model) {
  const name = String(model || "").toLowerCase();
  if (providerId === "deepseek" || name.includes("deepseek")) return true;
  if (["thinking", "reason", "-r1", "qwq", "qwen3"].some((token) => name.includes(token))) return true;
  if (name.includes("glm-4.5") || name.includes("glm-4.6") || name.includes("glm-4.7") || name.includes("glm-5")) return true;
  return false;
}
const supportsThinking = computed(() => modelSupportsThinking(provider.value, modelName.value));
const providerOptions = computed(() => providers.value.map((item) => ({ value: item.id, label: item.name })));
const visibleFiles = computed(() =>
  showAllFiles.value ? answerFiles.value : answerFiles.value.slice(0, 3)
);
const isDocked = computed(() => dockSide.value === "left" || dockSide.value === "right");

const answerDisplayMode = computed(() => (answerShowReason.value ? "reason" : "answers"));
const monthUsageText = computed(() => formatMonthUsage(monthUsage.value));

const pageDisplayClasses = computed(() => ({
  "page--dock": isDocked.value,
  "page--answer-font-small": answerFontSize.value === "small",
  "page--answer-font-large": answerFontSize.value === "large",
}));

function showQuestionStem() {
  return !isDocked.value;
}

function richParts(text, images) {
  const list = Array.isArray(images) ? images : [];
  const raw = String(text || "");
  const parts = [];
  const pattern = /\[图(\d+)\]/g;
  let last = 0;
  for (const match of raw.matchAll(pattern)) {
    if (match.index > last) {
      parts.push({ type: "text", text: raw.slice(last, match.index) });
    }
    const url = list[Number(match[1]) - 1];
    if (url) {
      parts.push({ type: "image", url, label: match[0] });
    } else {
      parts.push({ type: "text", text: match[0] });
    }
    last = match.index + match[0].length;
  }
  if (last < raw.length) parts.push({ type: "text", text: raw.slice(last) });
  if (!parts.length) parts.push({ type: "text", text: raw });
  return parts;
}

function showQuestionOptions(question) {
  return !isDocked.value && question?.options?.length;
}

function showQuestionReason(question) {
  return answerShowReason.value && question?.reason;
}

const matchedQuestions = computed(() => {
  const paper = currentPaper.value;
  const list = paper?.questions || [];
  const query = questionQuery.value.trim().toLowerCase();
  if (!query) return list;
  return list.filter((item) => {
    const blob = [item.n, item.type, item.stem, item.answer, item.reason]
      .concat(item.options || [])
      .join("\n")
      .toLowerCase();
    return blob.includes(query);
  });
});

const dockQuestions = computed(() => matchedQuestions.value);

const dockQuestionIndex = computed(() => {
  const qs = dockQuestions.value;
  if (!qs.length) return -1;
  const idx = qs.findIndex((item) => item.n === selectedQuestionN.value);
  return idx >= 0 ? idx : 0;
});

const dockFocusedQuestion = computed(() => {
  const qs = dockQuestions.value;
  if (!qs.length) return null;
  const idx = Math.max(0, dockQuestionIndex.value);
  return qs[idx] || null;
});

const dockQuestionOptions = computed(() =>
  dockQuestions.value.map((item) => ({ value: item.n, label: `第 ${item.n} 题` }))
);

const dockFocusedParts = computed(() => {
  const question = dockFocusedQuestion.value;
  return question ? displayParts(question) : [];
});

const visibleQuestions = computed(() => {
  const paper = currentPaper.value;
  if (!paper?.questions?.length) return [];
  if (isDocked.value && !dockShowAllQuestions.value && dockFocusedQuestion.value) {
    return [dockFocusedQuestion.value];
  }
  return paper.questions;
});

function ensureDockSelection() {
  const qs = dockQuestions.value;
  if (!qs.length) return;
  if (selectedQuestionN.value == null || !qs.some((item) => item.n === selectedQuestionN.value)) {
    selectQuestion(qs[0], 0);
  }
}

function goPrevQuestion() {
  const qs = dockQuestions.value;
  const idx = dockQuestionIndex.value;
  if (idx <= 0) {
    Toast.info("已经是第一题");
    return;
  }
  selectQuestion(qs[idx - 1], 0);
}

function goNextQuestion() {
  const qs = dockQuestions.value;
  const idx = dockQuestionIndex.value;
  if (idx < 0 || idx >= qs.length - 1) {
    Toast.info("已经是最后一题");
    return;
  }
  selectQuestion(qs[idx + 1], 0);
}

function jumpDockQuestion(value) {
  const n = Number(value);
  const question = dockQuestions.value.find((item) => item.n === n);
  if (question) selectQuestion(question, 0);
}

function goPrevPart() {
  if (selectedPartIndex.value <= 0) {
    Toast.info("已经是第一空");
    return;
  }
  selectedPartIndex.value -= 1;
}

function goNextPart() {
  const len = dockFocusedParts.value.length;
  if (len <= 1 || selectedPartIndex.value >= len - 1) {
    Toast.info("已经是最后一空");
    return;
  }
  selectedPartIndex.value += 1;
}

const dialogWidth = computed(() => (isDocked.value ? "calc(100vw - 20px)" : 520));

watch(isDocked, (docked) => {
  document.documentElement.classList.toggle("is-docked", docked);
}, { immediate: true });

watch(dockQuestions, () => {
  ensureDockSelection();
});

watch(questionQuery, () => {
  const list = matchedQuestions.value;
  if (!list.length) return;
  if (!list.some((item) => item.n === selectedQuestionN.value)) {
    selectQuestion(list[0], 0);
  }
});

function showPage(next) {
  const total = papers.value.length;
  const value = Math.min(Math.max(Number(next) || 1, 1), total || 1);
  page.value = value;
  questionQuery.value = "";
  selectedQuestionN.value = null;
  selectedPartIndex.value = 0;
  ensureDockSelection();
  paperAnchor.value?.scrollIntoView({ block: "start" });
}

function selectQuestion(question, partIndex = 0) {
  if (!question) return;
  selectedQuestionN.value = question.n;
  selectedPartIndex.value = partIndex;
  nextTick(() => {
    document.querySelector(".q-card--selected")?.scrollIntoView({ block: "nearest" });
  });
}

function useRecent(item) {
  const target = String(item?.url || "").trim();
  if (!target) return;
  const lines = url.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.includes(target)) {
    Toast.info("这条地址已经在输入框里");
    return;
  }
  url.value = lines.length ? `${url.value.replace(/\s+$/, "")}\n${target}` : target;
  Toast.success("已加入作业地址");
}

async function exportCurrentMarkdown() {
  const paper = currentPaper.value;
  if (!paper?.questions?.length) return;
  exportingMarkdown.value = true;
  try {
    const data = await api.exportMarkdown(paper);
    if (!data.ok) throw new Error(data.error || "导出失败");
    if (Array.isArray(data.files)) answerFiles.value = data.files;
    Toast.success(`已写入答案文件夹：${data.file}`);
  } catch (err) {
    Toast.warning(err.message || "导出失败");
  } finally {
    exportingMarkdown.value = false;
  }
}

async function rememberPapers(list) {
  const items = (list || [])
    .filter((paper) => paper?.url)
    .map((paper) => ({
      url: paper.url,
      title: paper.ok ? paperTitle(paper) : paper.title || "",
    }));
  if (!items.length) return;
  try {
    const saved = await api.rememberRecent(items);
    if (Array.isArray(saved.recentUrls)) recentUrls.value = saved.recentUrls;
  } catch {
    /* 记不住最近地址不影响本次答案 */
  }
}

function isQuestionSelected(question) {
  return selectedQuestionN.value === question.n;
}

function hotkeyCopyPayload() {
  const paper = currentPaper.value;
  if (!paper?.ok || !paper.questions?.length) return null;
  let question = paper.questions.find((item) => item.n === selectedQuestionN.value);
  if (!question) question = paper.questions[0];
  if (!question) return null;
  const parts = displayParts(question);
  if (question.options?.length) {
    const text = answerParts(question).join("、") || String(question.answer || "");
    return { text, hint: `第 ${question.n} 题` };
  }
  const index = Math.min(Math.max(selectedPartIndex.value, 0), parts.length - 1);
  const part = parts[index] || parts[0];
  const label = part?.label ? String(part.label).trim() : "";
  return {
    text: part?.text || "",
    hint: label ? `第 ${question.n} 题 ${label}` : `第 ${question.n} 题`,
  };
}

async function copyHotkeyAnswer() {
  const payload = hotkeyCopyPayload();
  if (!payload) {
    Toast.warning("还没有可复制的答案，请先获取答案。");
    return;
  }
  const text = String(payload.text || "").trim();
  if (!text) {
    Toast.warning("当前选中没有答案，请换一题或换一空。");
    return;
  }
  const ok = await writeClipboard(text);
  if (ok) {
    Toast.success(`已复制（${payload.hint}）`);
  } else {
    error.value = "复制失败，请手动选择这段答案";
  }
}

function answerParts(question) {
  return String(question.answer || "")
    .split("、")
    .map((item) => item.trim())
    .filter(Boolean);
}

function isHit(question, option) {
  return answerParts(question).includes(option);
}

function scrollTarget() {
  return scroller.value || window;
}

async function loadSettings() {
  let data = null;
  try {
    await api.waitForApi();
    data = await api.loadSettings();
  } catch (err) {
    status.value = "答题服务还没启动，请稍等再打开一次。";
    return;
  }
  if (Array.isArray(data.providers) && data.providers.length) providers.value = data.providers;
  provider.value = data.provider || "deepseek";
  providerKeys.value = data.keys && typeof data.keys === "object" ? { ...data.keys } : {};
  if (data.apiKey && !providerKeys.value[provider.value]) {
    providerKeys.value[provider.value] = data.apiKey;
  }
  apiKey.value = providerKeys.value[provider.value] || "";
  const savedModel = data.model || "";
  modelName.value =
    !savedModel || savedModel === "deepseek-chat" ? currentProvider.value?.model || "deepseek-flash" : savedModel;
  baseUrl.value = data.baseUrl || currentProvider.value?.url || "";
  thinking.value = !!data.thinking;
  accountName.value = data.name || "";
  saveAnswers.value = data.saveAnswers !== false;
  answerFiles.value = data.files || [];
  recentUrls.value = Array.isArray(data.recentUrls) ? data.recentUrls : [];
  modelPresets.value = Array.isArray(data.modelPresets) ? data.modelPresets : [];
  tokenLimitWan.value = Number.isFinite(Number(data.tokenLimitWan)) ? Number(data.tokenLimitWan) : 2;
  monthUsage.value = data.monthUsage || null;
  if (data.expired) {
    status.value = "登录已过期。请点「切换账号」重新登录。";
  }
  dockSide.value = data.dockSide || "off";
  dockWidth.value = data.dockWidth || DOCK_WIDTH_DEFAULT;
  dockOnTop.value = data.dockOnTop !== false;
  petEnabled.value = data.petEnabled !== false;
  dockOpacity.value = normalizeDockOpacity(data.dockOpacity);
  answerShowReason.value = data.answerShowReason === true;
  const font = String(data.answerFontSize || "medium").toLowerCase();
  answerFontSize.value = font === "small" || font === "large" ? font : "medium";
  showDockSettings.value = !isDocked.value;
  showDockUrlPanel.value = true;
  if (isDocked.value) {
    try {
      await applyDockLayout(dockSide.value, dockWidth.value, dockOnTop.value, dockOpacity.value);
    } catch (err) {
      Toast.warning(err.message || "贴边模式没能应用，请再选一次。");
    }
  } else {
    try {
      await applyAlwaysOnTop(dockOnTop.value);
    } catch (err) {
      Toast.warning(err.message || "置顶设置失败");
    }
  }
}

function normalizeDockOpacity(value) {
  const n = Number(value) || 100;
  if (n >= 100) return 100;
  if (n >= 95) return 95;
  if (n >= 90) return 90;
  return 85;
}

async function changeDockSide(value) {
  const next = value || "off";
  if (next === dockSide.value) return;
  dockSide.value = next;
  showDockSettings.value = next === "off";
  if (next !== "off") {
    showDockUrlPanel.value = true;
  }
  try {
    await api.setDockPref(next, dockWidth.value, dockOnTop.value, dockOpacity.value);
    await applyDockLayout(next, dockWidth.value, dockOnTop.value, dockOpacity.value);
    if (next === "off") {
      Toast.success("已恢复常规窗口");
    } else {
      ensureDockSelection();
      Toast.success(next === "left" ? "已贴在屏幕左侧" : "已贴在屏幕右侧");
    }
  } catch (err) {
    Toast.warning(err.message || "切换窗口模式失败");
  }
}

async function changeDockOnTop(event) {
  dockOnTop.value = isChecked(event);
  try {
    await api.setDockPref(dockSide.value, dockWidth.value, dockOnTop.value, dockOpacity.value);
    if (isDocked.value) {
      await applyDockLayout(dockSide.value, dockWidth.value, dockOnTop.value, dockOpacity.value);
    } else {
      await applyAlwaysOnTop(dockOnTop.value);
    }
  } catch (err) {
    Toast.warning(err.message || "置顶设置失败");
  }
}

async function toggleTitlebarPin() {
  await changeDockOnTop({ target: { checked: !dockOnTop.value } });
}

async function windowMinimize() {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().minimize();
}

async function windowToggleMaximize() {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const win = getCurrentWindow();
  if (await win.isMaximized()) {
    await win.unmaximize();
  } else {
    await win.maximize();
  }
}

async function setPetWindow(visible) {
  if (!(await runningInTauri())) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("set_pet_visible", { visible });
}

async function changePetEnabled(event) {
  const enabled = isChecked(event);
  petEnabled.value = enabled;
  try {
    await api.setPetEnabled(enabled);
    await setPetWindow(enabled);
    Toast.success(enabled ? "边缘宠物已显示" : "边缘宠物已隐藏");
  } catch (err) {
    Toast.warning(err.message || "宠物设置失败");
  }
}

async function windowClose() {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const win = getCurrentWindow();
  if (petEnabled.value && (await runningInTauri())) {
    await win.hide();
    return;
  }
  await win.close();
}

async function changeDockOpacity(value) {
  dockOpacity.value = normalizeDockOpacity(value);
  try {
    await api.setDockPref(dockSide.value, dockWidth.value, dockOnTop.value, dockOpacity.value);
    if (isDocked.value) {
      await applyWindowOpacity(dockOpacity.value);
    }
  } catch (err) {
    Toast.warning(err.message || "透明度设置失败");
  }
}

async function changeAnswerDisplay(value) {
  answerShowReason.value = value === "reason";
  try {
    await api.setDisplayPref(answerShowReason.value, answerFontSize.value);
  } catch (err) {
    Toast.warning(err.message || "显示设置保存失败");
  }
}

async function changeAnswerFontSize(value) {
  const next = value === "small" || value === "large" ? value : "medium";
  answerFontSize.value = next;
  try {
    await api.setDisplayPref(answerShowReason.value, next);
  } catch (err) {
    Toast.warning(err.message || "字号设置保存失败");
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function login() {
  error.value = "";
  loggingIn.value = true;
  status.value = "请在弹出的窗口登录，成功后会自动保存。";
  try {
    await api.beginLogin(Boolean(accountName.value));
    let resp = { pending: true };
    for (let attempt = 0; attempt < 240 && resp.pending; attempt += 1) {
      await wait(500);
      resp = await api.loginStatus();
    }
    if (resp.pending) throw new Error("登录窗口等待超时。需要登录时再点一次。");
    if (!resp.ok) throw new Error(resp.error || "没有保存登录");
    accountName.value = resp.name || "已登录";
    status.value = "已保存登录：" + accountName.value + "。现在可以获取答案。";
    Toast.success("登录已保存");
  } catch (err) {
    const message = err.message || String(err);
    error.value = message;
    status.value = message;
    try {
      const data = await api.loadSettings();
      accountName.value = data.name || "";
    } catch (ignore) {
      /* 账号显示保持原样 */
    }
  } finally {
    loggingIn.value = false;
  }
}

function applyPreset(item) {
  if (!item) return;
  chooseProvider(item.provider);
  modelName.value = item.model || modelName.value;
  if (item.baseUrl) baseUrl.value = item.baseUrl;
  thinking.value = !!item.thinking && modelSupportsThinking(item.provider, item.model);
  Toast.success(`已切换到「${item.name}」`);
}

async function saveCurrentPreset() {
  const name = String(presetName.value || "").trim();
  if (!name) {
    Toast.warning("请先填写预设名称。");
    return;
  }
  try {
    const data = await api.saveModelPreset(
      name,
      provider.value,
      modelName.value,
      baseUrl.value,
      thinking.value && supportsThinking.value
    );
    if (!data.ok) throw new Error(data.error || "保存预设失败");
    modelPresets.value = data.modelPresets || modelPresets.value;
    presetName.value = "";
    Toast.success(`已保存预设「${name}」`);
  } catch (err) {
    Toast.warning(err.message || "保存预设失败");
  }
}

async function removePreset(item) {
  if (!item || item.builtin) return;
  try {
    const data = await api.deleteModelPreset(item.id);
    if (!data.ok) throw new Error(data.error || "删除预设失败");
    modelPresets.value = data.modelPresets || [];
  } catch (err) {
    Toast.warning(err.message || "删除预设失败");
  }
}

async function changeTokenLimit(value) {
  const number = Number(String(value ?? "").trim());
  const next = Number.isFinite(number) ? Math.min(100, Math.max(0, number)) : 0;
  tokenLimitWan.value = next;
  try {
    const data = await api.setTokenLimit(next);
    if (data && Number.isFinite(Number(data.tokenLimitWan))) {
      tokenLimitWan.value = Number(data.tokenLimitWan);
    }
  } catch (err) {
    Toast.warning(err.message || "上限保存失败");
  }
}

function chooseProvider(value) {
  providerKeys.value = { ...providerKeys.value, [provider.value]: apiKey.value };
  provider.value = value;
  modelOptions.value = [];
  modelHint.value = "";
  connectHint.value = "";
  usageRows.value = [];
  usageNote.value = "";
  usageConsole.value = "";
  usageSupported.value = false;
  apiKey.value = providerKeys.value[value] || "";
  const found = providers.value.find((item) => item.id === value);
  if (!found) return;
  modelName.value = found.model || "";
  baseUrl.value = found.url || "";
}

async function fetchModels() {
  error.value = "";
  modelHint.value = "";
  const found = currentProvider.value;
  if (found && found.needsKey && !String(apiKey.value || "").trim()) {
    modelHint.value = `请先填写${found.name}的 API Key，再获取模型列表。`;
    Toast.warning(modelHint.value);
    return;
  }
  loadingModels.value = true;
  try {
    const data = await api.listModels(provider.value, baseUrl.value, apiKey.value);
    if (!data.ok) throw new Error(data.error || "没有获取到模型");
    modelOptions.value = data.models || [];
    if (!modelName.value && modelOptions.value.length) modelName.value = modelOptions.value[0];
    Toast.success(`已获取 ${modelOptions.value.length} 个模型`);
  } catch (err) {
    modelOptions.value = [];
    const message = err.message || String(err);
    modelHint.value = message;
    error.value = message;
    Toast.warning(message);
  } finally {
    loadingModels.value = false;
  }
}

async function openUsageConsole() {
  if (!usageConsole.value) return;
  try {
    await api.openUrl(usageConsole.value);
  } catch (err) {
    window.open(usageConsole.value, "_blank");
  }
}

async function fetchUsage() {
  usageRows.value = [];
  usageNote.value = "";
  usageConsole.value = "";
  usageSupported.value = false;
  const found = currentProvider.value;
  if (found && found.needsKey && !String(apiKey.value || "").trim()) {
    usageNote.value = `请先填写${found.name}的 API Key，再查询用量。`;
    Toast.warning(usageNote.value);
    return;
  }
  loadingUsage.value = true;
  try {
    const data = await api.queryUsage(provider.value, baseUrl.value, apiKey.value);
    if (!data.ok) throw new Error(data.error || "查询失败");
    usageRows.value = data.rows || [];
    usageNote.value = data.note || "";
    usageConsole.value = data.consoleUrl || "";
    usageSupported.value = !!data.supported;
    if (data.supported && usageRows.value.length) {
      Toast.success("用量已更新");
    } else if (usageNote.value) {
      Toast.info(usageNote.value);
    }
  } catch (err) {
    usageNote.value = err.message || String(err);
    Toast.warning(usageNote.value);
  } finally {
    loadingUsage.value = false;
  }
}

async function testConnection() {
  connectHint.value = "";
  const found = currentProvider.value;
  if (!String(modelName.value || "").trim()) {
    connectOk.value = false;
    connectHint.value = "请先填写模型名称，再测试连接。";
    Toast.warning(connectHint.value);
    return;
  }
  if (found && found.needsKey && !String(apiKey.value || "").trim()) {
    connectOk.value = false;
    connectHint.value = `请先填写${found.name}的 API Key，再测试连接。`;
    Toast.warning(connectHint.value);
    return;
  }
  testingLink.value = true;
  try {
    const data = await api.testModel(provider.value, baseUrl.value, apiKey.value, modelName.value);
    if (!data.ok) throw new Error(data.error || "连接失败");
    connectOk.value = true;
    connectHint.value = `${data.name || found?.name || "模型"} 已连通，可以使用 ${data.model}。`;
    Toast.success("连接成功");
  } catch (err) {
    connectOk.value = false;
    connectHint.value = err.message || String(err);
    Toast.warning(connectHint.value);
  } finally {
    testingLink.value = false;
  }
}

async function downloadUpdate() {
  const info = updateInfo.value;
  if (!info?.url) return;
  if (!(await runningInTauri())) {
    Toast.warning("请在桌面版里使用「下载更新」。");
    return;
  }
  downloadingUpdate.value = true;
  status.value = "正在下载并覆盖安装到当前目录，完成后软件会自动关闭并重新打开…";
  try {
    const resp = await api.installUpdate(info.url, info.latest);
    if (!resp.ok) throw new Error(resp.error || "更新失败");
    Toast.success("已开始覆盖安装，软件即将关闭并自动重新打开。");
    updateInfo.value = null;
  } catch (err) {
    error.value = err.message || String(err);
    Toast.warning(error.value);
  } finally {
    downloadingUpdate.value = false;
  }
}

function applyUpdateCheck(info) {
  if (!info) return;
  if (info.update) {
    updateInfo.value = info;
    updateCheckFailed.value = "";
    return;
  }
  updateInfo.value = null;
  if (info.checkOk === false && info.checkMessage) {
    updateCheckFailed.value = info.checkMessage;
  } else {
    updateCheckFailed.value = "";
  }
}

async function runUpdateCheck(options = {}) {
  const toast = options.toast === true;
  const clearFailed = options.clearFailed !== false;
  if (checkingUpdate.value) return;
  checkingUpdate.value = true;
  if (clearFailed) updateCheckFailed.value = "";
  try {
    if (!appVersionText.value) {
      appVersionText.value = await api.appVersion();
    }
    const info = await api.checkUpdate(appVersionText.value);
    applyUpdateCheck(info);
    if (toast) {
      if (info && info.update) {
        Toast.success(`发现新版本 ${info.latest}`);
      } else if (info && info.checkOk === false) {
        Toast.warning(info.checkMessage || "检查更新失败");
      } else {
        Toast.success(`当前已是最新版本（v${appVersionText.value}）`);
      }
    }
  } catch (err) {
    updateCheckFailed.value = "检查更新失败，请确认本机答题服务正常。";
    if (toast) Toast.warning(updateCheckFailed.value);
  } finally {
    checkingUpdate.value = false;
  }
}

function manualUpdateCheck() {
  runUpdateCheck({ toast: true, clearFailed: true });
}

function retryUpdateCheck() {
  runUpdateCheck({ toast: true, clearFailed: true });
}

onMounted(async () => {
  tauriChrome.value = await runningInTauri();
  registerAnswerHotkeys({
    copy: () => copyHotkeyAnswer(),
    prevQuestion: () => goPrevQuestion(),
    nextQuestion: () => goNextQuestion(),
    prevPart: () => goPrevPart(),
    nextPart: () => goNextPart(),
  }).catch(() => {});
  refreshCheckpointPending();
  try {
    appVersionText.value = (await api.appVersion()) || "";
  } catch {
    appVersionText.value = "";
  }
  await loadSettings();
  if (tauriChrome.value) {
    setPetWindow(petEnabled.value).catch(() => {});
  }
  if (tauriChrome.value) {
    try {
      stopEdgeSnap = await startEdgeSnap({
        current: async () => ({ docked: isDocked.value, dockSide: dockSide.value }),
        apply: (side) => changeDockSide(side),
      });
    } catch {
      stopEdgeSnap = () => {};
    }
  }
  if (appVersionText.value) {
    await runUpdateCheck({ toast: false, clearFailed: true });
  }
});

onUnmounted(() => {
  document.documentElement.classList.remove("is-docked");
  stopEdgeSnap();
  unregisterAnswerHotkeys().catch(() => {});
});

function displayParts(question) {
  if (Array.isArray(question.parts) && question.parts.length) {
    return question.parts;
  }
  return [{ label: "", text: question.answer || "" }];
}

async function copyText(value) {
  const text = String(value || "").trim();
  if (!text) {
    Toast.warning("这一空没有答案");
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    Toast.success("已复制");
  } catch (err) {
    error.value = "复制失败，请手动选择这段答案";
  }
}

async function openKeyPage() {
  try {
    await api.openUrl(keyPage);
  } catch (err) {
    window.open(keyPage, "_blank");
  }
}

function isChecked(event) {
  if (typeof event === "boolean") return event;
  return !!(event && event.target && event.target.checked);
}

function toggleFile(name, event) {
  const checked = isChecked(event);
  if (checked) {
    if (!selectedFiles.value.includes(name)) {
      selectedFiles.value = [...selectedFiles.value, name];
    }
    return;
  }
  selectedFiles.value = selectedFiles.value.filter((item) => item !== name);
}

async function changeSave(event) {
  const enabled = isChecked(event);
  saveAnswers.value = enabled;
  confirmAll.value = false;
  const data = await api.setSaveAnswers(enabled);
  saveAnswers.value = data.saveAnswers !== false;
  answerFiles.value = data.files || [];
  Toast.success(saveAnswers.value ? "之后会写入答案文件夹" : "之后不再写入答案文件");
}

async function refreshFiles() {
  const data = await api.listAnswers();
  answerFiles.value = data.files || [];
  selectedFiles.value = selectedFiles.value.filter((name) =>
    answerFiles.value.some((file) => file.name === name)
  );
}

async function removeSelected() {
  if (!selectedFiles.value.length) {
    Toast.warning("先勾选要删除的文件");
    return;
  }
  const data = await api.deleteAnswers([...selectedFiles.value]);
  answerFiles.value = data.files || [];
  selectedFiles.value = [];
  confirmAll.value = false;
  Toast.success("已删除选中的答案文件");
}

async function removeAll() {
  if (!confirmAll.value) {
    confirmAll.value = true;
    return;
  }
  const data = await api.deleteAllAnswers();
  answerFiles.value = data.files || [];
  selectedFiles.value = [];
  confirmAll.value = false;
  Toast.success("已删除答案文件夹");
}

function formatMonthUsage(usage) {
  if (!usage) return "";
  const total = Number(usage.total_tokens) || 0;
  const requests = Number(usage.requests) || 0;
  if (!total && !requests) return `${usage.month || "本月"} 本机还没有累计用量。`;
  const prompt = Number(usage.prompt_tokens) || 0;
  const completion = Number(usage.completion_tokens) || 0;
  return `本机 ${usage.month || ""} 累计：输入 ${prompt} · 输出 ${completion} · 合计 ${total} tokens，${requests} 次请求`;
}

function paperTitle(paper) {
  if (!paper.ok) return paper.title || "这份作业没有取到";
  return paper.course ? `${paper.course} · ${paper.title}` : paper.title || "作业";
}

function failBannerType(kind) {
  if (kind === "rate_limit" || kind === "partial") return "warning";
  return "danger";
}

function paperFailText(paper) {
  if (!paper) return "";
  if (paper.failTitle && paper.error && paper.error !== paper.failTitle) {
    return `${paper.failTitle}：${paper.error}`;
  }
  return paper.failTitle || paper.checkpointHint || paper.error || "";
}

async function refreshCheckpointPending() {
  if (!url.value.trim()) {
    pendingRetryCount.value = 0;
    pendingRetryHint.value = "";
    return;
  }
  try {
    const data = await api.fetchCheckpointPending(
      url.value,
      provider.value,
      modelName.value,
      baseUrl.value,
      thinking.value && supportsThinking.value
    );
    pendingRetryCount.value = data.count || 0;
    const items = data.items || [];
    if (!items.length) {
      pendingRetryHint.value = "";
      return;
    }
    if (items.length === 1) {
      const item = items[0];
      pendingRetryHint.value = `1 份未答全（${item.answered}/${item.total} 题${item.failedGroups ? `，${item.failedGroups} 组失败` : ""}）`;
    } else {
      pendingRetryHint.value = `${items.length} 份未答全，可只重试失败部分`;
    }
  } catch {
    pendingRetryCount.value = 0;
    pendingRetryHint.value = "";
  }
}

async function clearCheckpoint() {
  try {
    await api.clearSolveCheckpoint(url.value);
    Toast.success(url.value.trim() ? "已清除地址框里作业的断点和题干缓存。" : "已清除本机全部断点和题干缓存。");
    await refreshCheckpointPending();
  } catch (err) {
    Toast.warning(err.message || "清除断点失败");
  }
}

function resolveTokenConfirm(ok) {
  tokenConfirmOpen.value = false;
  const done = tokenConfirmPending;
  tokenConfirmPending = null;
  if (done) done(!!ok);
}

function askTokenConfirm(info) {
  tokenConfirmEstimate.value = Number(info?.tokenEstimate) || 0;
  tokenConfirmLimit.value = Number(info?.tokenLimit) || 0;
  return new Promise((resolve) => {
    tokenConfirmOpen.value = true;
    tokenConfirmPending = resolve;
  });
}

function formatWan(tokens) {
  const wan = (Number(tokens) || 0) / 10000;
  return wan >= 10 ? wan.toFixed(1) : wan.toFixed(2);
}

function resolveFullFetchConfirm(ok) {
  fullFetchConfirmOpen.value = false;
  const done = fullFetchConfirmPending;
  fullFetchConfirmPending = null;
  if (done) done(!!ok);
}

function askFullFetchConfirm(items) {
  return new Promise((resolve) => {
    fullFetchConfirmItems.value = items || [];
    fullFetchConfirmOpen.value = true;
    fullFetchConfirmPending = resolve;
  });
}

async function runSolve(retryFailedOnly = false) {
  error.value = "";
  batchFailKind.value = "";
  batchFailTitle.value = "";
  batchFailNext.value = "";
  papers.value = [];
  sessionUsageText.value = "";
  sessionCacheText.value = "";
  if (!url.value.trim()) {
    error.value = "请输入作业页地址，每行一个。";
    return;
  }
  if (retryFailedOnly) {
    await refreshCheckpointPending();
    if (!pendingRetryCount.value) {
      Toast.warning("当前没有需要续答的作业。");
      return;
    }
    resumeCheckpoint.value = true;
  } else {
    try {
      const check = await api.fetchFullFetchConfirm(
        url.value,
        provider.value,
        modelName.value,
        baseUrl.value,
        thinking.value && supportsThinking.value,
        resumeCheckpoint.value,
        false
      );
      if (check.needConfirm && check.items && check.items.length) {
        const ok = await askFullFetchConfirm(check.items);
        if (!ok) return;
      }
    } catch {
      /* 检查失败不阻断获取 */
    }
  }
  loading.value = true;
  status.value = retryFailedOnly ? "正在仅重试未答全的作业…" : "正在同时获取每一份作业…";
  let tokenLimitConfirmed = false;
  try {
    let resp = null;
    for (let pass = 0; pass < 2; pass += 1) {
      resp = await api.solveBatch(
        url.value,
        apiKey.value,
        provider.value,
        modelName.value,
        baseUrl.value,
        thinking.value && supportsThinking.value,
        (message) => {
          status.value = message;
        },
        resumeCheckpoint.value,
        retryFailedOnly,
        tokenLimitConfirmed
      );
      if (!resp) throw new Error("没有返回结果");
      if (resp.needTokenConfirm && !tokenLimitConfirmed) {
        loading.value = false;
        const ok = await askTokenConfirm(resp);
        if (!ok) {
          status.value = "已取消本次获取。预估用量超过上限，没有请求模型。";
          return;
        }
        tokenLimitConfirmed = true;
        loading.value = true;
        status.value = "已确认继续，正在获取答案…";
        continue;
      }
      break;
    }
    papers.value = resp.papers || [];
    await rememberPapers(papers.value);
    page.value = 1;
    questionQuery.value = "";
    selectedQuestionN.value = null;
    selectedPartIndex.value = 0;
    ensureDockSelection();
    sessionUsageText.value = resp.usageText || "";
    if (resp.monthUsage) monthUsage.value = resp.monthUsage;
    sessionCacheText.value = resp.cacheHint || "";
    status.value = resp.summary || "";
    if (resp.cacheHint && !resp.changedQuestions && resp.reusedQuestions) {
      Toast.success(resp.cacheHint);
    }
    batchFailKind.value = resp.failKind || "";
    batchFailTitle.value = resp.failTitle || "";
    batchFailNext.value = resp.failNext || "";
    await refreshFiles();
    await refreshCheckpointPending();
    if (!resp.ok && !papers.value.length) {
      error.value = resp.failTitle
        ? `${resp.failTitle}：${resp.error || "没有返回结果"}`
        : resp.error || "没有返回结果";
    }
  } catch (err) {
    error.value = err.message || String(err);
  } finally {
    loading.value = false;
  }
}

async function start() {
  await runSolve(false);
}

async function startRetryFailed() {
  await runSolve(true);
}

watch([url, provider, modelName, baseUrl, thinking], () => {
  refreshCheckpointPending();
});
</script>

<template>
  <div ref="scroller" class="page" :class="pageDisplayClasses">
    <div v-if="tauriChrome" class="titlebar">
      <div class="titlebar-drag" data-tauri-drag-region>
        <img class="titlebar-icon" src="/icon.png" alt="" />
        <span class="titlebar-text">智慧树答题</span>
      </div>
      <div class="titlebar-actions">
        <button
          type="button"
          class="titlebar-btn titlebar-btn--pin"
          :class="{ 'is-active': dockOnTop }"
          title="窗口总在最前"
          aria-label="窗口总在最前"
          @click="toggleTitlebarPin"
        >
          <svg class="titlebar-pin-icon" viewBox="0 0 16 16" aria-hidden="true">
            <path
              fill="currentColor"
              d="M9.5 1.5a1.5 1.5 0 0 0-3 0v4.09L4.03 7.47a.75.75 0 0 0-.53.64l-.25 2.5a.75.75 0 0 0 .92.81L6 10.56V14.25a.75.75 0 0 0 1.5 0v-3.69l1.83.45a.75.75 0 0 0 .92-.81l-.25-2.5a.75.75 0 0 0-.53-.64L9.5 5.59V1.5Z"
            />
          </svg>
        </button>
        <button type="button" class="titlebar-btn" title="最小化" @click="windowMinimize">—</button>
        <button type="button" class="titlebar-btn" title="最大化" @click="windowToggleMaximize">□</button>
        <button
          type="button"
          class="titlebar-btn titlebar-btn--close"
          :title="petEnabled ? '收起到宠物' : '关闭'"
          @click="windowClose"
        >
          ×
        </button>
      </div>
    </div>
    <div class="shell">
      <header class="brand" :class="{ 'brand--dock': isDocked }">
        <img class="logo" src="/icon.png" alt="" />
        <div class="brand-copy">
          <div class="brand-title-row">
            <h1>智慧树答题</h1>
            <span v-if="appVersionText" class="app-version">v{{ appVersionText }}</span>
          </div>
          <p v-if="!isDocked">多份作业一次只显示一份，用分页切换。是否保存答案文件可以自己选。</p>
          <p v-else class="dock-tagline">贴边模式：{{ hotkeyNavHint }}；{{ hotkeyHint }} 复制当前答案。浏览器可保持焦点。</p>
        </div>
        <div class="brand-actions">
          <Button v-if="isDocked" size="small" @click="showDockUrlPanel = !showDockUrlPanel">
            {{ showDockUrlPanel ? "收起地址" : "作业地址" }}
          </Button>
          <Button v-if="isDocked" size="small" @click="showDockSettings = !showDockSettings">
            {{ showDockSettings ? "收起设置" : "设置" }}
          </Button>
          <Button size="small" :loading="checkingUpdate" @click="manualUpdateCheck">更新</Button>
          <Button size="small" @click="helpOpen = true">帮助</Button>
        </div>
      </header>

      <div v-if="updateInfo" class="update-bar">
        <span>发现新版本 {{ updateInfo.latest }}，当前是 {{ updateInfo.current }}。</span>
        <Button size="small" theme="solid" type="primary" :loading="downloadingUpdate" @click="downloadUpdate">
          立即更新
        </Button>
        <Button size="small" @click="updateInfo = null">关闭</Button>
      </div>
      <div v-if="updateCheckFailed" class="update-bar update-bar--warn">
        <span>{{ updateCheckFailed }}</span>
        <Button size="small" :loading="checkingUpdate" @click="retryUpdateCheck">重试</Button>
        <Button size="small" @click="updateCheckFailed = ''">关闭</Button>
      </div>

      <Card
        v-show="!isDocked || showDockSettings"
        class="form-card dock-card"
        :bodyStyle="{ padding: isDocked ? '12px 12px 10px' : '18px 18px 14px' }"
      >
        <div class="field">
          <div class="field-label">贴边做题</div>
          <Select
            :value="dockSide"
            :optionList="dockModeOptions"
            style="width: 100%"
            @change="changeDockSide"
          />
          <div class="save-hint">
            贴在左或右侧并可选置顶，方便浏览器做题时对照答案。把窗口拖到屏幕左或右边缘松开，也会自动变成贴边；再拖离边缘就恢复。下拉选项仍然可用。获取答案后第一题已选中，用
            {{ hotkeyNavHint }}，{{ hotkeyHint }} 复制。不必再点软件窗口。
          </div>
        </div>
        <div class="save-row">
          <div>
            <div class="field-label">边缘宠物</div>
            <div class="save-hint">挂在屏幕边缘。点它打开主窗口；关掉主窗口后它还在。在宠物上右键可以退出。</div>
          </div>
          <Switch :checked="petEnabled" @change="changePetEnabled" />
        </div>
        <div v-if="isDocked" class="save-row dock-top-row">
          <div>
            <div class="field-label">窗口置顶</div>
            <div class="save-hint">关闭后仍贴边，但可能被其他窗口挡住。</div>
          </div>
          <Switch :checked="dockOnTop" @change="changeDockOnTop" />
        </div>
        <div v-if="isDocked" class="field display-field">
          <div class="field-label">窗口透明度</div>
          <Select
            :value="dockOpacity"
            :optionList="dockOpacityOptions"
            style="width: 100%"
            @change="changeDockOpacity"
          />
          <div class="save-hint">略透明可看到背后页面，文字可能更难辨认。恢复常规窗口会自动回到不透明。</div>
        </div>
        <div class="field display-field">
          <div class="field-label">答案显示</div>
          <Select
            :value="answerDisplayMode"
            :optionList="answerDisplayOptions"
            style="width: 100%"
            @change="changeAnswerDisplay"
          />
          <div class="save-hint">
            仅答案：常规窗口仍显示题干；贴边时只保留题号与答案行。含解析：在答案下方显示模型给出的说明。
          </div>
        </div>
        <div class="field display-field">
          <div class="field-label">答案字号</div>
          <Select
            :value="answerFontSize"
            :optionList="answerFontOptions"
            style="width: 100%"
            @change="changeAnswerFontSize"
          />
        </div>
      </Card>

      <Card
        v-if="isDocked && showDockUrlPanel"
        class="form-card dock-url-card"
        :bodyStyle="{ padding: '12px 14px 10px' }"
      >
        <div v-if="isDocked" class="field dock-side-field">
          <div class="field-label">贴边 / 窗口</div>
          <Select
            :value="dockSide"
            :optionList="dockModeOptions"
            style="width: 100%"
            @change="changeDockSide"
          />
        </div>
        <div class="field dock-url-field">
          <div class="field-label">作业页地址</div>
          <TextArea
            :value="url"
            :rows="3"
            placeholder="每行一个作业页地址，粘贴后点「获取答案」。"
            @change="(value) => (url = value)"
          />
          <div v-if="recentUrls.length" class="recent-urls">
            <div class="field-label">最近作业</div>
            <button
              v-for="item in recentUrls"
              :key="item.url"
              type="button"
              class="recent-url"
              :title="item.url"
              @click="useRecent(item)"
            >
              {{ item.title || item.url }}
            </button>
          </div>
        </div>
        <div class="account dock-url-account">
          {{ accountName ? "当前账号：" + accountName : "当前账号：未登录" }}
        </div>
        <div class="actions dock-url-actions">
          <Button theme="solid" type="primary" size="small" :loading="loggingIn" @click="login">
            {{ accountName ? "切换账号" : "登录" }}
          </Button>
          <Button theme="solid" type="primary" size="small" :loading="loading" :disabled="loggingIn" @click="start">
            获取答案
          </Button>
          <Button
            size="small"
            :loading="loading"
            :disabled="loggingIn || !pendingRetryCount"
            @click="startRetryFailed"
          >
            重试失败
          </Button>
        </div>
        <div v-if="status" class="status dock-url-status">{{ status }}</div>
      </Card>

      <Card v-show="!isDocked || showDockSettings" class="form-card" :bodyStyle="{ padding: '18px 18px 14px' }">
        <div v-if="!isDocked" class="field">
          <div class="field-label">作业页地址</div>
          <TextArea
            :value="url"
            :rows="5"
            placeholder="每行粘贴一个作业做题页地址。普通作业、考试页和 AI 教学中心答题页都可以。"
            @change="(value) => (url = value)"
          />
          <div v-if="recentUrls.length" class="recent-urls">
            <div class="field-label">最近作业</div>
            <button
              v-for="item in recentUrls"
              :key="`main-${item.url}`"
              type="button"
              class="recent-url"
              :title="item.url"
              @click="useRecent(item)"
            >
              {{ item.title || item.url }}
            </button>
          </div>
        </div>
        <div v-else class="field">
          <div class="save-hint">作业页地址在上方「作业地址」面板输入；此处为模型与获取选项。</div>
        </div>
        <div class="field">
          <div class="field-label">模型</div>
          <Select :value="provider" :optionList="providerOptions" style="width: 100%" @change="chooseProvider" />
          <div class="save-hint">{{ currentProvider?.hint }}</div>
        </div>
        <div v-if="provider === 'custom' || provider === 'ollama' || provider === 'lmstudio' || provider === 'doubao'" class="field">
          <div class="field-label">接口地址</div>
          <Input :value="baseUrl" placeholder="https:// 或 http://127.0.0.1" @change="(value) => (baseUrl = value)" />
        </div>
        <div class="field">
          <div class="field-label">模型名称</div>
          <div class="model-row">
            <Input :value="modelName" placeholder="例如 deepseek-flash、qwen-plus" @change="(value) => (modelName = value)" />
            <Button :loading="loadingModels" @click="fetchModels">获取模型列表</Button>
          </div>
          <div v-if="modelHint" class="model-hint">{{ modelHint }}</div>
          <div v-if="supportsThinking" class="save-row thinking-row">
            <div>
              <div class="field-label">思考模式</div>
              <div v-if="thinking" class="model-hint">开启后模型会先思考再作答，获取答案会花更多时间。</div>
            </div>
            <Switch :checked="thinking" @change="(value) => (thinking = isChecked(value))" />
          </div>
          <Select
            v-if="modelOptions.length"
            :value="modelName"
            :optionList="modelOptions.map((name) => ({ value: name, label: name }))"
            style="width: 100%; margin-top: 8px"
            @change="(value) => (modelName = value)"
          />
          <div class="preset-box">
            <div class="field-label">模型预设</div>
            <div class="preset-row">
              <span v-for="item in modelPresets" :key="item.id" class="preset-item">
                <Button size="small" @click="applyPreset(item)">{{ item.name }}</Button>
                <button
                  v-if="!item.builtin"
                  type="button"
                  class="preset-remove"
                  title="删除预设"
                  @click="removePreset(item)"
                >
                  ×
                </button>
              </span>
            </div>
            <div class="model-row">
              <Input :value="presetName" placeholder="预设名称，如 通义日常" @change="(value) => (presetName = value)" />
              <Button @click="saveCurrentPreset">保存当前</Button>
            </div>
            <div class="save-hint">「日常 flash」关闭思考；「难题 thinking」仍用 DeepSeek flash，但打开思考。自定义预设会记住当前厂商、模型和思考开关。</div>
          </div>
        </div>
        <div class="field">
          <div class="field-label">{{ currentProvider?.needsKey ? "API Key" : "API Key（本地模型可以不填）" }}</div>
          <Input
            :value="apiKey"
            mode="password"
            placeholder="sk-..."
            @change="(value) => (apiKey = value)"
          />
          <div class="model-row" style="margin-top: 8px">
            <Button :loading="testingLink" @click="testConnection">测试连接</Button>
            <Button :loading="loadingUsage" @click="fetchUsage">查询用量</Button>
          </div>
          <div v-if="connectHint" class="model-hint" :class="{ 'is-ok': connectOk }">{{ connectHint }}</div>
          <div v-if="usageRows.length || usageNote" class="usage-panel">
            <div class="usage-head">
              <span class="field-label">用量 / 余额</span>
              <Button v-if="usageConsole" size="small" theme="borderless" type="primary" @click="openUsageConsole">
                打开控制台
              </Button>
            </div>
            <div v-for="(item, index) in usageRows" :key="index" class="usage-row">
              <span class="usage-label">{{ item.label }}</span>
              <span class="usage-value">{{ item.value }}</span>
              <span v-if="item.hint" class="usage-hint">{{ item.hint }}</span>
            </div>
            <div v-if="usageNote" class="model-hint" :class="{ 'is-ok': usageSupported && usageRows.length }">
              {{ usageNote }}
            </div>
            <div v-if="monthUsageText" class="model-hint">{{ monthUsageText }}。可与上面的账户余额对照，这是本软件自己记下的调用量。</div>
          </div>
        </div>
        <div class="save-row checkpoint-row">
          <div>
            <div class="field-label">断点续答</div>
            <div class="save-hint">
              每 4 题一组请求模型。中途失败或关闭软件后，开启此项再获取会跳过已成功的题组。同一作业题干未变会沿用上次答案，只重做变更题。
              <span v-if="pendingRetryHint" class="pending-retry-hint">{{ pendingRetryHint }}</span>
            </div>
          </div>
          <Switch :checked="resumeCheckpoint" @change="(value) => (resumeCheckpoint = isChecked(value))" />
        </div>
        <div class="field">
          <div class="field-label">单次 token 上限（万）</div>
          <Input :value="String(tokenLimitWan)" placeholder="2" @change="changeTokenLimit" />
          <div class="save-hint">按待请求题目预估。超过上限会先弹窗，确认后才调用模型。填 0 表示不限制。</div>
        </div>
        <div v-if="!isDocked" class="account">{{ accountName ? "当前账号：" + accountName : "当前账号：未登录" }}</div>
        <div v-if="!isDocked" class="actions">
          <Button theme="solid" type="primary" :loading="loggingIn" @click="login">
            {{ accountName ? "切换账号" : "登录账号" }}
          </Button>
          <Button theme="solid" type="primary" :loading="loading" :disabled="loggingIn" @click="start">获取答案</Button>
          <Button
            :loading="loading"
            :disabled="loggingIn || !pendingRetryCount"
            @click="startRetryFailed"
          >
            仅重试失败
          </Button>
          <Button :disabled="loading" @click="clearCheckpoint">清除断点</Button>
        </div>
        <div v-if="!isDocked" class="status">{{ status }}</div>
        <div v-if="sessionCacheText" class="cache-session">{{ sessionCacheText }}</div>
        <div v-if="sessionUsageText" class="usage-session">{{ sessionUsageText }}</div>
        <div v-if="monthUsageText" class="usage-session">{{ monthUsageText }}</div>
      </Card>

      <Card v-show="!isDocked || showDockSettings" class="form-card" :bodyStyle="{ padding: '18px 18px 14px' }">
        <div class="save-row">
          <div>
            <div class="field-label">保存到答案文件夹</div>
            <div class="save-hint">
              {{ saveAnswers ? "获取答案后，每份作业写成一个 txt。" : "关闭后只在窗口里显示，不写文件。" }}
            </div>
          </div>
          <Switch :checked="saveAnswers" @change="changeSave" />
        </div>
        <div v-if="answerFiles.length" class="file-list">
          <Checkbox
            v-for="file in visibleFiles"
            :key="file.name"
            :checked="selectedFiles.includes(file.name)"
            @change="(event) => toggleFile(file.name, event)"
          >
            {{ file.name }}
          </Checkbox>
          <Button v-if="answerFiles.length > 3" theme="borderless" type="primary" @click="showAllFiles = !showAllFiles">
            {{ showAllFiles ? "收起" : `显示全部（${answerFiles.length}）` }}
          </Button>
        </div>
        <div v-else class="save-hint">答案文件夹里还没有文件。</div>
        <div class="actions file-actions">
          <Button :disabled="!selectedFiles.length" @click="removeSelected">删除选中</Button>
          <Button type="danger" :disabled="!answerFiles.length" @click="removeAll">
            {{ confirmAll ? "确定删除全部" : "删除全部答案" }}
          </Button>
        </div>
      </Card>

      <Banner v-if="error" class="alert" :type="failBannerType(batchFailKind)" :description="error" />
      <p v-if="error && batchFailNext" class="fail-next">下一步：{{ batchFailNext }}</p>

      <section v-if="currentPaper" ref="paperAnchor" class="paper">
        <Pagination
          v-if="papers.length > 1"
          class="pager"
          :total="papers.length"
          :pageSize="1"
          :currentPage="page"
          size="small"
          @pageChange="showPage"
        />
        <div class="paper-head">
          <div class="paper-copy">
            <strong>{{ paperTitle(currentPaper) }}</strong>
            <span v-if="currentPaper.ok">第 {{ page }} / {{ papers.length }} 份 · {{ currentPaper.questions.length }} 题<span v-if="currentPaper.file"> · 答案/{{ currentPaper.file }}</span></span>
            <span v-else-if="currentPaper.questions?.length">第 {{ page }} / {{ papers.length }} 份 · 已显示 {{ currentPaper.questions.length }} 题（未答全）</span>
            <span v-else class="paper-url">第 {{ page }} / {{ papers.length }} 份 · {{ currentPaper.url }}</span>
          </div>
          <div class="paper-actions">
            <Button
              v-if="currentPaper.questions?.length"
              size="small"
              :loading="exportingMarkdown"
              @click="exportCurrentMarkdown"
            >
              导出 Markdown
            </Button>
            <Button v-if="currentPaper.ok" size="small" @click="copyText(currentPaper.text)">复制本份</Button>
          </div>
        </div>
        <Banner
          v-if="currentPaper.optionNote"
          class="alert"
          type="warning"
          :description="currentPaper.optionNote"
        />
        <Banner
          v-if="!currentPaper.ok && paperFailText(currentPaper)"
          class="alert"
          :type="failBannerType(currentPaper.failKind)"
          :description="paperFailText(currentPaper)"
        />
        <p v-if="!currentPaper.ok && currentPaper.failNext" class="fail-next">下一步：{{ currentPaper.failNext }}</p>
        <div v-if="currentPaper.questions?.length" class="question-tools">
          <Input
            :value="questionQuery"
            placeholder="搜索题干、选项或答案"
            @change="(value) => (questionQuery = value)"
          />
          <p v-if="questionQuery.trim() && !matchedQuestions.length" class="save-hint">没有匹配的题目。</p>
        </div>
        <div v-if="currentPaper.questions?.length && dockQuestions.length" class="dock-nav">
          <Button size="small" :disabled="dockQuestionIndex <= 0" @click="goPrevQuestion">上一题</Button>
          <Select
            :value="dockFocusedQuestion?.n"
            :optionList="dockQuestionOptions"
            class="dock-nav-select"
            size="small"
            @change="jumpDockQuestion"
          />
          <span class="dock-nav-pos">{{ dockQuestionIndex + 1 }} / {{ dockQuestions.length }}</span>
          <Button size="small" :disabled="dockQuestionIndex >= dockQuestions.length - 1" @click="goNextQuestion">
            下一题
          </Button>
        </div>
        <div
          v-if="isDocked && currentPaper.questions?.length && dockFocusedParts.length > 1"
          class="dock-part-nav"
        >
          <Button size="small" :disabled="selectedPartIndex <= 0" @click="goPrevPart">上一空</Button>
          <span class="dock-nav-pos">空 {{ selectedPartIndex + 1 }} / {{ dockFocusedParts.length }}</span>
          <Button
            size="small"
            :disabled="selectedPartIndex >= dockFocusedParts.length - 1"
            @click="goNextPart"
          >
            下一空
          </Button>
        </div>
        <div v-if="isDocked && currentPaper.questions?.length && dockQuestions.length > 1" class="dock-list-toggle">
          <Button size="small" theme="borderless" type="primary" @click="dockShowAllQuestions = !dockShowAllQuestions">
            {{ dockShowAllQuestions ? "收起题目列表" : "展开全部题目" }}
          </Button>
        </div>
        <div v-if="currentPaper.questions?.length" class="q-list">
          <Card
            v-for="question in visibleQuestions"
            :key="`${page}-${question.n}`"
            class="q-card"
            :class="{ 'q-card--selected': isQuestionSelected(question) }"
            :bodyStyle="{ padding: '14px 16px' }"
            @click="selectQuestion(question, 0)"
          >
            <div class="q-head">
              <span class="q-no">{{ question.n }}.</span>
              <Tag size="small" color="blue">{{ question.type }}</Tag>
              <Tag v-if="question.score" size="small">{{ question.score }}分</Tag>
              <Tag v-if="question.images?.length" size="small" color="orange">含{{ question.images.length }}图</Tag>
            </div>
            <div v-if="showQuestionStem()" class="stem">
              <template v-for="(part, index) in richParts(question.stem, question.images)" :key="index">
                <img v-if="part.type === 'image'" class="q-inline-img" :src="part.url" :alt="part.label" />
                <span v-else>{{ part.text }}</span>
              </template>
            </div>
            <div v-if="showQuestionOptions(question)" class="options">
              <div
                v-for="option in question.options"
                :key="option"
                class="option"
                :class="{ 'is-hit': isHit(question, option) }"
              >
                <span v-if="isHit(question, option)" class="option-mark">正确</span>
                <template v-for="(part, index) in richParts(option, question.images)" :key="index">
                  <img v-if="part.type === 'image'" class="q-inline-img" :src="part.url" :alt="part.label" />
                  <span v-else>{{ part.text }}</span>
                </template>
              </div>
            </div>
            <div
              v-for="(part, index) in displayParts(question)"
              :key="index"
              class="answer"
              :class="{ 'answer--selected': isQuestionSelected(question) && selectedPartIndex === index }"
              @click.stop="selectQuestion(question, index)"
            >
              <span class="answer-text">
                <template v-if="part.label">{{ part.label }} </template>
                <template v-else>答案：</template>
                {{ part.text || "（无）" }}
              </span>
              <Button
                v-if="!question.options.length && !isDocked"
                size="small"
                theme="solid"
                type="primary"
                :disabled="!part.text"
                @click="copyText(part.text)"
              >
                复制
              </Button>
            </div>
            <div v-if="showQuestionReason(question)" class="reason">{{ question.reason }}</div>
          </Card>
        </div>
        <Pagination
          v-if="papers.length > 1"
          class="pager pager-bottom"
          :total="papers.length"
          :pageSize="1"
          :currentPage="page"
          size="small"
          @pageChange="showPage"
        />
      </section>

      <p class="foot">答案由 DeepSeek 生成，提交前请自行核对。</p>
    </div>
    <Modal
      :visible="fullFetchConfirmOpen"
      title="确认再次获取答案"
      :width="dialogWidth"
      :footer="null"
      @cancel="resolveFullFetchConfirm(false)"
    >
      <p class="confirm-lead">
        以下作业在 24 小时内已经获取过答案。再次获取可能重复消耗模型额度（题干未变的题仍会沿用缓存，但可能仍有新请求）。
      </p>
      <ul class="confirm-url-list">
        <li v-for="(item, idx) in fullFetchConfirmItems" :key="idx">
          <span class="confirm-url">{{ item.url }}</span>
          <span class="confirm-meta">约 {{ item.hoursAgo }} 小时前</span>
        </li>
      </ul>
      <p class="confirm-tip">只是续答未完成的题组时，请用「仅重试失败」，不会弹此确认。</p>
      <div class="confirm-actions">
        <Button @click="resolveFullFetchConfirm(false)">取消</Button>
        <Button theme="solid" type="primary" @click="resolveFullFetchConfirm(true)">仍要获取</Button>
      </div>
    </Modal>
    <Modal
      :visible="tokenConfirmOpen"
      title="确认本次用量"
      :width="dialogWidth"
      :footer="null"
      @cancel="resolveTokenConfirm(false)"
    >
      <p class="confirm-lead">
        这次待请求的题目预估约 {{ formatWan(tokenConfirmEstimate) }} 万 tokens，超过设定上限
        {{ formatWan(tokenConfirmLimit) }} 万。确认后才会调用模型。
      </p>
      <p class="confirm-tip">预估含输入和单次输出上限，实际消耗通常更低。可把上限改成 0 关闭确认。</p>
      <div class="confirm-actions">
        <Button @click="resolveTokenConfirm(false)">取消</Button>
        <Button theme="solid" type="primary" @click="resolveTokenConfirm(true)">继续获取</Button>
      </div>
    </Modal>

    <Modal :visible="helpOpen" title="帮助" :width="isDocked ? dialogWidth : 640" :footer="null" @cancel="helpOpen = false">
      <div class="help">
        <h2>能做什么、不能做什么</h2>
        <p>
          软件只读取题目并给出参考答案，不向作业页注入脚本，不会自动填写，也不会交卷。贴边、置顶和快捷键只是少点答题窗口，不能阻止作业页记录切屏。答案可能有错，提交前自己核对。安装包未签名，火绒或 SmartScreen 可能拦截；请从 Gitee 或 GitHub 发行版下载名为「智慧树答题-Setup.exe」的文件。
        </p>
        <h2>获取 DeepSeek API Key</h2>
        <ol>
          <li>打开 DeepSeek 开放平台并登录。没有账号就先注册。</li>
          <li>进入「API keys」页面，点「创建 API key」，填一个名字后创建。</li>
          <li>创建成功后马上复制。Key 以 sk- 开头，关掉窗口后就看不到完整内容了。</li>
          <li>账户里需要有余额。余额用完后，接口会拒绝答题，到开放平台充值后再用。</li>
        </ol>
        <Button size="small" theme="solid" type="primary" @click="openKeyPage">打开 API keys 页面</Button>
        <h2>把 Key 填进软件</h2>
        <ol>
          <li>回到本软件，模型选 DeepSeek，把复制的 Key 粘贴到「API Key」。</li>
          <li>点一次「获取答案」。软件会记住这把 Key，下次打开不用再填。</li>
          <li>要换 Key 时，把输入框里的内容改掉，再点一次「获取答案」。</li>
        </ol>
        <h2>换成其他模型</h2>
        <p>模型可以换成通义千问、智谱、Kimi、豆包、OpenAI、Gemini，也可以用本机的 Ollama 或 LM Studio。这些接口都按同一种对话格式调用。本地模型要先在自己电脑上启动。没有列出的服务，选「自定义接口」，填它的地址和模型名。</p>
        <h2>查询用量</h2>
        <p>填好 API Key 后点「查询用量」，会按当前选的厂商查询余额或套餐额度。DeepSeek、通义、智谱、Kimi 支持余额查询。OpenAI 若是组织管理员 Key，会额外显示本月费用和用量，普通 Key 仍请到控制台查看。豆包会检查 Key 能否列出模型，账户余额仍在火山引擎控制台。本地 Ollama / LM Studio 只显示本机状态。查询结果下方会附上本软件记下的本月累计，方便和账户余额对照。</p>
        <h2>模型预设与单次上限</h2>
        <p>「日常 flash」一键切到 DeepSeek flash 并关闭思考；「难题 thinking」仍用 flash，但打开思考。也可以把当前厂商和模型存成自己的预设。单次 token 上限默认 2 万，预估超过时先确认再请求模型，填 0 则不限制。</p>
        <h2>怎么使用</h2>
        <ol>
          <li>点「登录账号」，在弹出的窗口登录正在做这份作业的智慧树账号。登录会保存，界面上能看到当前账号。要换人时再点「切换账号」。</li>
          <li>在浏览器打开正在做的作业，复制地址栏整段地址。多份作业就每行粘贴一个地址。普通作业页和 AI 教学中心的答题页都可以。</li>
          <li>点「获取答案」。多份作业会同时拉取、同时解答，只读取题目并给出答案，不会交卷。</li>
          <li>一次只显示一份作业，用分页切换到下一份。选择题会把正确选项标成绿色。填空题按网页上的空分成多行。常规窗口每空有「复制」；贴边时用快捷键复制，避免点软件把焦点从浏览器带走。</li>
          <li>打开「保存到答案文件夹」后，每份答案写成一个 txt。关掉后只在窗口里显示，不写文件。已有文件可以勾选删除，或点「删除全部答案」清掉整个文件夹。点「复制本份」只复制这一份。提交前自己核对一遍。</li>
        </ol>
        <h2>窗口置顶</h2>
        <p>标题栏右侧图钉图标可开关「总在最前」，常规窗口与贴边模式共用；贴边设置里仍保留文字开关。下次打开会记住上次选择。</p>
        <h2>边缘宠物</h2>
        <p>屏幕边缘有一只小宠物，点一下会打开主窗口。主窗口点关闭会收起来，宠物还在。按住图标可以上下左右拖动。拖到屏幕中间会停在原地；靠近屏幕四边松手后会缩进边缘，只留一截在外面，鼠标移上去再完整露出。右键宠物可选「退出」，整个软件才会结束。</p>
        <h2>贴边做题</h2>
        <p>在「贴边做题」里选贴在屏幕左侧或右侧。也可以把窗口拖到屏幕左或右边缘后松开，自动变成同样的贴边栏；再拖离边缘会恢复常规窗口。下拉选项仍然保留。窗口会收成窄栏并占满工作区高度，可选「窗口置顶」以免被挡住。贴边时顶部有「作业地址」面板可粘贴链接并获取答案，可点「收起地址」隐藏；「设置」展开模型等选项。下次打开会记住上次模式。切屏是否被平台记录与贴边无关，见 README 说明。</p>
        <h2>检查更新</h2>
        <p>
          发现新版本后点「立即更新」：软件在后台下载安装包，并静默覆盖安装到当前软件所在目录，不打开浏览器、不弹出安装向导、不用选择路径。装完后程序会自动关闭并重新打开。
        </p>
        <h2>快捷键（少切出浏览器）</h2>
        <p>
          获取答案后第一题会自动选中。焦点留在浏览器时：
          <strong>{{ hotkeyNavHint }}</strong>，
          <strong>{{ hotkeyHint }}</strong>
          复制当前答案。选择题复制选项原文，填空题复制当前空。贴边时不再显示每空的「复制」按钮，避免点一下就把焦点从浏览器带走。这些快捷键只是少点答题窗口，不能阻止作业页自己记录切屏。
        </p>
        <h2>最近作业</h2>
        <p>成功获取过的作业地址会记在地址框下方，最多 12 条。点一条会加进地址框（已在框里的不会重复添加），方便同一门课换模型时再取一次。</p>
        <h2>搜索题干与题号跳转</h2>
        <p>答案区上方可以搜索题干、选项或答案，也可以用「上一题 / 下一题」和下拉题号跳转。常规窗口和贴边都可用。贴边默认仍只显示当前一题。</p>
        <h2>导出 Markdown</h2>
        <p>当前这份有题目时，点「导出 Markdown」会在答案文件夹里写一个 .md，含题干、选项、答案和解析（若有）。可自行存档或发给同学，提交前仍需核对。</p>
        <h2>窄栏导航（贴边做题）</h2>
        <p>
          贴在左或右侧时，答案区上方有「上一题 / 下一题」和下拉选题号，也可用 {{ hotkeyNavHint }}。默认只显示当前一题。需要对照多题时可点「展开全部题目」。
        </p>
        <h2>答案显示与字号</h2>
        <p>
          在「贴边做题」卡片里可选「仅答案」或「含解析」，以及小/中/大字号。设置会记住，下次打开仍生效。贴边时「仅答案」会隐藏题干与选项，只留题号和答案行，方便窄栏对照。
        </p>
        <h2>窗口透明度（贴边）</h2>
        <p>
          贴在左或右侧时可选 95% / 90% / 85% 略透明，便于同时看到浏览器里的题目。透明度仅 Windows 贴边生效；切回常规窗口会恢复不透明。
        </p>
        <h2>断点续答与仅重试失败</h2>
        <p>
          题目按 4 题一组调用模型。开启「断点续答」后，每组成功会写入本机 checkpoint.json；再次「获取答案」且题干未变时会跳过已答组。失败的题组会单独记录，可点「仅重试失败」只处理未答全的作业、只请求未成功的题组（已完成的作业地址不会重复调模型）。换模型或关闭续答会重新全量请求。答全后断点自动清除，也可点「清除断点」。
        </p>
        <h2>24 小时内再次获取</h2>
        <p>
          同一作业地址在 24 小时内若已完整获取过答案，再次点「获取答案」（非「仅重试失败」）时会先弹窗确认，避免误点重复消耗模型额度。正在续答未答全的作业不会弹窗。
        </p>
        <h2>题干指纹（沿用上次答案）</h2>
        <p>
          每道题按题干和选项做指纹。同一作业再次获取时，未变的题直接沿用上次答案，不消耗模型额度；只把题干有变或尚未缓存的题送给模型。关闭「断点续答」或点「清除断点」会清空缓存并全量重答。
        </p>
        <h2>失败分类提示</h2>
        <p>
          拉题或调模型失败时，会区分登录过期、验证码、请求过频、余额不足、Key 无效、网络、作业地址不匹配等，并给出简短「下一步」。未答全时优先点「仅重试失败」，不必整份重来。
        </p>
        <div class="help-close">
          <Button theme="solid" type="primary" @click="helpOpen = false">知道了</Button>
        </div>
      </div>
    </Modal>
    <BackTop className="to-top" :visibilityHeight="160" :target="scrollTarget">
      <span class="to-top-label">顶部</span>
    </BackTop>
  </div>
</template>
