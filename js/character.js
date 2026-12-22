// My character: from what I did each day to the five stats. Only sums, so it's easy to test. The
// script keeps the facts of each day (log_ in Code.gs), and every browser gets the same stats
// from them.
import { CHARACTER as C, SLEEP_SCORE, STAGES, STREAKS } from './config.js';

const COPENHAGEN = 'Europe/Copenhagen';
// Made once: toLocaleDateString makes a new one on every call, and that was a third of the app's start.
const DAY = new Intl.DateTimeFormat('sv-SE', { timeZone: COPENHAGEN, year: 'numeric', month: '2-digit', day: '2-digit' });
const CLOCK = new Intl.DateTimeFormat('en-GB', { timeZone: COPENHAGEN, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
// "2026-12-14", in Copenhagen like the script, also when I'm abroad
export const dayOf = (at) => {
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? 'Invalid Date' : DAY.format(date);
};
const clockOf = (at) => CLOCK.format(new Date(at));
export const addDays = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);
const weekdayOf = (day) => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday is 0

// The meal that a meal at this moment is: "breakfast" before 11:00, "lunch" until 15:00, "dinner" until
// 22:00, and null after that, when it doesn't count. By the clock in Copenhagen.
export const MEALS = ['breakfast', 'lunch', 'dinner'];
export const MEAL_ENDS = { breakfast: C.breakfastBy, lunch: C.lunchBy, dinner: C.dinnerBy };
export function mealSlot(at) {
  const [hour, minute] = clockOf(at).split(':').map(Number);
  return MEALS.find((meal) => hour + minute / 60 < MEAL_ENDS[meal]) || null;
}

// The moment a day begins in Copenhagen, as an ISO time
export function startOf(day) {
  const midnight = Date.parse(`${day}T00:00:00Z`);
  // It's 1 or 2 hours ahead of UTC
  return new Date([2, 1].map((hours) => midnight - hours * 3600000).find((at) => dayOf(at) === day)).toISOString();
}

// The moment it's `clock` on `day` in Copenhagen, as an ISO time
export function momentOf(day, clock) {
  const [hours, minutes] = clock.split(':').map(Number);
  const at = Date.parse(startOf(day)) + (hours * 60 + minutes) * 60000;
  // On the two days a year the clocks change, the day is an hour shorter or longer.
  return new Date([at, at - 3600000, at + 3600000].find((t) => dayOf(t) === day && clockOf(t) === clock) ?? at).toISOString();
}

// The script's log, plus what happened here since: { since, days, known }. This browser knows best
// what was finished on the log's own day and later, because it also has what isn't sent yet.
// `done` is everything finished here, `slept` what I tapped for a night, `known` the last day that
// the script has seen. `missions` is how many missions I finished that day, like isMissionDone_ in Code.gs.
export const isMission = (id, { reward, kind, dropped }) => !dropped && !/^(gym|meal)-/.test(id) && (reward > 0 || Boolean(kind));
// `boss` is today's from bossDay() in boss.js: { date, status, kind }.
// `hits` are the days with a hit on a loan shark, see hitDays in shark.js.
export function collect({ log, done, slept, today, boss = null, hits = {} }) {
  const known = log?.date || '';
  const days = {};
  for (const [day, { sleep, sleepBy, off, ...counts }] of Object.entries(log?.days || {})) {
    days[day] = { ...(day < known && counts), ...(sleep && { sleep, ...(sleepBy && { sleepBy }) }), ...(off && { off }) };
  }
  for (const [id, finished] of Object.entries(done)) {
    const { at, kind } = finished;
    const day = dayOf(at);
    if (day < known) continue;
    if (isMission(id, finished)) { days[day] ||= {}; days[day].missions = (days[day].missions || 0) + 1; }
    if (!kind) continue;
    days[day] ||= {};
    days[day][kind] = (days[day][kind] || 0) + 1;
    // Which meal it was, from when I logged it. A second one in the same slot is the same meal.
    const slot = kind === 'meal' && mealSlot(at);
    if (slot && !days[day].meals?.includes(slot)) days[day].meals = [...(days[day].meals || []), slot];
  }
  // `from` is "rec" for a night recorded in the safehouse, else it was tapped
  if (slept && (slept.unsent || !days[slept.day]?.sleep)) days[slept.day] = { ...days[slept.day], sleep: slept.hours, sleepBy: slept.from || 'tap' };
  if (boss && boss.date >= known) {
    days[boss.date] = { ...days[boss.date], boss: boss.status, ...(boss.kind && { bossKind: boss.kind }) };
  }
  for (const [day, facts] of Object.entries(hits)) if (day >= known) days[day] = { ...days[day], ...facts };
  return { since: log?.since || Object.keys(days).sort()[0] || today, days, known };
}

const limit = (value) => Math.min(100, Math.max(C.lowest, value));

// A beaten boss gives perBoss Respect instead of what its mission gave (a payment's), not on top
const OWN_RESPECT = { pay: C.perPay, paylate: C.perLatePay, plans: C.perPlan };
export const bossRespect = (facts) => (facts.boss === 'beaten' ? C.perBoss - (OWN_RESPECT[facts.bossKind] || 0) : 0);

// A loan shark: the first hit of a day, and each one that is at 0
export const sharkRespect = (facts) => (facts.hit ? C.perHit : 0) + (facts.free || 0) * C.perFree;

// Goes through all days since the beginning. `trip` is the one I'm on or that comes next. `now` is the
// moment, for Energy; without it, today is over.
export function stats({ since, days, known = '', today, trip = null, now = null }) {
  let fitness = C.start;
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

    hustle = limit(hustle + (facts.shift ? C.perShift : 0) + Math.min(facts.work || 0, 2) * C.perWork);
    // Not for a day that the script hasn't seen: it could have been a trip.
    const missed = isOver && day <= known && weekday < C.workdays && !facts.shift && !facts.work && !facts.off;
    if (missed) hustle = limit(hustle - C.perMissedShift);

    if (facts.plans) { respect = limit(respect + facts.plans * C.perPlan); lastPlan = day; }
    // Payments raise it too, but they aren't time with friends.
    respect = limit(respect + (facts.pay || 0) * C.perPay + (facts.paylate || 0) * C.perLatePay + bossRespect(facts) + sharkRespect(facts));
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

  const facts = days[today] || {};
  const weekday = weekdayOf(today);
  // Energy is only about today. Yesterday has nothing to do with it.
  const meals = MEALS.filter((meal) => facts.meals?.includes(meal));
  const slot = !now || dayOf(now) > today ? null : dayOf(now) < today ? MEALS[0] : mealSlot(now);
  const energy = slot === 'breakfast' && !meals.includes('breakfast') ? C.energyStart : C.energyStart - C.perMeal + meals.length * C.perMeal;
  const monday = addDays(today, -weekday);
  const tripDays = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
    .filter((day) => days[day]?.off === 'trip' || (trip && day >= trip.from && day <= trip.to));
  const isPerfect = week.count >= C.gymGoal;
  return {
    fitness, energy, hustle, respect,
    sleep: facts.sleep ? sleepScore(facts.sleep) : null,
    hours: facts.sleep || null,
    sleepBy: facts.sleep ? facts.sleepBy || null : null, // "rec", "health" or "tap", or null from an older script
    stage: STAGES.findLast((stage) => fitness >= stage.from).id,
    week: { count: week.count, goal: C.gymGoal, isPaused: !isPerfect && tripDays.length >= C.tripPauses },
    streak: streak + (isPerfect ? 1 : 0),
    // `meals` are the slots eaten, `slot` is the one it is now, or null after dinner time
    today: { gym: Boolean(facts.gym), meals, slot, worked: Boolean(facts.shift), off: facts.off || (weekday >= C.workdays ? 'weekend' : null) },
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

const weeks = (n) => `${n} perfect ${n === 1 ? 'week' : 'weeks'}`;
export const streakText = (s) => (s.streak > 0 ? weeks(s.streak) : null);

// The line under each of today's moves. Never what I did wrong. `isTapped` is whether I picked the
// hours of sleep myself, in this browser. Otherwise `sleepBy` says where they came from; an older script
// doesn't say, and then it was Apple Health.
export function advice(s, { isTapped = false } = {}) {
  return { fitness: aboutGym(s), energy: aboutMeals(s), sleep: aboutSleep(s, isTapped), hustle: aboutWork(s), respect: aboutFriends(s) };
}
const aboutGym = ({ week }) => (week.isPaused ? 'You’re away, so this week has no goal.' : `Gym this week: ${week.count}/${week.goal}`);
// "Breakfast skipped · lunch by 15:00"
const clock = (hour) => `${String(hour).padStart(2, '0')}:00`;
const named = (meal) => meal[0].toUpperCase() + meal.slice(1);
function aboutMeals({ today: { meals, slot } }) {
  if (meals.length === MEALS.length) return 'All three meals · full tank';
  if (!slot) return meals.length ? `${meals.length} of 3 meals · kitchen’s closed` : 'Kitchen’s closed · back to 50 tomorrow';
  const next = MEALS[MEALS.indexOf(slot) + 1];
  if (meals.includes(slot)) return `${named(slot)} in · ${next ? `${next} from ${clock(MEAL_ENDS[slot])}` : `${meals.length} of 3 today`}`;
  const now = `${slot} by ${clock(MEAL_ENDS[slot])}`;
  if (slot === 'breakfast') return `${named(now)} · keeps you at 50`;
  const so = meals.length ? `${named(meals.join(' and '))} in` : slot === 'lunch' ? 'Breakfast skipped' : 'Nothing yet';
  return `${so} · ${now}`;
}
const SLEEP_FROM = { rec: ' from the safehouse', tap: ', by tap', health: ' from Health' };
function aboutSleep({ hours, sleepBy }, isTapped) {
  if (!hours) return 'How’d you sleep?';
  const minutes = Math.round(hours * 60);
  const slept = `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ''}`;
  return `${slept}${SLEEP_FROM[isTapped ? 'tap' : sleepBy] || SLEEP_FROM.health} · aim\u00a07–9h`;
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

// How many of today's five moves are done
export const movesDone = (s) => [s.today.gym, s.today.meals.length > 0, s.hours, s.today.worked, s.quiet === 0].filter(Boolean).length;
