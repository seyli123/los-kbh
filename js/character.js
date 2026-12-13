// My character: from what I did each day to the five stats. Only sums, so it's easy to test. The
// script keeps the facts of each day (log_ in Code.gs), and every browser gets the same stats
// from them.
import { CHARACTER as C, SLEEP_SCORE, STAGES, STREAKS } from './config.js';

const COPENHAGEN = 'Europe/Copenhagen';
// "2026-12-14", in Copenhagen like the script, also when I'm abroad
export const dayOf = (at) => new Date(at).toLocaleDateString('sv-SE', { timeZone: COPENHAGEN });
export const addDays = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);
const weekdayOf = (day) => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday is 0

// The moment a day begins in Copenhagen, as an ISO time
export function startOf(day) {
  const midnight = Date.parse(`${day}T00:00:00Z`);
  // It's 1 or 2 hours ahead of UTC
  return new Date([2, 1].map((hours) => midnight - hours * 3600000).find((at) => dayOf(at) === day)).toISOString();
}

// The script's log, plus what happened here since: { since, days, known }. This browser knows best
// what was finished on the log's own day and later, because it also has what isn't sent yet.
// `done` is everything finished here, `slept` what I tapped for a night, `known` the last day that
// the script has seen.
export function collect({ log, done, slept, today }) {
  const known = log?.date || '';
  const days = {};
  for (const [day, { sleep, off, ...counts }] of Object.entries(log?.days || {})) {
    days[day] = { ...(day < known && counts), ...(sleep && { sleep }), ...(off && { off }) };
  }
  for (const { at, kind } of Object.values(done)) {
    const day = dayOf(at);
    if (!kind || day < known) continue;
    days[day] ||= {};
    days[day][kind] = (days[day][kind] || 0) + 1;
  }
  if (slept && (slept.unsent || !days[slept.day]?.sleep)) days[slept.day] = { ...days[slept.day], sleep: slept.hours };
  return { since: log?.since || Object.keys(days).sort()[0] || today, days, known };
}

const limit = (value) => Math.min(100, Math.max(C.lowest, value));

// Goes through all days since the beginning. `trip` is the one I'm on or that comes next.
export function stats({ since, days, known = '', today, trip = null }) {
  let fitness = C.start;
  let energy = C.start;
  let hustle = C.start;
  let respect = C.start;
  let streak = 0;
  let lastPlan = null;
  let week = null;
  for (let day = since > today ? today : since; day <= today; day = addDays(day, 1)) {
    const facts = days[day] || {};
    const weekday = weekdayOf(day);
    if (!week || weekday === 0) week = { count: 0, away: 0, isWhole: weekday === 0 };
    const isOver = day < today;

    // Two sessions on one day are one gym day. That also covers the same one under two names.
    if (facts.gym) {
      if (week.count < C.gymGoal) fitness = limit(fitness + C.perGym);
      week.count += 1;
    }
    if (facts.off === 'trip') week.away += 1;

    energy = limit(energy + Math.min(facts.meal || 0, C.mealsADay) * C.perMeal);
    if (isOver) energy = C.start + (energy - C.start) * C.energyKept;

    hustle = limit(hustle + (facts.shift ? C.perShift : 0) + Math.min(facts.work || 0, 2) * C.perWork);
    // Not for a day that the script hasn't seen: it could have been a trip.
    const missed = isOver && day <= known && weekday < C.workdays && !facts.shift && !facts.work && !facts.off;
    if (missed) hustle = limit(hustle - C.perMissedShift);

    if (facts.plans) { respect = limit(respect + facts.plans * C.perPlan); lastPlan = day; }
    if (isOver && daysBetween(lastPlan || since, day) > C.quietDays) respect = limit(respect - C.perQuietDay);

    if (isOver && weekday === 6) {
      if (week.count >= C.gymGoal) streak += 1;
      // The week I started in, and one with a trip, can only help.
      else if (week.isWhole && week.away < C.tripPauses) {
        fitness = limit(fitness - (C.gymGoal - week.count) * C.perMissedGym);
        streak = 0;
      }
    }
  }

  const now = days[today] || {};
  const weekday = weekdayOf(today);
  const monday = addDays(today, -weekday);
  const tripDays = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
    .filter((day) => days[day]?.off === 'trip' || (trip && day >= trip.from && day <= trip.to));
  const isPerfect = week.count >= C.gymGoal;
  return {
    fitness, energy, hustle, respect,
    sleep: now.sleep ? sleepScore(now.sleep) : null,
    hours: now.sleep || null,
    stage: STAGES.findLast((stage) => fitness >= stage.from).id,
    week: { count: week.count, goal: C.gymGoal, daysLeft: 7 - weekday - (now.gym ? 1 : 0), isPaused: !isPerfect && tripDays.length >= C.tripPauses },
    streak: streak + (isPerfect ? 1 : 0),
    today: { gym: Boolean(now.gym), meals: now.meal || 0, worked: Boolean(now.shift), off: now.off || (weekday >= C.workdays ? 'weekend' : null) },
    quiet: lastPlan && daysBetween(lastPlan, today),
  };
}

export function sleepScore(hours) {
  const i = SLEEP_SCORE.findIndex(([h]) => hours <= h);
  if (i === 0) return SLEEP_SCORE[0][1];
  if (i < 0) return SLEEP_SCORE.at(-1)[1];
  const [[h1, p1], [h2, p2]] = [SLEEP_SCORE[i - 1], SLEEP_SCORE[i]];
  return p1 + ((hours - h1) / (h2 - h1)) * (p2 - p1);
}

// 0 without a badge, then 1, 2 and 3 for the longer streaks
export const streakLevel = (streak) => STREAKS.filter((weeks) => streak >= weeks).length;

const times = (n) => (n === 1 ? '1 more time' : `${n} more times`);

// The line under each bar: what moves it next. Never what I did wrong.
export function advice(s) {
  return { fitness: aboutGym(s), energy: aboutMeals(s), sleep: aboutSleep(s), hustle: aboutWork(s), respect: aboutFriends(s) };
}
function aboutGym({ week }) {
  const left = week.goal - week.count;
  if (left <= 0) return 'Perfect week. Rest days are free.';
  if (week.isPaused) return 'You’re away, so this week has no goal.';
  if (left > week.daysLeft) return week.daysLeft ? 'Every session still counts this week.' : 'A new week starts tomorrow.';
  return `Hit the gym ${times(left)} this week.`;
}
function aboutMeals({ today }) {
  if (!today.meals) return 'A proper meal tops it up.';
  return today.meals < C.mealsADay ? `${today.meals} proper ${today.meals === 1 ? 'meal' : 'meals'} today. One more tops it up.` : 'Well fed. That’s all for today.';
}
function aboutSleep({ hours }) {
  if (!hours) return 'How’d you sleep?';
  const minutes = Math.round(hours * 60);
  const slept = `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ''} last night.`;
  return `${slept} ${hours < 7 ? '7 to 9 hours fills it up.' : hours <= 9 ? 'Right in the sweet spot.' : 'Well rested.'}`;
}
function aboutWork({ today }) {
  if (today.worked) return 'Clocked out. Nice work today.';
  if (today.off) return today.off === 'weekend' ? 'Weekend. It doesn’t count against you.' : 'Day off. It doesn’t count against you.';
  return 'Complete “Clock in” after 17:00 to raise it.';
}
function aboutFriends({ quiet }) {
  if (quiet === null) return 'Finish a plan with a friend to raise it.';
  if (quiet === 0) return 'You saw someone today.';
  if (quiet <= C.quietDays) return `Last plan: ${quiet === 1 ? 'yesterday' : `${quiet} days ago`}. The next one raises it.`;
  return 'Time to make a plan with someone.';
}
