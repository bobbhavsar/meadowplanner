// Meadow Planner — Jarvis assistant runtime: chat panel, voice input, spoken replies and undo.
import { icon, esc } from './core.js';
import { processAssistantText, stripWake } from './jarvis-engine.js';
import { askJarvisAi, loadAiConfig, aiReady, aiStatus, parseAiPrefix, isAllowedAiCommand, chooseJarvisEngine, commandNeedsRepair, buildRepairQuestion, AI_PROVIDERS } from './jarvis-ai.js';
import {
  DEFAULT_VOLUME, DEFAULT_VOICE_URI, buildJarvisUtterance, englishVoices, findVoiceByKey,
  normalizePrefs, normalizeVolume, parseVoiceCommand, pickJarvisVoice, voiceKey
} from './jarvis-voice.js';

const PREFS_KEY = 'meadow_jarvis_prefs_v1';
const DEFAULT_PLACEHOLDER = 'Ask Jarvis or tell it what to do…';
const DEFAULT_HINT = 'Try “brief me”, “open my biology course”, “what’s my next biology lesson?” or “help” — or tap the mic.';

function loadPrefs() {
  try { return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {}; } catch { return {}; }
}
function savePrefs(prefs) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* ignore */ }
}
function fingerprint(value) {
  let str;
  try { str = JSON.stringify(value) || ''; } catch { return 'unserializable'; }
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `${str.length}:${(h >>> 0).toString(16)}`;
}

const WELCOME = 'At your service. I speak with a calm British AI-butler voice; set my voice and volume in the bar above, or say “volume 70” or “change your voice”.\nTell me what to do in Meadow — add, change, log or open things — or ask me anything. Tap the glowing logo to talk straight away, or tap “Jarvis” to open this chat.\nTry “brief me”, “open my biology course”, “open the book The Overstory”, “open Schoology” or “spent $12 on lunch”. Ask “help” for everything, “help with course” for the biology course commands or “help with ai” for AI examples.\nWith AI on, I use AI first for every request — to understand your words, carry it out in your planner, or answer it. Turn AI off in Settings → Jarvis AI and basic planner commands still run locally.';

export function createJarvis(ctx) {
  const doc = document;
  let root = doc.getElementById('assistant-root');
  if (!root) { root = doc.createElement('div'); root.id = 'assistant-root'; doc.body.appendChild(root); }

  const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition || null) : null;
  const prefs = normalizePrefs(loadPrefs());

  const chips = [
    'Brief me',
    'Open my biology course',
    'Open Schoology',
    "What's my next biology lesson?",
    'Start my biology review',
    'What should I do next?',
    'Add task study biology tomorrow at 5pm',
    'How much did I spend today?',
    'Quiz me',
    'Customize today',
    'Switch the animation',
    'Play the demo mix'
  ];

  root.innerHTML = `
    <div class="jarvis-layer">
      <div class="jarvis-fab" role="group" aria-label="Jarvis assistant">
        <button class="jarvis-fab-logo" type="button" data-jarvis="talk" aria-label="Talk to Jarvis with your voice" title="Tap the logo to talk to Jarvis">
          <span class="jarvis-fab-orb">${icon('sparkle', 'ic-sm')}</span>
        </button>
        <button class="jarvis-fab-text" type="button" data-jarvis="toggle" aria-label="Open Jarvis chat" aria-expanded="false" title="Open Jarvis chat">Jarvis</button>
        <span class="jarvis-fab-status" role="status" aria-live="polite">Listening…</span>
      </div>
      <section class="jarvis-panel" role="dialog" aria-label="Jarvis assistant" aria-modal="false">
        <header class="jarvis-head">
          <span class="jarvis-orb">${icon('sparkle')}</span>
          <div class="jarvis-head-copy"><span class="eyebrow">Meadow assistant <span class="jarvis-ai-pill" data-jarvis="ai-pill" hidden></span></span><h2 class="serif">Jarvis</h2></div>
          <button type="button" class="jarvis-icon-btn" data-jarvis="voice" aria-pressed="true" aria-label="Mute spoken replies" title="Spoken replies">${icon('volume', 'ic-sm')}</button>
          <button type="button" class="jarvis-icon-btn" data-jarvis="close" aria-label="Close assistant">${icon('close', 'ic-sm')}</button>
        </header>
        <div class="jarvis-voice-bar" role="group" aria-label="Jarvis voice and volume">
          <label class="jarvis-voice-field">
            <span class="jarvis-voice-label">${icon('sparkle', 'ic-xs')} Voice</span>
            <select class="jarvis-voice-select" data-jarvis="voice-pick" aria-label="Jarvis voice"></select>
          </label>
          <label class="jarvis-volume-field">
            <span class="jarvis-voice-label">Volume</span>
            <input class="jarvis-volume-range" type="range" min="0" max="100" step="1" value="${prefs.volume}" data-jarvis="volume" aria-label="Jarvis volume">
            <output class="jarvis-volume-out" data-jarvis="volume-out">${prefs.volume}%</output>
          </label>
        </div>
        <div class="jarvis-log" role="log" aria-live="polite" aria-label="Conversation"></div>
        <div class="jarvis-chips" aria-label="Example requests">
          ${chips.map((t) => `<button type="button" class="jarvis-chip" data-jarvis="chip" data-text="${esc(t)}">${esc(t)}</button>`).join('')}
        </div>
        <form class="jarvis-form" autocomplete="off">
          <button type="button" class="jarvis-mic" data-jarvis="mic" aria-label="Talk to Jarvis" title="Talk to Jarvis">${icon('mic', 'ic-sm')}</button>
          <label class="sr-only" for="jarvis-input">Message Jarvis</label>
          <input id="jarvis-input" class="jarvis-input" type="text" maxlength="500" placeholder="${DEFAULT_PLACEHOLDER}" autocomplete="off">
          <button type="submit" class="jarvis-send" aria-label="Send">${icon('send', 'ic-sm')}</button>
        </form>
        <p class="jarvis-hint">${DEFAULT_HINT}</p>
      </section>
    </div>`;

  const layer = root.querySelector('.jarvis-layer');
  const fabText = root.querySelector('.jarvis-fab-text');
  const logEl = root.querySelector('.jarvis-log');
  const inputEl = root.querySelector('.jarvis-input');
  const formEl = root.querySelector('.jarvis-form');
  const micBtn = root.querySelector('.jarvis-mic');
  const voiceBtn = root.querySelector('[data-jarvis="voice"]');
  const voiceSelect = root.querySelector('[data-jarvis="voice-pick"]');
  const volumeInput = root.querySelector('[data-jarvis="volume"]');
  const volumeOut = root.querySelector('[data-jarvis="volume-out"]');
  const hintEl = root.querySelector('.jarvis-hint');
  const aiPill = root.querySelector('[data-jarvis="ai-pill"]');

  let messages = [];
  let pending = null;
  let chatEpoch = 0;
  let isOpen = false;
  let listening = false;
  let rec = null;
  let micBase = '';
  let recognizeToken = 0;

  function currentVoices() {
    try { return speechSupported && typeof window.speechSynthesis.getVoices === 'function' ? window.speechSynthesis.getVoices() : []; } catch { return []; }
  }
  function voiceAudible() { return !!prefs.voice && prefs.volume > 0; }
  function applyPrefs(next) {
    Object.assign(prefs, normalizePrefs(next));
    savePrefs(prefs);
    renderVoiceBtn();
    renderVoiceControls();
  }
  function renderVoiceBtn() {
    const on = voiceAudible();
    voiceBtn.innerHTML = icon(on ? 'volume' : 'volumeOff', 'ic-sm');
    voiceBtn.setAttribute('aria-pressed', String(on));
    voiceBtn.setAttribute('aria-label', on ? 'Mute spoken replies' : 'Turn on spoken replies');
    voiceBtn.title = on ? `Spoken replies on · ${prefs.volume}% volume` : prefs.voice ? 'Volume is zero — raise it to hear replies' : 'Spoken replies off';
    if (!speechSupported) {
      voiceBtn.disabled = true;
      voiceBtn.title = 'Spoken replies are not supported in this browser';
    }
  }
  function renderVoiceControls() {
    if (!voiceSelect || !volumeInput || !volumeOut) return;
    const list = englishVoices(currentVoices());
    const current = prefs.voiceURI || DEFAULT_VOICE_URI;
    const opts = [`<option value="${DEFAULT_VOICE_URI}">Auto · JARVIS</option>`];
    let found = current === DEFAULT_VOICE_URI;
    for (const v of list) {
      const key = voiceKey(v);
      if (key === current) found = true;
      opts.push(`<option value="${esc(key)}">${esc(v.name)}${v.lang ? ` · ${esc(v.lang)}` : ''}</option>`);
    }
    if (!found) opts.push(`<option value="${esc(current)}">${esc(prefs.voiceName || 'Saved voice')} (not available here)</option>`);
    voiceSelect.innerHTML = opts.join('');
    voiceSelect.value = current;
    if (voiceSelect.value !== current) voiceSelect.value = DEFAULT_VOICE_URI;
    voiceSelect.disabled = !speechSupported || !list.length;
    voiceSelect.title = list.length ? 'Auto picks the closest British male voice for JARVIS. Choose any English voice to override.' : 'No English voices are loaded yet. Auto uses the system voice with the JARVIS pitch and pace.';
    volumeInput.value = String(prefs.volume);
    volumeInput.disabled = !speechSupported;
    volumeOut.textContent = `${prefs.volume}%`;
  }
  function updateListeningUi() {
    layer.classList.toggle('is-listening', listening);
    micBtn.classList.toggle('listening', listening);
    micBtn.setAttribute('aria-pressed', String(listening));
    micBtn.setAttribute('aria-label', listening ? 'Stop listening' : 'Talk to Jarvis');
    micBtn.title = listening ? 'Stop listening' : (SR ? 'Talk to Jarvis' : 'Voice input is not available in this browser');
    const aiOn = aiReady(loadAiConfig());
    inputEl.placeholder = listening ? 'Listening… speak now' : (aiOn ? 'Ask anything or tell Jarvis what to do…' : DEFAULT_PLACEHOLDER);
    hintEl.textContent = listening ? 'Listening… tap the mic to stop.' : (SR
      ? (aiOn ? 'Try “open the book …”, “brief me” or ask anything — or tap the mic.' : DEFAULT_HINT)
      : 'Voice input needs Chrome, Edge or Safari. You can type instead.');
  }

  function stopSpeaking() {
    try { if (speechSupported) window.speechSynthesis.cancel(); } catch { /* ignore */ }
  }
  function speak(text) {
    if (!voiceAudible() || !speechSupported) return;
    const config = buildJarvisUtterance(text, prefs.volume);
    if (!config.text) return;
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(config.text);
      u.lang = config.lang;
      u.rate = config.rate;
      u.pitch = config.pitch;
      u.volume = config.volume;
      const voice = pickJarvisVoice(currentVoices(), prefs.voiceURI);
      if (voice) {
        u.voice = voice;
        if (voice.lang) u.lang = voice.lang;
      }
      synth.speak(u);
    } catch { /* ignore */ }
  }

  function findUndoTarget() {
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (msg.role === 'jarvis' && msg.undo && !msg.undone && !msg.expired) {
        return { idx: i, stale: msg.undo.afterFp !== fingerprint(ctx.getState()) };
      }
    }
    return null;
  }
  function renderLog() {
    const target = findUndoTarget();
    const latestUndo = target && !target.stale ? target.idx : -1;
    logEl.innerHTML = messages.map((msg, i) => {
      if (msg.typing) return `<div class="jarvis-msg jarvis"><span class="jarvis-msg-orb">${icon('sparkle', 'ic-xs')}</span><div class="jarvis-bubble jarvis-typing" role="status" aria-label="Jarvis is thinking"><i></i><i></i><i></i><span class="sr-only">Thinking…</span></div></div>`;
      if (msg.role === 'user') return `<div class="jarvis-msg user"><div class="jarvis-bubble">${esc(msg.text)}</div></div>`;
      const undoBtn = i === latestUndo ? `<button type="button" class="jarvis-undo" data-jarvis="undo">${icon('undo', 'ic-xs')} Undo</button>` : '';
      const undone = msg.undone ? '<span class="jarvis-undone">Undone</span>' : '';
      return `<div class="jarvis-msg jarvis${msg.intro ? ' intro' : ''}"><span class="jarvis-msg-orb">${icon('sparkle', 'ic-xs')}</span><div class="jarvis-bubble${msg.aiError ? ' ai-error' : ''}">${esc(msg.text)}${undone}${undoBtn}</div></div>`;
    }).join('');
    logEl.scrollTop = logEl.scrollHeight;
  }
  function pushJarvis(text, opts = {}) {
    const entry = { role: 'jarvis', text: String(text || ''), ...opts };
    messages.push(entry);
    renderLog();
    if (!opts.silent) speak(entry.text);
    return entry;
  }
  // Tell the user even when the chat is closed: a toast plus the spoken reply.
  function notify(text, opts = {}) {
    const entry = pushJarvis(text, opts);
    if (!isOpen && typeof ctx.toast === 'function') ctx.toast(entry.text, 'mic');
    return entry;
  }

  function setOpen(open) {
    const wasOpen = isOpen;
    isOpen = !!open;
    layer.classList.toggle('is-open', isOpen);
    fabText.setAttribute('aria-expanded', String(isOpen));
    if (isOpen) {
      if (!messages.length) { messages.push({ role: 'jarvis', text: WELCOME, intro: true }); renderLog(); }
      setTimeout(() => { try { inputEl.focus({ preventScroll: true }); } catch { inputEl.focus(); } }, 60);
    } else {
      stopListening();
      stopSpeaking();
      if (wasOpen) setTimeout(() => { try { fabText.focus({ preventScroll: true }); } catch { fabText.focus(); } }, 0);
    }
  }

  function undoLast() {
    const target = findUndoTarget();
    if (!target) { pushJarvis('There is nothing to undo right now.'); return; }
    if (target.stale) {
      messages.forEach((m) => { if (m.undo && !m.undone) m.expired = true; });
      renderLog();
      pushJarvis('I cannot undo that now because the planner changed after it. Your newer changes are safe.');
      return;
    }
    const msg = messages[target.idx];
    try {
      const snapshot = JSON.parse(msg.undo.snapshot);
      if (ctx.replaceState) ctx.replaceState(snapshot);
      else {
        const live = ctx.getState();
        Object.keys(live).forEach((k) => { delete live[k]; });
        Object.assign(live, snapshot);
        if (ctx.saveState) ctx.saveState();
        if (ctx.renderApp) ctx.renderApp({ preserveScroll: true });
      }
      msg.undone = true;
      pending = null;
      pushJarvis('Undone. The planner is back to how it was before that.');
    } catch (err) {
      console.error('Meadow Jarvis undo error:', err);
      pushJarvis('I could not undo that. You can restore a backup from Settings if needed.');
    }
  }

  function repeatLast() {
    const last = [...messages].reverse().find((m) => m.role === 'jarvis' && m.text);
    if (!last) { pushJarvis('I have not said anything yet.'); return; }
    pushJarvis(last.text);
  }

  function handleVoiceCommand(raw) {
    const res = parseVoiceCommand(raw, prefs, currentVoices());
    if (!res) return false;
    applyPrefs(res.prefs || prefs);
    const silent = !voiceAudible() || res.silent === true;
    notify(res.reply, { silent });
    return true;
  }

  function getAiHistory() {
    return messages
      .filter((m) => m && !m.intro && !m.typing && !m.aiError && m.text && (m.role === 'user' || m.role === 'jarvis'))
      .slice(-8)
      .map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', text: m.text }));
  }

  function makeApi() {
    return {
      perform: (fn, opts) => ctx.perform(fn, opts),
      navigate: (view) => ctx.navigate(view),
      openUrl: (url) => (ctx.openUrl ? ctx.openUrl(url) : null),
      music: ctx.music || null,
      revealWebLink: () => { if (ctx.revealWebLink) ctx.revealWebLink(); },
      getView: () => (ctx.getUi ? ctx.getUi().view : null),
      startBreathing: () => ctx.startBreathing(),
      openTrophies: () => ctx.openModal({ type: 'trophies' }),
      startReview: (id) => { if (ctx.startReview) ctx.startReview(id); },
      exportData: () => { if (ctx.exportData) ctx.exportData(); },
      openReset: () => { if (ctx.openReset) ctx.openReset(); },
      exportCalendar: () => { if (ctx.exportCalendar) ctx.exportCalendar(); },
      openBook: (id) => (ctx.openBook ? ctx.openBook(id) : null),
      openFocusRoom: () => { if (ctx.openFocusRoom) ctx.openFocusRoom(); },
      openBioCourse: (target) => (ctx.openBioCourse ? ctx.openBioCourse(target) : null),
      openTodayWidgets: () => {
        if (ctx.getUi && ctx.getUi().view !== 'today' && ctx.navigate) ctx.navigate('today');
        if (ctx.openModal) ctx.openModal({ type: 'today-widgets' });
      }
    };
  }

  // The AI only picks a Jarvis command; the normal local engine runs it here,
  // with the same validation, undo snapshot and pending-question handling.
  function runAiCommands(rawCommands, apiOverride) {
    const api = apiOverride || makeApi();
    const list = (Array.isArray(rawCommands) ? rawCommands : [rawCommands])
      .map((c) => String(c || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .slice(0, 5);
    let before = null;
    try { before = JSON.stringify(ctx.getState()); } catch { /* ignore */ }
    const state = ctx.getState();
    const replies = [];
    let changed = false;
    let undoable = true;
    let pendingNext = null;
    let failed = false;
    let blocked = false;
    let detail = '';
    let completed = 0;
    for (const cmd of list) {
      if (!isAllowedAiCommand(cmd)) {
        console.warn('Meadow Jarvis AI blocked an unsupported command:', cmd);
        failed = true; blocked = true; break;
      }
      let r;
      try { r = processAssistantText(cmd, { state, pending: null, api }); }
      catch (err) { console.error('Meadow Jarvis AI action error:', err); failed = true; break; }
      if (!r || r.understood === false) { failed = true; detail = String(r?.reply || '').trim(); break; }
      if (r.changed) changed = true;
      if (r.undoable === false) undoable = false;
      if (r.reply) replies.push(String(r.reply).trim());
      if (commandNeedsRepair(cmd, r.reply, !!r.changed)) {
        failed = true; detail = String(r.reply || '').trim(); break;
      }
      completed += 1;
      if (r.pending) { pendingNext = r.pending; break; }
    }
    if (failed) {
      if (blocked) {
        replies.push(completed
          ? 'I could not do the rest. For a full reset, restore, import or sign-in, use Settings.'
          : 'I cannot do that in the planner. For a full reset, restore, import or sign-in, use Settings.');
      } else if (!replies.length) {
        replies.push('I could not do that yet. Try saying it another way, like “open the book The Overstory” or “add task study biology tomorrow at 5pm”.');
      } else if (completed > 0) {
        replies.push('I could not do the rest. Try saying it another way.');
      }
    }
    return {
      reply: replies.filter(Boolean).join('\n').trim() || 'Done.',
      changed, undoable, pending: pendingNext, snapshot: before, failed, blocked, detail
    };
  }

  function createLocalEntry(rawText, { snapshot, api, alternatives = [], pendingOverride, aiCfg } = {}) {
    const state = ctx.getState();
    const pendingIn = pendingOverride !== undefined ? pendingOverride : pending;
    let res = processAssistantText(rawText, { state, pending: pendingIn, api });
    let usedText = rawText;
    // Voice often returns a few guesses. If the first one made no sense, try the others.
    if (res.understood === false && !res.changed && alternatives.length) {
      for (const alt of alternatives) {
        let attempt;
        try { attempt = processAssistantText(alt, { state, pending: pendingIn, api }); } catch { continue; }
        if (attempt && attempt.understood !== false) { res = attempt; usedText = alt; break; }
      }
    }
    if (usedText !== rawText) {
      const bubble = [...messages].reverse().find((m) => m.role === 'user');
      if (bubble) { bubble.text = usedText; renderLog(); }
    }
    pending = res.pending || null;
    let replyText = res.reply || 'Done.';
    if (res.understood === false && !res.changed && aiCfg && aiCfg.provider !== 'off' && !aiReady(aiCfg)) {
      const keyProvider = AI_PROVIDERS[aiCfg.provider];
      replyText += ` AI answers are set to ${keyProvider.name} but need an API key. Add your free ${keyProvider.short} key in Settings → Jarvis AI, or pick Free AI (no key).`;
    }
    const entry = { role: 'jarvis', text: replyText };
    if (res.changed && res.undoable !== false && snapshot) entry.undo = { snapshot, afterFp: fingerprint(ctx.getState()) };
    if (res.changed) {
      if (ctx.afterChange) ctx.afterChange();
      else if (ctx.renderApp) ctx.renderApp({ preserveScroll: true });
    }
    return { res, entry };
  }

  function showJarvisEntry(entry) {
    messages.push(entry);
    renderLog();
    speak(entry.text);
    // Voice commands can arrive while the chat is closed: show the reply as a toast too.
    if (!isOpen && typeof ctx.toast === 'function') {
      const brief = entry.text.length > 140 ? `${entry.text.slice(0, 140)}…` : entry.text;
      ctx.toast(brief, 'mic');
    }
  }

  async function askAiAndReply(question, history, opts = {}) {
    const epoch = chatEpoch;
    pending = null;
    const typing = { role: 'jarvis', typing: true, text: '' };
    messages.push(typing);
    renderLog();
    let out;
    try {
      out = await askJarvisAi({ text: question, state: ctx.getState(), history });
    } catch (err) {
      console.error('Meadow Jarvis AI error:', err);
      out = { ok: false, code: 'unknown', error: 'Something went sideways while asking the AI. Please try again.' };
    }
    if (epoch !== chatEpoch) return out;

    let run = null;
    if (out && out.ok && out.mode === 'commands' && Array.isArray(out.commands) && out.commands.length) {
      run = runAiCommands(out.commands, opts.api);
      // One repair retry when the AI chose a command that did nothing, using the app's own error.
      if (run.failed && !run.changed && opts.allowRepair !== false) {
        const repairText = buildRepairQuestion(question, out.commands, run.detail || run.reply, { blocked: !!run.blocked });
        let retry = null;
        try { retry = await askJarvisAi({ text: repairText, state: ctx.getState(), history }); }
        catch (err) { console.error('Meadow Jarvis AI repair error:', err); }
        if (epoch !== chatEpoch) return retry || out;
        if (retry && retry.ok && retry.mode === 'commands' && Array.isArray(retry.commands) && retry.commands.length) {
          const run2 = runAiCommands(retry.commands, opts.api);
          if (!run2.failed || run2.changed) run = run2;
        } else if (retry && retry.ok && retry.mode === 'answer' && String(retry.text || '').trim()) {
          out = { ...retry, ok: true, mode: 'answer', text: String(retry.text).trim() };
          run = null;
        }
      }
    }

    try {
      const idx = messages.indexOf(typing);
      if (idx >= 0) messages.splice(idx, 1);
      let entry;
      if (out && out.ok && run) {
        entry = { role: 'jarvis', text: run.reply, ai: true };
        if (run.changed && run.undoable !== false && run.snapshot) entry.undo = { snapshot: run.snapshot, afterFp: fingerprint(ctx.getState()) };
        pending = run.pending || null;
        if (run.changed) {
          if (ctx.afterChange) ctx.afterChange();
          else if (ctx.renderApp) ctx.renderApp({ preserveScroll: true });
        }
      } else if (out && out.ok) {
        entry = { role: 'jarvis', text: String(out.text || '').trim() || 'I could not get an AI answer right now. Please try again.', ai: true };
      } else {
        // AI unavailable: fall back to the local helper for clear planner commands.
        let fallbackEntry = null;
        if (opts.fallbackText && opts.allowLocalFallback !== false) {
          let fbSnapshot = null;
          try { fbSnapshot = JSON.stringify(ctx.getState()); } catch { /* ignore */ }
          try {
            const fb = createLocalEntry(opts.fallbackText, { snapshot: fbSnapshot, api: opts.api, alternatives: opts.alternatives || [], pendingOverride: opts.pendingBefore ?? null });
            if (fb.res.understood !== false || fb.res.changed) fallbackEntry = fb.entry;
            else pending = opts.pendingBefore ?? null;
          } catch (err) {
            console.error('Meadow Jarvis local fallback error:', err);
            try { if (fbSnapshot && ctx.replaceState && JSON.stringify(ctx.getState()) !== fbSnapshot) ctx.replaceState(JSON.parse(fbSnapshot)); } catch { /* ignore */ }
            pending = null;
          }
        }
        entry = fallbackEntry || { role: 'jarvis', text: out.error || 'I could not get an AI answer right now. Please try again.', ai: true, aiError: true };
      }
      showJarvisEntry(entry);
    } catch (err) {
      console.error('Meadow Jarvis AI display error:', err);
    }
    return out;
  }

  function refreshAiUi() {
    const cfg = loadAiConfig();
    const info = aiStatus(cfg);
    if (aiPill) {
      aiPill.hidden = !info.ready;
      if (info.ready) {
        const p = AI_PROVIDERS[cfg.provider];
        aiPill.textContent = `AI · ${p ? p.short : 'On'}`;
        aiPill.title = info.message;
      }
    }
    if (!listening) updateListeningUi();
  }

  function submitText(raw, opts = {}) {
    const text = String(raw || '').trim();
    if (!text) return;
    if (listening) stopListening();
    stopSpeaking();
    const aiHistory = getAiHistory();
    messages.push({ role: 'user', text });
    renderLog();
    inputEl.value = '';

    const wakeStripped = stripWake(text);
    const stripped = wakeStripped.toLowerCase().replace(/[.!?]+$/, '').trim();
    if (/^(?:undo|undo that|undo this|undo it|undo last|undo the last (?:thing|change|action|command)|undo my last (?:change|action|command)|revert|revert that|revert it|revert the last (?:change|action)|take (?:that|it) back|scratch that|reverse that|put it back|go back)$/.test(stripped)) {
      undoLast();
      return;
    }
    if (/^(?:say (?:that|it) again|repeat|repeat that|repeat it|repeat (?:the )?last(?: thing)?|what did you say|read (?:that|it) again|come again|pardon)$/.test(stripped)) {
      repeatLast();
      return;
    }
    if (/^(?:be quiet|quiet|silence|stop talking|mute|mute yourself|turn (?:your )?voice off|voice off|no talking|shush)$/.test(stripped)) {
      if (prefs.voice) {
        applyPrefs({ ...prefs, voice: false }); stopSpeaking();
        pushJarvis('Spoken replies are off. Say “start talking” or tap the speaker icon to turn them back on.', { silent: true });
      } else pushJarvis('Spoken replies are already off.', { silent: true });
      return;
    }
    if (/^(?:unmute|start talking|speak(?: to me)?|turn (?:your )?voice on|voice on|spoken replies on)$/.test(stripped)) {
      if (!prefs.voice || prefs.volume <= 0) {
        const vol = prefs.volume > 0 ? prefs.volume : DEFAULT_VOLUME;
        applyPrefs({ ...prefs, voice: true, volume: vol });
        pushJarvis(`Spoken replies are on at ${vol} percent.`);
      } else pushJarvis('Spoken replies are already on.');
      return;
    }
    if (handleVoiceCommand(stripped)) return;
    const state = ctx.getState();
    let snapshot = null;
    try { snapshot = JSON.stringify(state); } catch { /* ignore */ }
    const api = makeApi();
    const alternatives = opts && Array.isArray(opts.alternatives)
      ? [...new Set(opts.alternatives.map((a) => String(a || '').trim()).filter((a) => a && a !== text))].slice(0, 8)
      : [];
    const aiCfg = loadAiConfig();
    const route = chooseJarvisEngine(wakeStripped, aiCfg);
    if (route === 'ask-ai') {
      pending = null;
      const aiQuestion = parseAiPrefix(wakeStripped);
      if (!aiQuestion) { pushJarvis('What would you like to ask or do? You can say “ask ai explain photosynthesis” or “ask ai to open the book The Overstory”.'); return; }
      if (aiCfg.provider === 'off') { pushJarvis('AI answers are off. Turn them on in Settings → Jarvis AI, then ask me again.'); return; }
      if (!aiReady(aiCfg)) {
        const p = AI_PROVIDERS[aiCfg.provider];
        pushJarvis(`AI answers need an API key. Add your free ${p ? p.short : 'AI'} key in Settings → Jarvis AI, or pick Free AI (no key).`);
        return;
      }
      askAiAndReply(aiQuestion, aiHistory, { api });
      return;
    }
    if (/^(?:clear (?:the )?(?:chat|conversation|history|messages)|reset (?:the )?(?:chat|conversation)|new conversation|start (?:a )?new conversation|fresh start)$/.test(stripped)) {
      messages = []; pending = null; chatEpoch += 1; renderLog();
      pushJarvis('Fresh start. What can I do for you?');
      return;
    }

    // Help text stays local and never changes planner data.
    if (/^(?:help|what can you do|what can i (?:say|ask|do)|commands?|show (?:me )?(?:the )?commands|how do i use (?:you|this)|what do you do)(?:\s+(?:with|for|on|about)\s+[a-z][a-z\s]*)?\??$/i.test(stripped)) {
      const helpRes = processAssistantText(text, { state, pending: null, api });
      if (helpRes && helpRes.understood !== false && helpRes.reply) {
        showJarvisEntry({ role: 'jarvis', text: helpRes.reply });
        return;
      }
    }

    // One Jarvis brain: when AI is on, every normal request goes to it first.
    // The local engine runs its chosen command, and is the fallback if AI fails or is off.
    if (route === 'ai') {
      const pendingBefore = pending;
      askAiAndReply(text, aiHistory, { api, fallbackText: text, pendingBefore, alternatives });
      return;
    }

    let entry;
    try {
      entry = createLocalEntry(text, { snapshot, api, alternatives, aiCfg }).entry;
    } catch (err) {
      console.error('Meadow Jarvis error:', err);
      try {
        if (snapshot && ctx.replaceState && JSON.stringify(ctx.getState()) !== snapshot) ctx.replaceState(JSON.parse(snapshot));
      } catch { /* ignore */ }
      pending = null;
      entry = { role: 'jarvis', text: 'Something went sideways, so I stopped. Nothing was changed. Please try again.' };
    }
    showJarvisEntry(entry);
  }

  function handleVoiceError(code) {
    const map = {
      'not-allowed': 'Microphone access is blocked. Allow the microphone in your browser settings to talk to me.',
      'service-not-allowed': 'Microphone access is blocked. Allow the microphone in your browser settings to talk to me.',
      'no-speech': 'I did not hear anything. Tap the logo and try again.',
      'audio-capture': 'I could not find a microphone.',
      'network': 'Voice input needs a network connection in this browser. You can type instead.',
      'language-not-supported': 'Voice input does not support this language in this browser. You can type instead.',
      'bad-grammar': 'Voice input could not catch that. Please try again.'
    };
    notify(map[code] || 'Voice input stopped. Please try again or type instead.');
  }
  function stopListening() {
    recognizeToken += 1;
    if (rec) {
      try { rec.onresult = null; rec.onerror = null; rec.onend = null; if (rec.abort) rec.abort(); else rec.stop(); } catch { /* ignore */ }
      rec = null;
    }
    listening = false;
    updateListeningUi();
  }
  function combine(base, extra) {
    const b = String(base || '').trim(), e = String(extra || '').trim();
    return b && e ? `${b} ${e}` : (e || b);
  }
  function startListening({ fresh = false } = {}) {
    if (!SR) { notify('Voice input is not available in this browser. Chrome, Edge or Safari support it. You can type instead.'); return; }
    if (listening) { stopListening(); return; }
    stopSpeaking();
    const token = ++recognizeToken;
    let recognition;
    try { recognition = new SR(); } catch { notify('Voice input could not start in this browser. You can type instead.'); return; }
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 5;
    rec = recognition;
    listening = true;
    micBase = fresh ? '' : inputEl.value.trim();
    let finalParts = [];
    let errorCode = null;
    updateListeningUi();
    recognition.onresult = (ev) => {
      if (token !== recognizeToken) return;
      finalParts = [];
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (!r) continue;
        if (r.isFinal) {
          const alts = [];
          for (let k = 0; k < r.length && k < 5; k++) {
            const t = r[k] && r[k].transcript ? String(r[k].transcript) : '';
            if (t && !alts.includes(t)) alts.push(t);
          }
          finalParts.push({ main: alts[0] || '', alts });
        } else {
          interim += r[0] ? r[0].transcript : '';
        }
      }
      const finalSoFar = finalParts.map((p) => p.main).join('');
      inputEl.value = combine(micBase, finalSoFar || interim);
    };
    recognition.onerror = (ev) => { errorCode = (ev && ev.error) || 'unknown'; };
    recognition.onend = () => {
      if (token !== recognizeToken) return;
      rec = null;
      listening = false;
      updateListeningUi();
      const finalText = finalParts.map((p) => p.main).join('');
      const combined = combine(micBase, finalText).trim();
      const alternatives = [];
      if (finalParts.length === 1) {
        for (const a of finalParts[0].alts) alternatives.push(combine(micBase, a));
      } else if (finalParts.length > 1) {
        for (let idx = 0; idx < finalParts.length; idx++) {
          const part = finalParts[idx];
          for (const a of part.alts) {
            if (a === part.main) continue;
            const merged = finalParts.map((p, j) => (j === idx ? a : p.main)).join('');
            alternatives.push(combine(micBase, merged));
          }
        }
      }
      inputEl.value = micBase;
      if (errorCode && errorCode !== 'aborted') { handleVoiceError(errorCode); return; }
      if (combined) submitText(combined, { alternatives });
      else if (!micBase) notify('I did not catch that. Tap the logo and try again.');
    };
    try { recognition.start(); } catch {
      rec = null; listening = false; updateListeningUi();
      notify('Voice input could not start right now. Please try again or type instead.');
    }
  }
  // The logo starts voice input straight away. The chat stays closed unless voice cannot work.
  function talkFromLogo() {
    if (!SR) {
      setOpen(true);
      pushJarvis('Voice input is not available in this browser. Chrome, Edge or Safari support it. You can type instead.');
      return;
    }
    if (listening) { stopListening(); return; }
    startListening({ fresh: !isOpen });
  }
  function toggleVoice() {
    if (!speechSupported) { pushJarvis('Spoken replies are not available in this browser. You can still chat by text.'); return; }
    const turningOn = !prefs.voice || prefs.volume <= 0;
    applyPrefs({ ...prefs, voice: turningOn, volume: turningOn && prefs.volume <= 0 ? DEFAULT_VOLUME : prefs.volume });
    if (!turningOn) stopSpeaking();
  }

  root.addEventListener('click', (e) => {
    const el = e.target.closest?.('[data-jarvis]');
    if (!el) return;
    const act = el.dataset.jarvis;
    e.preventDefault();
    if (act === 'toggle') setOpen(!isOpen);
    else if (act === 'talk') talkFromLogo();
    else if (act === 'close') setOpen(false);
    else if (act === 'mic') { if (isOpen) startListening(); }
    else if (act === 'voice') toggleVoice();
    else if (act === 'undo') undoLast();
    else if (act === 'chip') submitText(el.dataset.text || '');
  });
  formEl.addEventListener('submit', (e) => { e.preventDefault(); submitText(inputEl.value); });
  if (voiceSelect) voiceSelect.addEventListener('change', () => {
    const uri = voiceSelect.value || DEFAULT_VOICE_URI;
    const chosen = findVoiceByKey(currentVoices(), uri);
    applyPrefs({ ...prefs, voiceURI: uri, voiceName: chosen ? chosen.name : '', voice: true, volume: prefs.volume > 0 ? prefs.volume : DEFAULT_VOLUME });
    speak('At your service. This is how I sound.');
  });
  if (volumeInput) {
    volumeInput.addEventListener('input', () => {
      const v = normalizeVolume(volumeInput.value);
      prefs.volume = v;
      if (v > 0) prefs.voice = true;
      if (volumeOut) volumeOut.textContent = `${v}%`;
      savePrefs(prefs);
      renderVoiceBtn();
    });
    volumeInput.addEventListener('change', () => { savePrefs(prefs); });
  }
  if (speechSupported) {
    const synth = window.speechSynthesis;
    try { if (typeof synth.getVoices === 'function') synth.getVoices(); } catch { /* ignore */ }
    const refreshVoices = () => renderVoiceControls();
    try {
      if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', refreshVoices);
      else synth.onvoiceschanged = refreshVoices;
    } catch { /* ignore */ }
  }
  // Capture phase: if a modal is open, Escape belongs to the modal. The chat stays open.
  doc.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (doc.querySelector('.modal-overlay')) return;
    if (isOpen) setOpen(false);
    else if (listening) stopListening();
  }, true);

  savePrefs(prefs);
  renderVoiceBtn();
  renderVoiceControls();
  refreshAiUi();
  renderLog();

  return {
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!isOpen),
    talk: () => talkFromLogo(),
    submit: submitText,
    clearHistory: () => { messages = []; pending = null; chatEpoch += 1; renderLog(); },
    refreshAiUi,
    get isOpen() { return isOpen; },
    get isListening() { return listening; },
    get voicePrefs() { return { ...prefs }; }
  };
}
