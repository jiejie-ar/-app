import { Capacitor, registerPlugin } from "@capacitor/core";

const AppMonitor = registerPlugin("AppMonitor");
const STORAGE_KEY = "study_atelier_mobile_v1";

function todayStr(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

const defaultState = {
  theme: "light",
  settings: {
    focusMinutes: 25,
    breakMinutes: 5,
    dailyGoalMinutes: 120,
    dailyTime: "19:30",
    petVisible: true,
    petSkin: "fish",
    monitorEnabled: true,
    blacklistPackages: [
      "com.ss.android.ugc.aweme",
      "tv.danmaku.bili",
      "com.tencent.tmgp.sgame",
      "com.xingin.xhs",
      "com.sina.weibo",
    ],
  },
  goals: [{ id: 1, title: "每日核心学习" }],
  tasks: [
    { id: 101, goalId: 1, title: "背诵 50 个单词", minutes: 25, completed: false, checkins: [] },
    { id: 102, goalId: 1, title: "整理今日错题笔记", minutes: 30, completed: false, checkins: [] },
  ],
  sessions: [], // { date, minutes }
  checkins: [], // [ 'YYYY-MM-DD' ]
  selectedGoalId: null,
};

let store = loadStore();
let timerMode = "focus";
let timerRunning = false;
let secondsLeft = store.settings.focusMinutes * 60;
let timerInterval = null;

// Audio Player state
const audio = new Audio();
let playlist = []; // { name, url }
let trackIndex = -1;
let loopMode = "list";

function loadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...defaultState, ...JSON.parse(raw) };
  } catch {}
  return structuredClone(defaultState);
}

function saveStore() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function showToast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2200);
}

function playChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.46);
  } catch {}
}

// Theme
const SVG_SUN = `<svg class="svg-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`;
const SVG_MOON = `<svg class="svg-icon" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;

function applyTheme() {
  const dark = store.theme === "dark";
  document.documentElement.classList.toggle("dark", dark);
  document.getElementById("btnTheme").innerHTML = dark ? SVG_MOON : SVG_SUN;
}

document.getElementById("btnTheme").onclick = () => {
  store.theme = store.theme === "dark" ? "light" : "dark";
  saveStore();
  // Anti-slack monitor (Native Android UsageStats during Focus + Web tab-switch fallback)
let lastAlertAt = 0;
setInterval(async () => {
  if (!timerRunning || timerMode !== "focus" || store.settings.monitorEnabled === false) return;
  if (!Capacitor.isNativePlatform()) return;
  try {
    const res = await AppMonitor.getForegroundApp();
    const pkg = (res?.packageName || "").toLowerCase();
    const bl = (store.settings.blacklistPackages || []).map((x) => x.toLowerCase());
    if (pkg && bl.includes(pkg) && Date.now() - lastAlertAt > 30000) {
      lastAlertAt = Date.now();
      playChime();
      await AppMonitor.sendAlertNotification({
        title: "抓到你在摸鱼啦！",
        body: `检测到打开了娱乐应用 (${pkg})，快回到小书灵继续专注！`,
      });
      petSpeak("抓到你在摸鱼啦！", `检测到打开了 ${pkg}，快切回学习吧！`);
    }
  } catch {}
}, 4000);

document.addEventListener("visibilitychange", () => {
  if (document.hidden && timerRunning && timerMode === "focus" && store.settings.monitorEnabled !== false) {
    lastAlertAt = Date.now();
  } else if (!document.hidden && timerRunning && timerMode === "focus" && lastAlertAt > 0 && !Capacitor.isNativePlatform()) {
    const awaySec = Math.round((Date.now() - lastAlertAt) / 1000);
    if (awaySec >= 3) {
      playChime();
      petSpeak("专注期间切屏提醒", `你刚才切出学习界面 ${awaySec} 秒，快收心继续专注吧！`);
    }
    lastAlertAt = 0;
  }
});

applyTheme();
};

// Pet companion quotes & skins
const MOBILE_PETS = {
  fish: {
    name: "DeepSeek 鲸鱼娘",
    greet: "本鲸鱼已就位！点我可以给你加油打气哦～",
    quotes: [
      "哼哼，本鲸鱼已经把算力全部切换成陪学模式咯！",
      "别光盯着我的蓝双马尾看啦，快去多写几行笔记～",
      "每完成一个小任务，记得在旁边点一下「打卡」落印哦！",
    ],
  },
  owl: {
    name: "星轨墨灵",
    greet: "星象平稳，宜伏案研读。点我获取研读签文～",
    quotes: [
      "笔墨未干，心神已定。继续这一段专注吧！",
      "星轨在为你转动，每一步积累都不会白费。",
      "静水流深，专注的微光终会汇成星河。",
    ],
  },
  shiba: {
    name: "赤焰狐灵",
    greet: "铃铛一响，杂念退散！今天也要冲刺哦～",
    quotes: [
      "今日份的修炼还没结束，继续保持这股干劲！",
      "每攻克一道难题，功力就精进一分，冲鸭！",
      "喝口热茶润润喉，狐灵陪你一起打怪升级！",
    ],
  },
  bunny: {
    name: "月见玉兔",
    greet: "月光洒在书页上，今晚我也安静地陪着你～",
    quotes: [
      "累了就抬头看一眼月亮，然后继续慢慢往前走～",
      "你认真的样子特别温柔，玉兔为你加油！",
      "一页一页慢慢读，时间会给你最好的答案。",
    ],
  },
};

const PET_SVGS = {
  owl: `<svg viewBox="0 0 64 64" width="46" height="46"><circle cx="32" cy="34" r="22" fill="#2A354B" stroke="#E0A84B" stroke-width="2"/><polygon points="14,18 22,22 16,30" fill="#1D2432"/><polygon points="50,18 42,22 48,30" fill="#1D2432"/><circle cx="24" cy="31" r="5" fill="#FAF7F0"/><circle cx="40" cy="31" r="5" fill="#FAF7F0"/><circle cx="24" cy="31" r="2.5" fill="#141311"/><circle cx="40" cy="31" r="2.5" fill="#141311"/><rect x="18" y="42" width="28" height="6" rx="3" fill="#D94E34"/></svg>`,
  shiba: `<svg viewBox="0 0 64 64" width="46" height="46"><polygon points="12,10 26,22 14,32" fill="#D94E34"/><polygon points="52,10 38,22 50,32" fill="#D94E34"/><circle cx="32" cy="36" r="21" fill="#FAF7F0" stroke="#141311" stroke-width="2"/><circle cx="24" cy="33" r="3" fill="#141311"/><circle cx="40" cy="33" r="3" fill="#141311"/><path d="M28 40 Q32 44 36 40" stroke="#141311" stroke-width="2" fill="none"/><circle cx="32" cy="52" r="4" fill="#E0A84B"/></svg>`,
  bunny: `<svg viewBox="0 0 64 64" width="46" height="46"><ellipse cx="23" cy="18" rx="6" ry="15" fill="#FFFDF8" stroke="#141311" stroke-width="1.8"/><ellipse cx="41" cy="18" rx="6" ry="15" fill="#FFFDF8" stroke="#141311" stroke-width="1.8"/><ellipse cx="23" cy="18" rx="3" ry="10" fill="#E5B8C4"/><ellipse cx="41" cy="18" rx="3" ry="10" fill="#E5B8C4"/><circle cx="32" cy="40" r="19" fill="#FFFDF8" stroke="#141311" stroke-width="1.8"/><circle cx="25" cy="38" r="2.8" fill="#141311"/><circle cx="39" cy="38" r="2.8" fill="#141311"/><circle cx="21" cy="43" r="3" fill="#F9A8D4" opacity="0.6"/><circle cx="43" cy="43" r="3" fill="#F9A8D4" opacity="0.6"/></svg>`,
};

function applyPetAppearance() {
  const visible = store.settings.petVisible !== false;
  const skin = store.settings.petSkin || "fish";
  const strip = document.getElementById("petStrip");
  strip.style.display = visible ? "flex" : "none";
  const wrap = document.getElementById("petAvatarBtn");
  if (skin === "fish") {
    wrap.innerHTML = `<img src="/deepseek_girl.png" alt="大肥鱼娘" class="pet-img" />`;
  } else {
    wrap.innerHTML = PET_SVGS[skin] || PET_SVGS.owl;
  }
  const info = MOBILE_PETS[skin] || MOBILE_PETS.fish;
  petSpeak(`${info.name} · 伴学中`, info.greet);
}

function petSpeak(title, msg) {
  document.getElementById("petTitle").textContent = title;
  document.getElementById("petMsg").textContent = msg;
}

document.getElementById("petAvatarBtn").onclick = () => {
  playChime();
  const skin = store.settings.petSkin || "fish";
  const info = MOBILE_PETS[skin] || MOBILE_PETS.fish;
  const q = info.quotes[Math.floor(Math.random() * info.quotes.length)];
  petSpeak(`${info.name} · 鼓励`, q);
};

document.getElementById("btnRemind").onclick = () => {
  playChime();
  petSpeak("学习提醒时间到！", "好家伙，快收心开始这一轮专注，本鲸鱼在看着你呢～");
  showToast("已唤醒大肥鱼娘提醒 ✓");
};

// Bottom Tab Navigation
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    document.querySelectorAll(".m-page").forEach((p) => p.classList.remove("active"));
    document.getElementById("page-" + btn.dataset.tab).classList.add("active");
  };
});

// Timer
function updateTimerUI() {
  const total = (timerMode === "focus" ? store.settings.focusMinutes : store.settings.breakMinutes) * 60;
  const m = Math.floor(secondsLeft / 60);
  const s = secondsLeft % 60;
  document.getElementById("timerText").textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  document.getElementById("timerSub").textContent = timerRunning ? (timerMode === "focus" ? "FOCUSING" : "RESTING") : "READY";
  document.getElementById("ringFg").style.strokeDashoffset = 515.22 * (1 - secondsLeft / Math.max(1, total));
  document.getElementById("btnStartPause").textContent = timerRunning ? "暂停" : (timerMode === "focus" ? "开始专注" : "开始休息");
  document.getElementById("segFocus").classList.toggle("active", timerMode === "focus");
  document.getElementById("segBreak").classList.toggle("active", timerMode === "break");
}

function switchMode(mode) {
  timerMode = mode;
  timerRunning = false;
  clearInterval(timerInterval);
  secondsLeft = (mode === "focus" ? store.settings.focusMinutes : store.settings.breakMinutes) * 60;
  updateTimerUI();
}

document.getElementById("segFocus").onclick = () => switchMode("focus");
document.getElementById("segBreak").onclick = () => switchMode("break");
document.getElementById("btnReset").onclick = () => switchMode(timerMode);

document.getElementById("btnStartPause").onclick = () => {
  if (timerRunning) {
    timerRunning = false;
    clearInterval(timerInterval);
    updateTimerUI();
    return;
  }
  timerRunning = true;
  updateTimerUI();
  timerInterval = setInterval(() => {
    secondsLeft -= 1;
    if (secondsLeft <= 0) {
      clearInterval(timerInterval);
      timerRunning = false;
      playChime();
      if (timerMode === "focus") {
        store.sessions.push({ date: todayStr(), minutes: store.settings.focusMinutes });
        saveStore();
        petSpeak("专注完成！", `太棒了！本轮专注了 ${store.settings.focusMinutes} 分钟，休息一下吧～`);
        switchMode("break");
      } else {
        petSpeak("休息结束", "精力恢复完毕，准备开始下一轮专注吧！");
        switchMode("focus");
      }
      renderAll();
    } else {
      updateTimerUI();
    }
  }, 1000);
};

// Goals & Tasks + Per-task Check-in
document.getElementById("btnAddGoal").onclick = () => {
  const inp = document.getElementById("goalInput");
  if (!inp.value.trim()) return;
  store.goals.unshift({ id: Date.now(), title: inp.value.trim() });
  inp.value = "";
  saveStore();
  renderAll();
};

document.getElementById("btnShowAllTasks").onclick = () => {
  store.selectedGoalId = null;
  renderAll();
};

document.getElementById("btnAddTask").onclick = () => {
  const inp = document.getElementById("taskInput");
  const mins = Number(document.getElementById("taskMinsInput").value || 25);
  if (!inp.value.trim()) return;
  store.tasks.unshift({
    id: Date.now(),
    goalId: store.selectedGoalId,
    title: inp.value.trim(),
    minutes: mins,
    completed: false,
    checkins: [],
  });
  inp.value = "";
  saveStore();
  renderAll();
};

window.toggleTaskDone = (id) => {
  const t = store.tasks.find((x) => x.id === id);
  if (t) {
    t.completed = !t.completed;
    saveStore();
    renderAll();
  }
};

window.checkinTask = (id) => {
  const t = store.tasks.find((x) => x.id === id);
  const today = todayStr();
  if (!t) return;
  const idx = t.checkins.indexOf(today);
  if (idx >= 0) {
    t.checkins.splice(idx, 1);
    saveStore();
    showToast("已取消今日任务打卡");
    renderAll();
    return;
  }
  t.checkins.push(today);
  if (!store.checkins.includes(today)) store.checkins.push(today);
  saveStore();
  playChime();
  petSpeak("落印打卡成功！", `「${t.title}」今日已打卡，继续保持节奏！`);
  showToast("打卡成功 ✓");
  renderAll();
};

// Built-in procedural ambient WAV generator (Blob URL)
function makeAmbientWavUrl(kind) {
  const sr = 16000;
  const secs = 6;
  const n = sr * secs;
  const buf = new ArrayBuffer(44 + n * 2);
  const view = new DataView(buf);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, "RIFF"); view.setUint32(4, 36 + n * 2, true); writeStr(8, "WAVE");
  writeStr(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, 1, true); view.setUint32(24, sr, true); view.setUint32(28, sr * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); writeStr(36, "data"); view.setUint32(40, n * 2, true);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const white = Math.random() * 2 - 1;
    lp = (kind === "rain" ? 0.94 : 0.97) * lp + (kind === "rain" ? 0.06 : 0.03) * white;
    const mod = kind === "breeze" ? 0.55 + 0.45 * Math.sin((2 * Math.PI * i) / n) : 1;
    const sample = Math.max(-32767, Math.min(32767, Math.floor(lp * mod * 14000)));
    view.setInt16(44 + i * 2, sample, true);
  }
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

document.getElementById("btnAddAmbient").onclick = () => {
  if (!playlist.some((p) => p.name === "雨声白噪音")) {
    playlist.push({ name: "雨声白噪音", url: makeAmbientWavUrl("rain") });
    playlist.push({ name: "林间微风", url: makeAmbientWavUrl("breeze") });
    if (trackIndex < 0) loadTrack(0, false);
    renderMusic();
    showToast("已添加内置白噪音 ✓");
  }
};

document.getElementById("audioFileInput").onchange = (e) => {
  for (const file of e.target.files) {
    playlist.push({ name: file.name.replace(/\.[^.]+$/, ""), url: URL.createObjectURL(file) });
  }
  if (trackIndex < 0 && playlist.length) loadTrack(0, false);
  renderMusic();
  showToast("音乐导入成功 ✓");
};

function loadTrack(idx, autoPlay) {
  if (idx < 0 || idx >= playlist.length) return;
  trackIndex = idx;
  audio.src = playlist[idx].url;
  if (autoPlay) audio.play().catch(() => {});
  renderMusic();
  updateMusicUI();
}

window.playTrackIndex = (idx) => loadTrack(idx, true);

function updateMusicUI() {
  const playing = !audio.paused && Boolean(audio.src);
  document.getElementById("btnPlayTrack").textContent = playing ? "暂停" : "播放";
  document.getElementById("vinylDisc").classList.toggle("spinning", playing);
  document.getElementById("tonearm").classList.toggle("engaged", playing);
}

document.getElementById("btnPlayTrack").onclick = () => {
  if (!playlist.length) return;
  if (trackIndex < 0) loadTrack(0, true);
  else if (audio.paused) audio.play().catch(() => {});
  else audio.pause();
};
document.getElementById("btnPrevTrack").onclick = () => {
  if (playlist.length) loadTrack((trackIndex - 1 + playlist.length) % playlist.length, true);
};
document.getElementById("btnNextTrack").onclick = () => {
  if (playlist.length) loadTrack((trackIndex + 1) % playlist.length, true);
};
document.getElementById("loopSelect").onchange = (e) => { loopMode = e.target.value; };
document.getElementById("musicSeek").oninput = (e) => { audio.currentTime = Number(e.target.value); };

audio.onplay = updateMusicUI;
audio.onpause = updateMusicUI;
audio.onended = () => {
  if (loopMode === "single") { audio.currentTime = 0; audio.play(); }
  else if (playlist.length) loadTrack((trackIndex + 1) % playlist.length, true);
};
audio.ontimeupdate = () => {
  const dur = Math.floor(audio.duration || 0);
  const pos = Math.floor(audio.currentTime || 0);
  const seek = document.getElementById("musicSeek");
  seek.max = dur;
  seek.value = pos;
  const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  document.getElementById("musicTimeLabel").textContent = `${fmt(pos)} / ${fmt(dur)}`;
};

function renderMusic() {
  const sel = document.getElementById("mobileTrackSelect");
  if (sel) {
    sel.innerHTML = playlist.length
      ? playlist.map((m, idx) => `<option value="${idx}" ${idx === trackIndex ? "selected" : ""}>${m.name}</option>`).join("")
      : `<option value="">暂无曲目，请先导入或添加白噪音</option>`;
    sel.onchange = () => {
      if (sel.value !== "") loadTrack(Number(sel.value), true);
    };
  }
  document.getElementById("musicList").innerHTML = playlist.length
    ? playlist.map((m, idx) => {
        const cur = idx === trackIndex;
        return `<div class="list-item">
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${cur ? "▶" : "♫"} ${m.name}</span>
          <button class="task-checkin-btn ${cur ? "checked" : ""}" onclick="playTrackIndex(${idx})">${cur ? "播放中" : "播放"}</button>
        </div>`;
      }).join("")
    : `<div class="muted">点击上方导入本地音频，或添加内置白噪音</div>`;
}

// Settings
document.getElementById("btnGrantUsage").onclick = async () => {
  if (Capacitor.isNativePlatform()) {
    await AppMonitor.openUsageSettings();
  } else {
    showToast("请在打包为 Android APK 后于手机系统设置中授权");
  }
};

document.getElementById("btnSaveSettings").onclick = () => {
  store.settings.petVisible = document.getElementById("chkMobilePetVisible").checked;
  store.settings.petSkin = document.getElementById("selMobilePetSkin").value;
  store.settings.monitorEnabled = document.getElementById("chkMobileMonitor").checked;
  store.settings.blacklistPackages = document
    .getElementById("txtMobileBlacklist")
    .value.split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  store.settings.focusMinutes = Number(document.getElementById("inFocusMins").value || 25);
  store.settings.breakMinutes = Number(document.getElementById("inBreakMins").value || 5);
  store.settings.dailyGoalMinutes = Number(document.getElementById("inGoalMins").value || 120);
  store.settings.dailyTime = document.getElementById("inDailyTime").value.trim() || "19:30";
  saveStore();
  applyPetAppearance();
  if (!timerRunning) switchMode(timerMode);
  renderAll();
  showToast("设置已落印保存 ✓");
};

function renderAll() {
  const today = todayStr();
  const todayMins = store.sessions.filter((s) => s.date === today).reduce((a, b) => a + b.minutes, 0);
  const doneTasks = store.tasks.filter((t) => t.completed).length;

  let streak = 0;
  for (let i = 0; i < 365; i++) {
    if (store.checkins.includes(todayStr(-i))) streak++;
    else if (i > 0) break;
  }

  document.getElementById("kpiMins").textContent = `${todayMins}m`;
  document.getElementById("kpiTasks").textContent = `${doneTasks} 项`;
  document.getElementById("kpiStreak").textContent = `${streak} 天`;

  const goalM = Math.max(1, store.settings.dailyGoalMinutes);
  const pct = Math.min(100, Math.round((todayMins / goalM) * 100));
  document.getElementById("goalProgressText").textContent = `${todayMins} / ${goalM}m (${pct}%)`;
  document.getElementById("goalProgressFill").style.width = `${pct}%`;

  // 28-day stamps
  document.getElementById("checkinSummaryText").textContent = `累计 ${store.checkins.length} 天`;
  let stampsHtml = "";
  for (let i = 27; i >= 0; i--) {
    const d = todayStr(-i);
    const ck = store.checkins.includes(d);
    stampsHtml += `<div class="stamp-cell ${ck ? "checked" : ""} ${i === 0 ? "today" : ""}">${ck ? "已" : d.slice(8)}</div>`;
  }
  document.getElementById("checkinGrid").innerHTML = stampsHtml;

  // 7-day chart
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = todayStr(-i);
    const mins = store.sessions.filter((s) => s.date === d).reduce((a, b) => a + b.minutes, 0);
    days.push({ label: d.slice(5), mins });
  }
  const maxM = Math.max(30, ...days.map((d) => d.mins));
  document.getElementById("weeklyChart").innerHTML = days.map((d) => {
    const h = d.mins > 0 ? Math.max(8, Math.round((d.mins / maxM) * 84)) : 4;
    return `<div class="bar-col"><div class="bar-val">${d.mins}m</div><div class="bar" style="height:${h}px"></div><div class="bar-date">${d.label}</div></div>`;
  }).join("");

  // Goals & Tasks
  document.getElementById("goalsList").innerHTML = store.goals.map((g) => `
    <div class="list-item" onclick="store.selectedGoalId=${g.id}; renderAll();">
      <span>${g.title}</span>
      <span class="muted">${store.tasks.filter((t) => t.goalId === g.id && t.completed).length}/${store.tasks.filter((t) => t.goalId === g.id).length}</span>
    </div>
  `).join("");

  const renderTask = (t) => {
    const ckToday = t.checkins.includes(today);
    const ckLabel = ckToday ? `✓ 已打卡${t.checkins.length > 1 ? "·" + t.checkins.length + "天" : ""}` : "打卡";
    return `<div class="list-item ${t.completed ? "done" : ""}">
      <div class="row" style="flex:1; min-width:0;">
        <input type="checkbox" class="checkbox" ${t.completed ? "checked" : ""} onchange="toggleTaskDone(${t.id})" />
        <span class="title" style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${t.title}</span>
      </div>
      <button class="task-checkin-btn ${ckToday ? "checked" : ""}" onclick="checkinTask(${t.id})">${ckLabel}</button>
    </div>`;
  };

  const filtered = store.selectedGoalId ? store.tasks.filter((t) => t.goalId === store.selectedGoalId) : store.tasks;
  document.getElementById("tasksList").innerHTML = filtered.map(renderTask).join("") || `<div class="muted">暂无任务</div>`;
  document.getElementById("quickTasksList").innerHTML = store.tasks.slice(0, 5).map(renderTask).join("") || `<div class="muted">去「任务」页添加今日计划</div>`;

  document.getElementById("focusTaskSelect").innerHTML =
    `<option value="">自由专注（不绑定任务）</option>` +
    store.tasks.filter((t) => !t.completed).map((t) => `<option value="${t.id}">${t.title}</option>`).join("");

  document.getElementById("chkMobilePetVisible").checked = store.settings.petVisible !== false;
  document.getElementById("selMobilePetSkin").value = store.settings.petSkin || "fish";
  document.getElementById("chkMobileMonitor").checked = store.settings.monitorEnabled !== false;
  document.getElementById("txtMobileBlacklist").value = (store.settings.blacklistPackages || []).join("\n");
  document.getElementById("inFocusMins").value = store.settings.focusMinutes;
  document.getElementById("inBreakMins").value = store.settings.breakMinutes;
  document.getElementById("inGoalMins").value = store.settings.dailyGoalMinutes;
  document.getElementById("inDailyTime").value = store.settings.dailyTime;
}

// Update phone status bar clock
setInterval(() => {
  const now = new Date();
  document.getElementById("clockTime").textContent = now.toTimeString().slice(0, 5);
}, 10000);

// Anti-slack monitor (Native Android UsageStats during Focus + Web tab-switch fallback)
let lastAlertAt = 0;
setInterval(async () => {
  if (!timerRunning || timerMode !== "focus" || store.settings.monitorEnabled === false) return;
  if (!Capacitor.isNativePlatform()) return;
  try {
    const res = await AppMonitor.getForegroundApp();
    const pkg = (res?.packageName || "").toLowerCase();
    const bl = (store.settings.blacklistPackages || []).map((x) => x.toLowerCase());
    if (pkg && bl.includes(pkg) && Date.now() - lastAlertAt > 30000) {
      lastAlertAt = Date.now();
      playChime();
      await AppMonitor.sendAlertNotification({
        title: "抓到你在摸鱼啦！",
        body: `检测到打开了娱乐应用 (${pkg})，快回到小书灵继续专注！`,
      });
      petSpeak("抓到你在摸鱼啦！", `检测到打开了 ${pkg}，快切回学习吧！`);
    }
  } catch {}
}, 4000);

document.addEventListener("visibilitychange", () => {
  if (document.hidden && timerRunning && timerMode === "focus" && store.settings.monitorEnabled !== false) {
    lastAlertAt = Date.now();
  } else if (!document.hidden && timerRunning && timerMode === "focus" && lastAlertAt > 0 && !Capacitor.isNativePlatform()) {
    const awaySec = Math.round((Date.now() - lastAlertAt) / 1000);
    if (awaySec >= 3) {
      playChime();
      petSpeak("专注期间切屏提醒", `你刚才切出学习界面 ${awaySec} 秒，快收心继续专注吧！`);
    }
    lastAlertAt = 0;
  }
});

applyTheme();
applyPetAppearance();
updateTimerUI();
renderMusic();
renderAll();
