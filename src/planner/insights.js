// Meadow Planner — weekly insights and the shareable week-in-review card.
// The numbers are pure functions (easy to test); only drawWeekCard touches a canvas.
import {
  weekKeys, startOfWeek, addDays, dateKey, todayKey, fmtDate, fmtNum, pct, fmtMoney, fmtMoneyShort,
  monthKey, monthExpenses, weekWorkouts, weekStudyMinutes, habitDone, habitStreak, computeStreak,
  EXPENSE_CATEGORIES
} from './core.js';

const MOOD_LABELS = { 1: 'Low', 2: 'Tender', 3: 'Okay', 4: 'Good', 5: 'Bright' };
const DAY_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function moodWord(level) {
  const n = Math.max(1, Math.min(5, Math.round(Number(level) || 3)));
  return MOOD_LABELS[n] || 'Okay';
}

export function formatMinutes(total) {
  const mins = Math.max(0, Math.round(Number(total) || 0));
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60), m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function sum(nums) {
  return (nums || []).reduce((n, v) => n + (Number(v) || 0), 0);
}

export function weekRangeLabel(keys) {
  if (!keys || !keys.length) return '';
  const start = keys[0], end = keys[keys.length - 1];
  const a = fmtDate(start, { month: 'short', day: 'numeric' });
  const y = fmtDate(end, { year: 'numeric' });
  if (String(start).slice(0, 4) === String(end).slice(0, 4)) {
    if (start.slice(0, 7) === end.slice(0, 7)) return `${fmtDate(start, { month: 'short', day: 'numeric' })} – ${fmtDate(end, { day: 'numeric' })}, ${y}`;
    return `${a} – ${fmtDate(end, { month: 'short', day: 'numeric' })}, ${y}`;
  }
  return `${fmtDate(start, { month: 'short', day: 'numeric', year: 'numeric' })} – ${fmtDate(end, { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

function taskDoneKey(t) {
  if (!t || !t.done) return null;
  const raw = t.completedAt;
  const stamp = typeof raw === 'number' ? raw : (typeof raw === 'string' ? Date.parse(raw) : NaN);
  if (Number.isFinite(stamp)) return dateKey(new Date(stamp));
  return t.due || null;
}

function moodAverage(entries) {
  const moods = (entries || []).map((e) => Number(e.mood)).filter((n) => n >= 1 && n <= 5);
  const energies = (entries || []).map((e) => Number(e.energy)).filter((n) => n >= 1 && n <= 5);
  return {
    moodAvg: moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : null,
    energyAvg: energies.length ? energies.reduce((a, b) => a + b, 0) / energies.length : null,
    moodCheckins: moods.length
  };
}

/** Everything the Insights view and the share card need, in one tidy object. */
export function buildWeekSummary(state, date = new Date()) {
  const s = state || {};
  const profile = s.profile || {};
  const keys = weekKeys(date);
  const keySet = new Set(keys);
  const today = todayKey();
  const elapsedKeys = keys.filter((k) => k <= today);
  const currency = profile.currency || 'USD';

  const tasks = s.tasks || [];
  const doneWeek = tasks.filter((t) => { const k = taskDoneKey(t); return k && keySet.has(k); });
  const tasksDone = doneWeek.length;
  const tasksDoneToday = doneWeek.filter((t) => taskDoneKey(t) === today).length;
  const tasksOpenDueToday = tasks.filter((t) => !t.done && t.due === today).length;

  const habits = s.habits || [];
  const habitTicks = elapsedKeys.reduce((n, k) => n + habits.filter((h) => habitDone(h, k)).length, 0);
  const habitPossible = habits.length * elapsedKeys.length;
  const habitDays = elapsedKeys.filter((k) => habits.some((h) => habitDone(h, k))).length;
  let bestHabit = null;
  for (const h of habits) {
    const streak = habitStreak(h);
    if (streak > 0 && (!bestHabit || streak > bestHabit.streak)) bestHabit = { name: h.name || 'Ritual', streak };
  }

  const studySessions = (s.studySessions || []).filter((x) => keySet.has(x.date));
  const studyMin = weekStudyMinutes(s.studySessions || [], date);
  const studyGoal = Number(profile.weeklyStudyGoal) || 300;
  const subjectTotals = {};
  for (const x of studySessions) subjectTotals[x.subject || 'Other'] = (subjectTotals[x.subject || 'Other'] || 0) + (Number(x.minutes) || 0);
  const topSubject = Object.entries(subjectTotals).sort((a, b) => b[1] - a[1])[0]?.[0] || '';

  const workoutList = weekWorkouts(s.workouts || [], date);
  const workoutGoal = Number(profile.weeklyGymGoal) || 4;
  const workoutMin = sum(workoutList.map((w) => w.durationMin));

  const pagesMap = s.booksPagesLog || {};
  const pagesWeek = sum(keys.map((k) => pagesMap[k]));
  const books = s.books || [];
  const booksGoal = Number(profile.booksGoal) || 12;
  const finishedThisYear = books.filter((b) => b.status === 'finished' && String(b.finishedAt || '').startsWith(String(date.getFullYear()))).length;
  const readingBooks = books.filter((b) => b.status === 'reading').map((b) => {
    const total = Math.max(1, Number(b.totalPages) || 1);
    const current = Math.min(total, Number(b.currentPage) || 0);
    return { id: b.id, title: b.title || 'Untitled', current, total, pct: pct(current, total), color: b.color || '#71875f' };
  });

  const journalWeek = (s.journal || []).filter((j) => keySet.has(j.date));
  const nowMood = moodAverage(journalWeek);
  const prevKeys = new Set(weekKeys(addDays(startOfWeek(date), -7)));
  const prevMood = moodAverage((s.journal || []).filter((j) => prevKeys.has(j.date)));
  const gratitude = [...journalWeek].sort((a, b) => String(b.date).localeCompare(String(a.date))).find((j) => String(j.gratitude || '').trim())?.gratitude || '';

  const month = monthKey(date);
  const monthList = monthExpenses(s.expenses || [], month);
  const spentMonth = sum(monthList.map((e) => e.amount));
  const weekSpent = sum((s.expenses || []).filter((e) => keySet.has(e.date)).map((e) => e.amount));
  const byCategory = {};
  for (const e of monthList) byCategory[e.category] = (byCategory[e.category] || 0) + (Number(e.amount) || 0);
  const topCatEntry = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0];
  const topCategory = topCatEntry ? { label: EXPENSE_CATEGORIES[topCatEntry[0]]?.label || 'Other', amount: topCatEntry[1] } : null;
  const budget = Number(profile.monthlyBudget) || 0;

  const dailyStudy = keys.map((k) => sum((s.studySessions || []).filter((x) => x.date === k).map((x) => x.minutes)));
  const dailyHabits = keys.map((k) => habits.filter((h) => habitDone(h, k)).length);

  const wins = (tasksDone >= 3 ? 1 : 0) + (habitPossible && habitTicks / habitPossible >= 0.6 ? 1 : 0) + (workoutList.length >= workoutGoal ? 1 : 0) + (studyMin >= studyGoal ? 1 : 0);
  const anything = tasksDone || habitTicks || workoutList.length || studyMin || pagesWeek || nowMood.moodCheckins;
  let headline = 'Small steps, still counting.';
  if (!anything) headline = 'A fresh week, full of room.';
  else if (wins >= 3) headline = 'A full week, gently built.';
  else if (wins >= 1) headline = 'A steady week, taking shape.';

  const observations = [];
  if (tasksDone) observations.push(`You finished ${tasksDone} to-do${tasksDone === 1 ? '' : 's'} this week${tasksOpenDueToday ? `, with ${tasksOpenDueToday} still waiting today` : ''}.`);
  else observations.push(tasksOpenDueToday ? `${tasksOpenDueToday} to-do${tasksOpenDueToday === 1 ? ' is' : 's are'} waiting today. One small step is enough.` : 'No to-dos finished yet this week. There is room for one small step.');
  if (habits.length) {
    if (bestHabit) observations.push(`${bestHabit.name} is your steadiest ritual right now — a ${bestHabit.streak}-day streak.`);
    else if (habitTicks) observations.push(`You kept ${habitTicks} ritual check-in${habitTicks === 1 ? '' : 's'} this week.`);
    else observations.push('Your rituals are waiting for their next tick. A fresh start counts too.');
  }
  if (studyMin > 0) observations.push(`You focused for ${formatMinutes(studyMin)} this week${topSubject ? `, mostly on ${topSubject}` : ''}.`);
  else observations.push('No focus time logged this week yet — even five quiet minutes counts.');
  if (workoutList.length) observations.push(`You moved ${workoutList.length} time${workoutList.length === 1 ? '' : 's'} this week${workoutList.length >= workoutGoal ? ' — weekly goal met.' : `, ${workoutGoal - workoutList.length} from your goal.`}`);
  else observations.push('No workouts logged this week yet. A walk counts too.');
  if (nowMood.moodCheckins) {
    let line = `Your mood averaged ${moodWord(nowMood.moodAvg)} this week`;
    if (prevMood.moodAvg != null) {
      const diff = nowMood.moodAvg - prevMood.moodAvg;
      if (diff >= 0.4) line += ', a little brighter than last week';
      else if (diff <= -0.4) line += ', a little heavier than last week — be gentle with yourself';
      else line += ', steady with last week';
    }
    observations.push(`${line}.`);
  }
  if (spentMonth > 0) observations.push(`You've spent ${fmtMoneyShort(spentMonth, currency)} this month${budget ? ` of ${fmtMoneyShort(budget, currency)}` : ''}${topCategory ? `, mostly on ${topCategory.label.toLowerCase()}` : ''}.`);
  if (pagesWeek > 0) observations.push(`You turned ${fmtNum(pagesWeek)} page${pagesWeek === 1 ? '' : 's'} this week.`);
  else if (readingBooks[0]) observations.push(`“${readingBooks[0].title}” is waiting on your nightstand.`);

  return {
    today, keys, elapsedKeys, daysElapsed: elapsedKeys.length,
    weekStart: keys[0], weekEnd: keys[6], weekLabel: weekRangeLabel(keys),
    currency, profileName: profile.name || '', streak: computeStreak(s),
    headline, observations,
    tasksDone, tasksDoneToday, tasksOpenDueToday,
    habitTicks, habitPossible, habitPct: pct(habitTicks, habitPossible), habitDays, bestHabit,
    habitsCount: habits.length,
    studyMin, studyGoal, topSubject,
    workoutCount: workoutList.length, workoutMin, workoutGoal,
    pagesWeek, readingBooks, finishedThisYear, booksGoal,
    moodAvg: nowMood.moodAvg, energyAvg: nowMood.energyAvg, moodCheckins: nowMood.moodCheckins,
    prevMoodAvg: prevMood.moodAvg, moodLabel: nowMood.moodAvg != null ? moodWord(nowMood.moodAvg) : '', gratitude,
    spentMonth, weekSpent, budget, topCategory,
    dailyStudy, dailyHabits, totalHabits: habits.length
  };
}

/** Twelve-week combined habit heatmap, Monday-first, ending with this week. */
export function habitHeatmap(state, date = new Date(), weeks = 12) {
  const today = todayKey();
  const habits = state?.habits || [];
  const totalHabits = habits.length;
  const start = addDays(startOfWeek(date), -7 * (weeks - 1));
  const days = [];
  for (let i = 0; i < weeks * 7; i++) {
    const key = dateKey(addDays(start, i));
    const future = key > today;
    const count = future || !totalHabits ? 0 : habits.filter((h) => habitDone(h, key)).length;
    const ratio = totalHabits ? count / totalHabits : 0;
    const level = future || !count ? 0 : Math.max(1, Math.ceil(ratio * 4));
    days.push({ key, count, total: totalHabits, ratio, level, future, today: key === today, weekday: i % 7 });
  }
  return { weeks, totalHabits, startKey: dateKey(start), days };
}

export function weeklyStudySeries(sessions, date = new Date(), n = 8) {
  const base = startOfWeek(date);
  const items = [];
  for (let i = n - 1; i >= 0; i--) {
    const ws = addDays(base, -7 * i);
    const set = new Set(weekKeys(ws));
    const minutes = sum((sessions || []).filter((s) => set.has(s.date)).map((s) => s.minutes));
    items.push({ start: dateKey(ws), label: fmtDate(dateKey(ws), { month: 'short', day: 'numeric' }), value: minutes, current: i === 0 });
  }
  const max = Math.max(30, ...items.map((x) => x.value));
  for (const it of items) it.height = it.value ? Math.max(8, Math.round((it.value / max) * 100)) : 3;
  return items;
}

export function weeklyWorkoutSeries(workouts, date = new Date(), n = 8, goal = 4) {
  const base = startOfWeek(date);
  const items = [];
  for (let i = n - 1; i >= 0; i--) {
    const ws = addDays(base, -7 * i);
    const set = new Set(weekKeys(ws));
    const count = (workouts || []).filter((w) => set.has(w.date)).length;
    items.push({ start: dateKey(ws), label: fmtDate(dateKey(ws), { month: 'short', day: 'numeric' }), value: count, current: i === 0 });
  }
  const max = Math.max(1, Number(goal) || 4, ...items.map((x) => x.value));
  for (const it of items) it.height = it.value ? Math.max(8, Math.round((it.value / max) * 100)) : 3;
  return items;
}

/** Plain-text summary for sharing in a message or notes. */
export function buildWeekSummaryText(summary) {
  const s = summary;
  const lines = [
    `My week in Meadow · ${s.weekLabel}`,
    s.headline,
    '',
    `To-dos done: ${s.tasksDone}`,
    `Habits kept: ${s.habitTicks} of ${s.habitPossible}${s.bestHabit ? ` (best streak: ${s.bestHabit.name}, ${s.bestHabit.streak} days)` : ''}`,
    `Workouts: ${s.workoutCount} of ${s.workoutGoal} goal`,
    `Focus time: ${formatMinutes(s.studyMin)} of ${s.studyGoal} min goal`,
    `Pages read: ${fmtNum(s.pagesWeek)}`,
    `Mood: ${s.moodCheckins ? `${s.moodLabel} (${s.moodCheckins} check-in${s.moodCheckins === 1 ? '' : 's'})` : 'not logged yet'}`,
    '',
    ...s.observations.slice(0, 4),
    '',
    'Small things, kept. — Meadow'
  ];
  return lines.join('\n');
}

/* ============================================================
   SHARE CARD (canvas)
   ============================================================ */
function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function wrapWords(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth || !line) line = test;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}

function drawLeafMark(ctx, x, y, size, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = size * 0.125;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const sx = (v) => x + (v / 24) * size;
  const sy = (v) => y + (v / 24) * size;
  ctx.beginPath();
  ctx.moveTo(sx(12), sy(21)); ctx.lineTo(sx(12), sy(9.5));
  ctx.moveTo(sx(12), sy(13.5));
  ctx.bezierCurveTo(sx(7.8), sy(13.5), sx(5.3), sy(11), sx(5.3), sy(6.8));
  ctx.bezierCurveTo(sx(9.5), sy(6.8), sx(12), sy(9.3), sx(12), sy(13.5));
  ctx.moveTo(sx(12), sy(16));
  ctx.bezierCurveTo(sx(16.2), sy(16), sx(18.7), sy(13.5), sx(18.7), sy(9.3));
  ctx.bezierCurveTo(sx(14.5), sy(9.3), sx(12), sy(11.8), sx(12), sy(16));
  ctx.stroke();
  ctx.restore();
}

function setFont(ctx, weight, size, family) {
  ctx.font = `${weight} ${size}px ${family === 'serif' ? '"Instrument Serif", Georgia, "Times New Roman", serif' : 'Inter, Arial, sans-serif'}`;
}

/** Draw the 4:5 share card on a canvas context (1080 × 1350). */
export function drawWeekCard(ctx, summary, width = 1080, height = 1350) {
  const s = summary;
  const ink = '#332a24', ink2 = '#6b5c50', ink3 = '#9c8d80';
  const accent = '#b6603b', surface = '#fffaf3', line = '#eadfd0';
  const statColors = ['#b6603b', '#71875f', '#6c86a3', '#bd8c45', '#bb6f76', '#8c76a3'];
  const pad = 84;
  const contentW = width - pad * 2;

  // Backdrop
  ctx.fillStyle = '#f5eee4';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(182, 96, 59, 0.09)';
  ctx.beginPath(); ctx.arc(width - 20, 10, 330, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(113, 135, 95, 0.10)';
  ctx.beginPath(); ctx.arc(-30, height - 10, 360, 0, Math.PI * 2); ctx.fill();

  // Brand row
  ctx.fillStyle = accent;
  roundRectPath(ctx, pad, 70, 62, 62, 19); ctx.fill();
  drawLeafMark(ctx, pad + 13, 70 + 13, 36, '#fffaf3');
  ctx.fillStyle = ink;
  setFont(ctx, 400, 50, 'serif');
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('Meadow', pad + 82, 120);
  setFont(ctx, 700, 16, 'sans');
  ctx.fillStyle = ink2;
  ctx.textAlign = 'right';
  try { ctx.letterSpacing = '4px'; } catch { /* older browsers */ }
  ctx.fillText('WEEK IN REVIEW', width - pad + 4, 112);
  try { ctx.letterSpacing = '0px'; } catch { /* ignore */ }

  // Date / name line
  ctx.textAlign = 'left';
  setFont(ctx, 600, 23, 'sans');
  ctx.fillStyle = ink2;
  const dateLine = `${s.profileName ? `${s.profileName}’s week · ` : ''}${s.weekLabel}`;
  ctx.fillText(dateLine, pad, 196);

  // Headline (fits up to 2 lines)
  let headSize = 82;
  let headLines = [];
  while (headSize >= 54) {
    setFont(ctx, 400, headSize, 'serif');
    headLines = wrapWords(ctx, s.headline, contentW);
    if (headLines.length <= 2) break;
    headSize -= 4;
  }
  if (headLines.length > 2) {
    headLines = headLines.slice(0, 2);
    headLines[1] = `${headLines[1].replace(/[.,;:]?$/, '')}…`;
  }
  ctx.fillStyle = ink;
  setFont(ctx, 400, headSize, 'serif');
  const headTop = 232;
  const lineH = headSize * 1.0;
  headLines.forEach((line, i) => ctx.fillText(line, pad, headTop + headSize * 0.82 + i * lineH));

  // Gentle subtitle
  setFont(ctx, 400, 24, 'sans');
  ctx.fillStyle = ink2;
  ctx.fillText('A calm look at what you tended this week.', pad, 438);

  // Six stat cards, 2 rows of 3
  const gap = 20;
  const cardW = (contentW - gap * 2) / 3;
  const cardH = 180;
  const statsTop = 482;
  const stats = [
    { label: 'TO-DOS DONE', value: fmtNum(s.tasksDone), sub: s.tasksDone === 1 ? 'to-do finished' : 'to-dos finished' },
    { label: 'HABITS KEPT', value: fmtNum(s.habitTicks), sub: `of ${s.habitPossible} check-ins` },
    { label: 'WORKOUTS', value: fmtNum(s.workoutCount), sub: `of ${s.workoutGoal} goal` },
    { label: 'FOCUS TIME', value: formatMinutes(s.studyMin), sub: `of ${s.studyGoal} min goal` },
    { label: 'PAGES READ', value: fmtNum(s.pagesWeek), sub: 'pages turned' },
    { label: 'MOOD', value: s.moodCheckins ? s.moodLabel : '—', sub: s.moodCheckins ? `avg · ${s.moodCheckins} check-in${s.moodCheckins === 1 ? '' : 's'}` : 'no check-ins yet' }
  ];
  stats.forEach((st, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = pad + col * (cardW + gap);
    const y = statsTop + row * (cardH + gap);
    ctx.fillStyle = surface;
    roundRectPath(ctx, x, y, cardW, cardH, 28); ctx.fill();
    ctx.strokeStyle = line; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = statColors[i];
    ctx.beginPath(); ctx.arc(x + 30, y + 36, 6.5, 0, Math.PI * 2); ctx.fill();
    setFont(ctx, 700, 15, 'sans');
    ctx.fillStyle = ink3; ctx.textAlign = 'left';
    ctx.fillText(st.label, x + 46, y + 42);
    // Fit the big number inside the card
    let vsize = 64;
    setFont(ctx, 400, vsize, 'serif');
    while (ctx.measureText(st.value).width > cardW - 52 && vsize > 34) { vsize -= 3; setFont(ctx, 400, vsize, 'serif'); }
    ctx.fillStyle = ink;
    ctx.fillText(st.value, x + 26, y + 128);
    setFont(ctx, 400, 18, 'sans');
    ctx.fillStyle = ink2;
    ctx.fillText(st.sub, x + 26, y + 160);
  });

  // Daily focus rhythm
  const rhythmTop = 906;
  setFont(ctx, 700, 15, 'sans');
  ctx.fillStyle = ink3; ctx.textAlign = 'left';
  try { ctx.letterSpacing = '2.5px'; } catch { /* ignore */ }
  ctx.fillText('DAILY FOCUS', pad, rhythmTop);
  try { ctx.letterSpacing = '0px'; } catch { /* ignore */ }
  setFont(ctx, 500, 19, 'sans');
  ctx.fillStyle = ink2; ctx.textAlign = 'right';
  ctx.fillText(`${formatMinutes(s.studyMin)} this week`, width - pad, rhythmTop);

  const values = (s.dailyStudy || []).slice(0, 7);
  while (values.length < 7) values.push(0);
  const maxVal = Math.max(30, ...values);
  const colW = contentW / 7;
  const barW = 50;
  const baseY = 1088;
  const maxBar = 104;
  // Subtle baseline
  ctx.strokeStyle = 'rgba(51, 42, 36, 0.10)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(pad, baseY + 1); ctx.lineTo(width - pad, baseY + 1); ctx.stroke();
  const todayIdx = (s.keys || []).indexOf(s.today);
  for (let i = 0; i < 7; i++) {
    const v = Number(values[i]) || 0;
    const h = v ? Math.max(10, Math.round((v / maxVal) * maxBar)) : 4;
    const x = pad + i * colW + (colW - barW) / 2;
    const y = baseY - h;
    const key = s.keys?.[i] || '';
    const isToday = i === todayIdx;
    const future = key > s.today;
    if (v) {
      ctx.fillStyle = isToday ? accent : 'rgba(182, 96, 59, 0.38)';
    } else {
      ctx.fillStyle = future ? 'rgba(51, 42, 36, 0.07)' : 'rgba(51, 42, 36, 0.13)';
    }
    roundRectPath(ctx, x, y, barW, h, 12); ctx.fill();
    if (v) {
      setFont(ctx, 600, 16, 'sans');
      ctx.fillStyle = ink2; ctx.textAlign = 'center';
      ctx.fillText(`${v}m`, x + barW / 2, y - 10);
    }
    setFont(ctx, 700, 18, 'sans');
    ctx.fillStyle = isToday ? accent : future ? 'rgba(156, 141, 128, 0.55)' : ink3;
    ctx.textAlign = 'center';
    ctx.fillText(DAY_INITIALS[i], x + barW / 2, baseY + 32);
  }

  // Footer
  ctx.strokeStyle = 'rgba(51, 42, 36, 0.10)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(pad, 1186); ctx.lineTo(width - pad, 1186); ctx.stroke();
  const footerText = s.bestHabit ? `Steadiest ritual: ${s.bestHabit.name} · ${s.bestHabit.streak} day${s.bestHabit.streak === 1 ? '' : 's'}` : 'Small things, kept.';
  ctx.textAlign = 'left';
  ctx.fillStyle = accent;
  ctx.beginPath(); ctx.arc(pad + 7, 1230, 6, 0, Math.PI * 2); ctx.fill();
  setFont(ctx, 600, 20, 'sans');
  ctx.fillStyle = ink2;
  ctx.fillText(footerText.length > 54 ? `${footerText.slice(0, 53)}…` : footerText, pad + 24, 1237);
  ctx.textAlign = 'right';
  setFont(ctx, 500, 18, 'sans');
  ctx.fillStyle = ink3;
  ctx.fillText('meadowplanner.vercel.app', width - pad, 1237);
  ctx.textAlign = 'center';
  setFont(ctx, 400, 27, 'serif');
  try { ctx.font = `italic 400 27px "Instrument Serif", Georgia, serif`; } catch { /* ignore */ }
  ctx.fillStyle = ink3;
  ctx.fillText('life, gently tended', width / 2, 1298);
}

/** Build the share card image and text. Browser only (uses a canvas). */
export async function makeWeekCardPreview(state, date = new Date()) {
  const summary = buildWeekSummary(state, date);
  try {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 600))]);
    }
  } catch { /* use fallback fonts */ }
  const canvas = document.createElement('canvas');
  const width = 1080, height = 1350;
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawWeekCard(ctx, summary, width, height);
  const dataUrl = canvas.toDataURL('image/png');
  return {
    dataUrl,
    width, height,
    summary,
    text: buildWeekSummaryText(summary),
    fileName: `meadow-week-${summary.weekStart}.png`,
    alt: `Week in review for ${summary.weekLabel}: ${summary.tasksDone} to-dos done, ${summary.workoutCount} workouts, ${formatMinutes(summary.studyMin)} of focus time.`
  };
}
