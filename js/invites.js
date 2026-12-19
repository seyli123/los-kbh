// Invites: plans from messages, as job offers that I accept or decline, because iOS only sees what comes in
// and never whether I said yes. The script keeps them and what I decided (buildInvites_ in Code.gs). Here is
// what I decided since, which waits in sync.js until the script has it, and the rules for the screen.
//   new    not decided yet
//   in     a normal plans mission, with the same id
//   maybe  asked again the next day at 10:00
//   pass   gone for good
import { addDays, dayOf, startOf } from './character.js';
import { CATEGORIES, CHARACTER, INVITES, MESSAGE_APPS, STATS } from './config.js';
import { kr } from './money.js';
import { read, write } from './storage.js';
import { sampleMissions } from './sample-data.js';
import { getCached, getDecisions, isLive, setDecisions } from './sync.js';

const SEEN_KEYS = { demo: 'missions.offers.seen.demo.v1', live: 'missions.offers.seen.v1' }; // skipped on the screen
const KEEP_SEEN = 200;
const PLAN_TIP = 'Say yes, then show up on time.'; // TIPS.plans in Code.gs

/* ---------- The rules, without storage ---------- */

// The day after a maybe, at 10:00 in Copenhagen
export const maybeAgain = (at) => new Date(Date.parse(startOf(addDays(dayOf(at), 1))) + INVITES.maybeAgain * 3600000).toISOString();

// Over: after its day, or a week after it came without one. Like isExpired_ in Code.gs.
export const isExpired = (invite, today) => (invite.date ? invite.date < today : addDays(invite.received, INVITES.keepDays) <= today);

// The script's invites with what I decided here on top: the ones still to decide, new or maybe, soonest first.
// `decisions` is { id: { status, at, invite } }; `invite` is a copy, for when the script's list doesn't have it
// any more, such as after Undo.
export function withDecisions(invites, decisions, today) {
  const all = new Map(invites.map((invite) => [invite.id, invite]));
  for (const [id, d] of Object.entries(decisions)) if (!all.has(id) && d.invite) all.set(id, d.invite);
  return [...all.values()]
    .map((invite) => {
      const d = decisions[invite.id];
      if (!d) return invite;
      return { ...invite, status: d.status, askAt: d.status === 'maybe' ? maybeAgain(d.at) : null };
    })
    .filter((invite) => ['new', 'maybe'].includes(invite.status) && !isExpired(invite, today))
    .sort((a, b) => soonest(a).localeCompare(soonest(b)));
}
const soonest = (invite) => `${invite.date || '9999'} ${invite.time || '99:99'} ${invite.at}`;

// The screen shows the new ones, and a maybe once its time has come. Not again after I skipped it, unless it's
// a maybe that comes back another day.
export const seenKey = (invite) => `${invite.id} ${invite.status === 'maybe' ? invite.askAt : ''}`;
export const isDue = (invite, now) => invite.status === 'new' || (invite.status === 'maybe' && Boolean(invite.askAt) && Date.parse(invite.askAt) <= now);
export const dueInvites = (invites, now, seen) => invites.filter((invite) => isDue(invite, now) && !seen.includes(seenKey(invite)));

// An invite I'm in on, as the script would send it: a plan, upcoming until its day. null when it's over, or
// more than a week away, like buildUpcoming_.
export function missionOf(invite, today) {
  if (isExpired(invite, today) || (invite.date && invite.date > addDays(today, 7))) return null;
  const time = invite.time || null;
  return {
    id: invite.id, aliases: [], title: invite.title, category: 'plans',
    chapter: !time ? 'anytime' : time < '12:00' ? 'morning' : time < '17:00' ? 'afternoon' : 'evening',
    time, place: invite.place || null, address: invite.address || null, lat: invite.lat || null, lng: invite.lng || null,
    area: invite.area || null, travel: null, cost: invite.cost || null, tip: invite.tip || PLAN_TIP,
    reward: null, bonus: 0, overdue: false, cold: false, dueDate: invite.date || null, activeFrom: invite.date || null,
    payment: false, series: null, source: 'chat', via: invite.via || null,
  };
}

// What it clashes with: a trip that day, work, or something with a time within 2 hours. null when nothing.
// `missions` are the open ones, also the upcoming ones; `shifts` is { from, to, days } from the script.
export function clashOf(invite, { missions = [], trips = [], shifts = null } = {}) {
  if (!invite.date) return null;
  const trip = trips.find((t) => t.from <= invite.date && t.to >= invite.date);
  if (trip) return `Trip to ${trip.place}`;
  if (!invite.time) return null;
  const start = minutes(invite.time);
  const isDuring = (from, to) => start >= minutes(from) && start < minutes(to);
  if (shifts?.days?.includes(invite.date) && isDuring(shifts.from, shifts.to || INVITES.workTo)) return 'Work';
  const near = missions
    .filter((m) => m.id !== invite.id && m.dueDate === invite.date && m.time && m.category !== 'meal')
    .map((m) => ({ m, gap: m.shift ? (isDuring(m.shift.from, m.shift.to) ? 0 : Infinity) : Math.abs(minutes(m.time) - start) }))
    .filter(({ gap }) => gap < INVITES.clashMinutes)
    .sort((a, b) => a.gap - b.gap);
  if (!near.length) return null;
  return near[0].m.shift ? 'Work' : near[0].m.title;
}
const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

// The chips under the card. Only those that apply: a clash, the Respect a plan gives, and the money, when the
// message says an amount.
export function chipsOf(invite, clash) {
  return [
    clash && { kind: 'clash', text: `Clashes: ${clash}` },
    { kind: 'respect', text: `+${CHARACTER.perPlan} ${STATS.respect.label}` },
    invite.amount > 0 && { kind: 'cost', text: `~ −${kr(invite.amount)}` },
  ].filter(Boolean);
}

// The app it came in: { label, color, link }. One I don't know has its own name, no colour and no link.
export function appOf(invite) {
  const name = String(invite.app || '').trim();
  const known = MESSAGE_APPS[name.toLowerCase().replace(/\s+/g, '')];
  if (known) return known;
  return { label: name || 'Message', color: CATEGORIES.other.color, link: null };
}

/* ---------- With storage ---------- */

const source = () => (isLive() ? getCached() : sampleMissions()) || {};
// An older script has no invites. Then there are none.
export const loadInvites = (now = new Date()) => withDecisions(source().invites || [], getDecisions(), dayOf(now));

// The ones I said I'm in on here, until the script has them: { missions, upcoming }, like the script's answer.
export function acceptedHere(now = new Date()) {
  const today = dayOf(now);
  const { missions = [], upcoming = [], invites = [] } = source();
  const sent = new Set([...missions, ...upcoming].flatMap((m) => [m.id, ...(m.aliases || [])]));
  const byId = new Map((invites || []).map((invite) => [invite.id, invite]));
  const accepted = Object.entries(getDecisions())
    .filter(([id, d]) => d.status === 'in' && !sent.has(id) && (byId.get(id) || d.invite))
    .map(([id, d]) => missionOf(byId.get(id) || d.invite, today)).filter(Boolean);
  return {
    missions: accepted.filter((m) => !m.dueDate || m.dueDate <= today),
    upcoming: accepted.filter((m) => m.dueDate && m.dueDate > today),
  };
}

// I decided. Returns what to give to undecide for Undo.
export function decide(invite, status, now = new Date()) {
  const decisions = getDecisions();
  const before = decisions[invite.id] || null;
  const { status: was, askAt, ...copy } = invite;
  decisions[invite.id] = { status, at: now.toISOString(), unsent: true, invite: { ...copy, status: 'new', askAt: null } };
  setDecisions(decisions);
  return { invite, before };
}

// Undo: back to what it was. A maybe keeps the day it comes back.
export function undecide({ invite, before }) {
  const decisions = getDecisions();
  const at = invite.status === 'maybe' && invite.askAt ? new Date(Date.parse(invite.askAt) - 86400000).toISOString() : new Date().toISOString();
  const { status, askAt, ...copy } = invite;
  decisions[invite.id] = before ? { ...before, unsent: true } : { status, at, unsent: true, invite: { ...copy, status: 'new', askAt: null } };
  setDecisions(decisions);
}

const seenKeyOf = () => SEEN_KEYS[isLive() ? 'live' : 'demo'];
export const dueNow = (now = new Date()) => dueInvites(loadInvites(now), now.getTime(), read(seenKeyOf()) || []);
// "Skip all": not on the screen again, only on the map
export function skip(invites) {
  const seen = read(seenKeyOf()) || [];
  write(seenKeyOf(), [...seen, ...invites.map(seenKey).filter((key) => !seen.includes(key))].slice(-KEEP_SEEN));
}
