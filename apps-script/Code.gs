/**
 * Missions: the mission server. Paste this whole file into script.google.com.
 * Setup steps are in SETUP.md, section 2.
 *
 * Functions to run by hand, from the menu at the top of the editor:
 *   setup               Creates the secret key and the 30-minute trigger. Run this first.
 *   checkSetup          Tests every part and logs what works.
 *   explainEmails       Logs every email of the last 14 days: taken or skipped, and why.
 *   explainSync         Logs every reminder and event of the last Missions Sync, and today's
 *                       emails: shown, upcoming, hidden, merged or skipped, and why.
 *   addTestMissions     Adds made-up missions, as if the iOS Shortcut had sent them.
 *   removeTestMissions  Removes them again.
 *   newKey              Makes a new secret key. The old one keeps working for 7 days.
 *   removeOldKey        Stops the old key right away, for when it leaked.
 *
 * Everything else ends in "_", which hides it from that menu.
 * The secret key lives in Script Properties. Never write it in this file, and never log it.
 */

/* ========== Settings ========== */

const TZ = 'Europe/Copenhagen';
const MAIL_DAYS = 14;             // how far back the first email scan goes
const MAIL_MAX_THREADS = 200;     // per scan
const THREAD_DAYS = 60;           // how far back to read inside a conversation
const FADE_DAYS = 7;              // forget an errand from an email without a date after this long
const BILL_DAYS_AFTER = 30;       // forget an overdue bill after this long
const DEBT_DAYS = 180;            // debts don't fade; this only keeps the storage small
// Everything with a date shows greyed out this many days before, and becomes a mission on its day.
const UPCOMING_DAYS = 7;
// What can be paid or decided early becomes a mission this many days before: these kinds of
// emails, and these categories from anywhere.
const SHOW_DAYS_BEFORE = { bill: 3, debt: 3, payment: 3, renewal: 3, prep: 3 };
const EARLY_CATEGORIES = { bill: 3, debt: 3, subscription: 3 };
// A reminder this many days overdue becomes a cold case. Those only raise the wanted level
// when they are debts.
const COLD_DAYS = 14;
const MAX_ITEMS = 200;            // per list, so it fits in Script Properties
const DONE_DAYS = 400;            // remember finished missions this long, like the app does
// The wanted level, see stars_. js/config.js has the same numbers, and a test compares them.
const STARS = { debt: 2 };        // an overdue payment gives 1 star, except these
const MAX_STARS = 5;
const OVERDUE_EXTRA_DAYS = 7;     // a payment or a debt this many days past its date: one star more
const IGNORED_DAYS = 8;           // a chore this many days past its date: one star
const NEVER_WANTED = ['plans', 'meal', 'gym']; // and "Clock in"
// My job. Every working day has a "Clock in" mission, except on trips, public holidays, these
// extra days (month-day) and days with an all-day event like "Ferie", "Day off" or "Syg".
const WORK = { days: [1, 2, 3, 4, 5], from: '09:00', to: '17:00', bonus: 100 };
const EXTRA_DAYS_OFF = ['06-05', '12-24', '12-31'];
// What counts for the character in the app. js/config.js has the same list.
// pay and paylate are payments, finished on time or when they were overdue already.
const KINDS = ['gym', 'meal', 'work', 'shift', 'plans', 'pay', 'paylate'];
const STAGES = ['skinny', 'lean', 'normal', 'fit', 'buff'];
const SKIES = ['sunrise', 'day', 'sunset', 'night']; // the skyline behind it
const NAME_IMAGE = 'name'; // my name as lettering, instead of the text
const IMAGES = STAGES.concat(SKIES, [NAME_IMAGE]);
const IMAGE_MAX = 21000000; // characters in base64, which is 15 MB
const IMAGE_FOLDER = 'Missions images'; // in my Google Drive
// What a request may be. The key is always checked first.
const OLD_KEY_DAYS = 7;           // how long the old key works after newKey
const MAX_PER_MINUTE = 60;        // requests with the right key, so a loop can't use up the day's quota
const BODY_MAX = 2000000;         // characters in a POST, if it isn't an image
const SHORTCUT_MAX = 400000;      // characters of reminders and events; Script Properties hold 500 KB in all
const PURCHASE_MAX = 2000;        // characters of one purchase
const BANK_MAX = 2000;            // characters of one Revolut notification from Missions Revolut
const CHAT_MAX = 1000;            // characters of one message from Missions Messages
const CHAT_PER_DAY = 30;          // missions from messages a day, if the model gets chatty
const CHAT_KEEP = 100;            // and how many are kept
const INVITES_AT_ONCE = 20;       // decisions about invites in one request from the app
const MAYBE_AGAIN = '10:00';      // a maybe is asked again the next day at this time
// My real money, see "My cash". The salary comes on this day, or on the last business day before it
// when that is in a weekend.
const PAYDAY = 25;
const MONEY_DAYS = 70;            // keep the log of my cash at least this long
const MONEY_ENTRIES = 1500;       // and no more than this, if a shortcut goes wild
const MAX_COSTS = 12;             // monthly payments
const CLEAR_KR = 2;               // a purchase pays a mission when the amounts are this close
const SAME_PAYMENT_DAYS = 3;      // a receipt and a purchase of the same store and amount, this close, are one payment
const FAILED_DAYS = 3;            // a purchase this soon after a failed payment, of exactly its amount, can be it under any name
const SAME_FAILURE_HOURS = 24;    // two emails about a failed payment of one company, this close, are one
const BILL_KR = 1;                // a purchase is a monthly payment when the amounts are this close, see "A purchase that is a monthly payment"
const BILL_DAYS = 5;              // and this close to its day
const REPAID_DAYS = 14;           // or this long after its day, when it paid a mission from an email: the first try had failed
const ASK_DAYS = 14;              // and it is asked about for this long, or as long as it changes what I can spend
const UPDATE_DAYS = 3;            // "Payment updated from 2 € to 5 €" is about a purchase from at most this long before
const SAME_BUY_MINUTES = 15;      // a Wallet purchase and a Revolut payment of the same amount and store, this close, are one
const SAME_BUY_ANY_NAME = 3;      // and this close, also when the names don't fit
// Purchases in another currency, see "Other currencies"
const RATES_URL = 'https://api.frankfurter.app/latest'; // the European Central Bank's rates, free and without a key
const EURO_PEG = 7.46;            // kroner for a euro when there is no rate at all: the krone is pegged to the euro
const FOREIGN_SLACK = 0.03;       // two amounts converted from another currency are one when this close, or CLEAR_KR
// Heists, my big savings goals, see "Heists"
const MAX_HEISTS = 6;             // that aren't over
const MAX_STEPS = 12;             // prep steps in one
const STEP_PART = 0.25;           // a purchase can be this much more or less than what I guessed for a step
const CUT_DAYS = 5;               // a cut this many days after payday is still on time
// Loan sharks, the debts I beat, see "Loan sharks". js/config.js has the same numbers where the app needs them.
const MAX_SHARKS = 4;             // that aren't at 0
const HIT_DAYS = 3;               // this long after I said yes on payday, the hit has to be made
const REOPEN_DAYS = 30;           // an undone last hit brings him back this long after he was at 0

// Raise this after changing the email rules, so the last 14 days are read again.
const RULES_VERSION = 6;

/* ========== Known places ========== */

// Where my flights, trains and buses leave from. To add one, copy a line:
//   aliases  how it's written in a title, a note or an email. Whole words, capitals don't matter.
//   onlyTravel  the same, but only for a journey: dinner in Kastrup isn't at the airport.
//   city     "Copenhagen → Rome" only names the city. Then it's the place with that city and
//            `cityFor`: the airport for a flight, the central station for a train.
//   lat, lng the spot on the map. Right-click it on openstreetmap.org > Show address.
const COPENHAGEN = ['københavn', 'kobenhavn', 'kbh', 'copenhagen'];
const KNOWN_PLACES = [
  { name: 'Copenhagen Airport', address: 'Lufthavnsboulevarden 6, 2770 Kastrup', area: 'Kastrup', lat: 55.62956, lng: 12.64942, // Terminal 3 and the metro
    cityFor: 'flight', city: COPENHAGEN,
    onlyTravel: ['kastrup'],
    aliases: ['cph', 'kastrup lufthavn', 'kastrup airport', 'københavns lufthavn', 'københavn lufthavn', 'kobenhavn lufthavn', 'copenhagen airport', 'lufthavnen', 'the airport'] },
  { name: 'København H', address: 'Bernstorffsgade 16, 1577 København V', area: 'Vesterbro', lat: 55.6727, lng: 12.5652,
    cityFor: 'train', city: COPENHAGEN,
    aliases: ['københavn h', 'kobenhavn h', 'kbh h', 'kbh. h', 'københavns hovedbanegård', 'hovedbanegården', 'hovedbanen', 'copenhagen central', 'copenhagen central station', 'copenhagen h'] },
  { name: 'Nørreport', address: 'Nørre Voldgade 13, 1358 København K', area: 'Indre By', lat: 55.68336, lng: 12.57163,
    aliases: ['nørreport', 'nørreport st', 'nørreport station', 'norreport'] },
  { name: 'Københavns Busterminal', address: 'Carsten Niebuhrs Gade, 1577 København V', area: 'Vesterbro', lat: 55.66509, lng: 12.56225,
    cityFor: 'bus', city: COPENHAGEN,
    aliases: ['københavns busterminal', 'copenhagen bus terminal', 'busterminalen'] },
  { name: 'Malmö C', address: 'Centralplan 10, 211 20 Malmö', area: 'Malmö', lat: 55.60917, lng: 12.99984,
    cityFor: 'train', city: ['malmö', 'malmø', 'malmo'],
    aliases: ['malmö c', 'malmø c', 'malmo c', 'malmö central', 'malmö centralstation'] },
];

/* ========== Keyword rules ========== */

// The first rule that matches wins, so the order matters. A word matches at the
// start of a word ("tandlæge" also finds "tandlægetid"). End it with "$" to match
// the whole word only. The names are the categories in js/config.js.
const CATEGORY_RULES = [
  ['debt', ['inkasso', 'rykker$', 'rykkerskrivelse', 'betalingspåmindelse', 'debt$']],
  ['subscription', ['abonnement', 'subscription', 'medlemskab', 'membership', 'prøveperiode', 'free trial']],
  ['bill', ['regning', 'elregning', 'varmeregning', 'vandregning', 'telefonregning', 'faktura', 'invoice', 'bill$', 'bills$', 'betal', 'pay$', 'husleje', 'rent$', 'indbetaling', 'opkrævning']],
  ['laundry', ['vasketøj', 'tøjvask', 'vaske tøj', 'vask tøj', 'vasketid', 'vaskeri', 'laundry', 'laundromat', 'renseri', 'dry clean', 'dry-clean']],
  ['parcel', ['hent pakke', 'hente pakke', 'pakke fra', 'pakken', 'pakkeshop', 'pakkeboks', 'parcel', 'package$', 'postnord', 'gls$', 'afhentning', 'pickup$']],
  ['bike', ['cykel', 'cyklen', 'swapfiets', 'bike$', 'bikes$', 'bicycle']],
  ['barber', ['frisør', 'haircut', 'hairdresser', 'barber', 'klipning', 'herreklip', 'dameklip', 'klippetid', 'klippes', 'hair$', 'salon$']],
  ['health', ['tandlæge', 'tandklinik', 'tandeftersyn', 'tandrens', 'dentist', 'dental', 'læge', 'øjenlæge', 'speciallæge', 'doctor', 'doktor', 'klinik', 'clinic', 'fysioterap', 'physio', 'psykolog', 'hospital', 'vaccin', 'blodprøve', 'blood test', 'optiker', 'optician']],
  ['gym', ['gym$', 'fitness', 'træning', 'træne', 'workout', 'crossfit', 'yoga', 'pilates', 'svømning', 'svømme', 'swim', 'leg day', 'padel', 'løbetur']],
  ['clothes', ['jakke', 'jacket', 'tøj', 'sko$', 'shoes', 'bukser', 'kjole', 'skjorte', 'shirt', 'clothes', 'skrædder', 'tailor']],
  ['groceries', ['supermarked', 'supermarket', 'grocer', 'indkøb', 'købe ind', 'køb ind', 'handle ind', 'netto$', 'føtex', 'rema$', 'rema 1000', 'lidl', 'kvickly', 'meny$', 'mælk', 'milk']],
  ['home', ['rengør', 'gøre rent', 'gør rent', 'ryd op', 'rydde op', 'oprydning', 'støvsug', 'clean', 'vacuum', 'opvask', 'dishes', 'skrald', 'affald', 'trash', 'køkken', 'kitchen', 'vande blomster', 'vand blomster', 'water the plants']],
  ['plans', ['julefrokost', 'middag', 'aftensmad', 'fest$', 'festen$', 'julefest', 'fødselsdag', 'frokost', 'brunch', 'drinks', 'kaffe med', 'dinner', 'lunch', 'party', 'birthday', 'wedding', 'bryllup']],
  ['work', ['møde', 'meeting', 'standup', 'stand-up', 'sync$', '1:1', 'workshop', 'kontor', 'office', 'arbejde', 'work$', 'interview', 'deadline']],
];

// More words, only for reminders and the calendar, and only when nothing else matches. In emails
// they would mean too little. Same format as above.
const NOTE_RULES = [
  ['travel', ['kuffert', 'suitcase', 'luggage', 'bagage', 'passport', 'boarding', 'hotel', 'airbnb', 'rejse', 'trip$']],
  ['health', ['apotek', 'pharmacy', 'medicin', 'recept$', 'prescription', 'massage', 'terapi', 'therap', 'check-up', 'checkup', 'scanning']],
  ['gym', ['tennis', 'badminton', 'fodbold', 'football', 'håndbold', 'volley', 'klatr', 'climbing', 'bouldering', 'løb$', 'løbe$', 'run$', 'running', 'spinning', 'golf$', 'sauna']],
  ['work', ['zoom$', 'teams$', 'call with', 'opkald', 'review$', 'onboarding', 'præsentation', 'presentation', 'kunde', 'client', 'kollega', 'colleague', 'jobsamtale', '1-1', 'project', 'projekt']],
  ['plans', ['koncert', 'concert', 'biograf', 'cinema', 'movie', 'teater', 'theatre', 'theater', 'museum', 'restaurant', 'bar$', 'café', 'cafe$', 'tivoli', 'festival', 'comedy', 'quiz', 'spilaften', 'game night', 'picnic', 'bbq', 'barnedåb', 'konfirmation', 'reception$', 'besøg', 'visit$']],
  ['groceries', ['bager', 'bakery', 'brød', 'bread', 'æg$', 'eggs', 'grøntsager', 'vegetables', 'frugt', 'fruit', 'vin$', 'wine$']],
  ['clothes', ['støvler', 'boots', 'sneakers', 'briller', 'glasses', 'zalando']],
  ['bill', ['skat$', 'årsopgørelse', 'bank$', 'banken$', 'budget', 'overfør', 'transfer', 'mobilepay', 'refund', 'udlæg']],
  ['parcel', ['posthus', 'post office', 'brev$', 'letter$', 'frimærke', 'stamps$']],
  ['bike', ['punktur', 'punkteret', 'flat tire', 'flat tyre']],
  ['home', ['vindue', 'window', 'planter$', 'plants$', 'blomster', 'flowers', 'kælder', 'basement', 'ikea', 'møbler', 'furniture', 'lampe', 'lamp$', 'light bulb', 'elpære', 'sengetøj', 'bedding', 'genbrug', 'recycl', 'storskrald', 'køleskab', 'fridge', 'vvs', 'plumber', 'elektriker', 'electrician', 'vicevært', 'hylde', 'shelf', 'shelves', 'maling', 'paint', 'pant$', 'repair', 'reparer']],
];

const TIPS = {
  barber: 'Save a photo of the cut you want.',
  health: 'Bring your health card.',
  clothes: 'Try it on before you leave the shop.',
  groceries: 'Bring bags and the empty bottles for pant.',
  parcel: 'Bring the pickup code and your ID.',
  work: 'Have one update ready and keep it short.',
  gym: 'Pack a towel and a padlock.',
  laundry: 'Bring detergent and a bag for the clean stuff.',
  home: 'Put some music on. It goes faster.',
  bill: 'Check the sender, then pay from your banking app.',
  debt: 'Check that it is real, then pay in your banking app. Fake reminders are common.',
  subscription: 'Keep it, or cancel in time.',
  bike: 'Bring the bike, the keys and your phone.',
  appointment: 'Write down your questions before you go.',
  plans: 'Say yes, then show up on time.',
  meal: 'Sit down for it, without your phone.',
  flight: 'Passport · check in online',
  train: 'Have your ticket ready · check the platform',
  bus: 'Have your ticket ready · be there 15 minutes early',
  other: null,
};

const FREE = ['home', 'work'];

/**
 * THE AI HOOK. An AI categoriser (such as the Gemini API's free tier) can take
 * over here. Swap either function for one with the same input and output.
 *
 *   category(text)  returns a category name, or "other"
 *   reminder(title, notes)  the same, for something I wrote down myself
 *   event(title, notes, location, about)  the same, for my calendar. about is { isMyJob,
 *                   isWorkTime }, and gets a `why` for explainSync
 *   email(mail, context)  gets { from, subject, body, day: "YYYY-MM-DD", mine, bulk }
 *                   and what is known about the conversation, such as the open mission.
 *                   Returns an errand, { closes: [...] } when the email settles one, or
 *                   { skipped: "why" }. See itemFromEmail_.
 */
const BRAIN = {
  category: (text) => categoryFromRules_(text),
  reminder: (title, notes) => reminderCategory_(title, notes),
  event: (title, notes, location, about) => eventCategory_(title, notes, location, about),
  email: (mail, context) => itemFromEmail_(mail, context),
};

/* ========== Web app ========== */

// The app reads missions here: GET ?key=...
// It also tells which missions I finished or undid since the last time, with
// &done=id.reward.seconds.kind,...&undone=id,... "drop" as the reward means I dropped it: it
// pays nothing and is hidden. The kind is one of KINDS, or left out. The answer has the whole game,
// so every browser shows the same one.
// &home=, &office=, &name= and &job= save my addresses, my character's name and where I work, which
// come back in every answer. &costs= are my monthly payments and &money= the changes of my cash, both as
// JSON, see "My cash". Never log any of these. &sleep=2026-12-14.7.5 is how long I slept, tapped in the app, or recorded
// in the safehouse with &sleepBy=rec. A recorded night wins from Apple Health and a tap; Health wins from a tap.
// &heist= is one heist that I changed in the settings, as JSON, see "Heists".
// &shark= is one loan shark that I changed, or what I said on payday, as JSON, see "Loan sharks".
// &make= is one mission that I made of a place on the map, as JSON, see "Missions I made on the map". The answer has the ids
// of all of them in `made`, so the app knows that this one arrived.
// &image=fit only returns that one image of my character.
function doGet(e) {
  return respond_(e, (params, usedBy) => {
    usedBy('the app');
    if (params.image) return { image: loadImage_(params.image) };
    const today = today_();
    saveDone_(params);
    Object.keys(PRIVATE).forEach((name) => { if (params[name] !== undefined) savePrivate_(name, params[name]); });
    const slept = String(params.sleep || '').match(/^(\d{4}-\d\d-\d\d)\.(\d{1,2}(?:\.\d{1,2})?)$/);
    if (slept) saveSleep_(slept[1], Number(slept[2]), params.sleepBy === 'rec' ? 'rec' : 'tap');
    if (params.money) saveMoney_(params.money);
    if (params.invite) saveInvites_(params.invite);
    if (params.heist) saveHeist_(params.heist, today);
    if (params.shark) saveShark_(params.shark, today);
    if (params.make) saveMade_(params.make, today);
    noteDay_(today);
    settleRates_();
    finishArrived_();
    chargeCosts_(today);
    const hitAsks = noteSharks_(today); // before the bills: what was paid to a shark isn't one
    const asks = joinAsks_(hitAsks, matchBills_(today).concat(paymentAsks_())); // before loadAll_, so the answer has what it matched
    noteHeists_(today);
    noteWeek_(today);
    const data = loadAll_();
    const missions = buildMissions_(data, today);
    noteBoss_(data, missions, today);
    const upcoming = buildUpcoming_(data, today);
    // Only what the app can show: the finished ones on today's list, and what counted today.
    const ids = new Set(missions.concat(upcoming).reduce((all, m) => all.concat(m.id, m.aliases), []));
    const done = Object.fromEntries([...data.done].filter(([id, d]) => ids.has(id) || /^(pay|heist|inst|hit)-/.test(id) || (d.kind && day_(new Date(d.at)) === today)));
    const now = new Date().toISOString();
    return Object.assign({
      date: today, generatedAt: now, missions, upcoming, invites: buildInvites_(data, today), trips: trips_(data.shortcut, today), done, cash: data.cash,
      log: log_(data, today), weeks: data.weeks, boss: bossFor_(data, today), images: data.images, drive: true, shifts: shifts_(data, today),
      money: { entries: data.money, paydays: paydays_(today), revolut: revolutBalances_(data.bank), movesCash: true, friends: true, asks }, heists: data.heists, sharks: sharksForApp_(data), made: data.made.map((m) => m.id),
    }, data.mine, count_(data, missions, today));
  });
}

// The iOS Shortcuts send { "reminders": [...], "events": [...] } here, and { "sleep": [...] }:
// POST ?key=...
//   reminder: { title, due, created, notes, location, completed }
//   event:    { title, start, end, allDay, notes, location, organizer, calendar }
//   sleep:    { start, end, value }, the samples from Apple Health. value is "Core", "In Bed"...
// Dates are ISO 8601. Only the title is required. Each POST replaces the one
// before it, but a list that isn't mentioned at all is kept. The answer has the text
// for the 7:00 notification, and "completeReminders": the ones I finished or dropped in
// the app, which the Shortcut then marks as completed on the phone.
// Missions Purchase sends one purchase: { store, amount, time }. The amount may be a whole text, like "Paid
// 86,00 kr." or "€12.50"; another currency is converted (priced_). Without a time, it's now. The same one twice counts once. The answer
// has `cleared`, the store, when it paid a payment mission (clearByPurchase_).
// Missions Revolut sends a Revolut notification: { title, body, time }, see saveBank_.
// Missions MobilePay sends the same with app: "MobilePay", see "Friends".
// Missions Messages sends { from, verdict, time, app }, see saveChat_.
// The app itself sends { "image": { stage, hash, data } }, with a JPEG, PNG or WebP in base64. Without
// data, the image is deleted.
function doPost(e) {
  return respond_(e, (params, usedBy) => {
    const today = today_();
    const body = readBody_(e);
    const isPurchase = 'amount' in body || 'store' in body;
    const isChat = 'verdict' in body;
    const isFriend = !isChat && 'body' in body && isMobilePay_(body);
    const isBank = !isChat && !isFriend && 'body' in body;
    usedBy('image' in body ? 'the app' : 'sleep' in body ? 'Missions Sleep' : isChat ? 'Missions Messages' : isFriend ? 'Missions MobilePay' : isBank ? 'Missions Revolut' : isPurchase ? 'Missions Purchase' : 'Missions Sync');
    if ('image' in body) return { images: saveImage_(body.image) };
    if (isChat) return saveChat_(body);
    if (isFriend) return saveMobilePay_(body);
    if (isBank) return saveBank_(body);
    if (isPurchase) return savePurchase_(body);
    if ('reminders' in body || 'events' in body) saveShortcut_(body);
    if ('sleep' in body) {
      const samples = listIn_(body, 'sleep');
      const hours = sleepFromSamples_(samples, today);
      if (hours) saveSleep_(today, hours, 'health');
      return { sleep: hours, samples: samples.length };
    }
    noteDay_(today);
    finishArrived_(); // a new reminder can be about money that came this morning
    const data = loadAll_();
    const missions = buildMissions_(data, today);
    noteBoss_(data, missions, today); // Missions Sync is often the first after 07:00
    return Object.assign({ missions: missions.length, completeReminders: finishedReminders_(data) }, count_(data, missions, today));
  });
}

// [{ title, created }], exactly as the Shortcut sent them, so it can find them again. They
// leave this list by themselves: once completed, the Shortcut doesn't send them any more.
function finishedReminders_(data) {
  return data.shortcut.reminders
    .filter((r) => { const item = itemFromReminder_(r); return item && data.done.has(item.id); })
    .map((r) => ({ title: r.title, created: r.created || '' }));
}

// What's left today, counted like the app does: { left: 4, stars: 2, text: "4 missions today..." }
// A beaten boss takes one star off, for the rest of that day (pardon_).
function count_(data, missions, today) {
  const open = missions.filter((m) => ![m.id, ...m.aliases].some((id) => data.done.has(id)));
  const wanted = Math.min(MAX_STARS, open.reduce((sum, m) => sum + stars_(m, today), 0));
  const stars = Math.max(0, wanted - pardon_(data, today));
  const some = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const text = open.length ? `${some(open.length, 'mission')} today${stars ? ` · ${some(stars, 'wanted star')}` : ''}` : 'No missions. Lay low.';
  return { left: open.length, stars, text };
}

// How many wanted stars a mission gives. Same rules as heatOf in js/missions.js, which also tells the app why.
//   money past its date: 1, a debt 2, and one more from OVERDUE_EXTRA_DAYS on
//   a chore that is IGNORED_DAYS or more past its date: 1. Only reminders, a heist's steps and what I made on the map stay that long.
//   Without a date there is no deadline to miss, so it never gives one
//   a loan shark's instalment is a debt. A hit that I said yes to on payday and didn't make: 1, and never more
// Cold cases give none, unless it's a debt.
function stars_(m, today) {
  if (NEVER_WANTED.includes(m.category) || m.shift || (m.cold && m.category !== 'debt')) return 0;
  if (m.shark && m.shark.kind === 'hit') return m.overdue ? 1 : 0; // what I promised on payday, however late
  const daysSince = (day) => (day && day < today ? daysBetween_(day, today) : 0);
  if (m.payment || ['bill', 'debt', 'subscription'].includes(m.category)) {
    return m.overdue ? (STARS[m.category] || 1) + (daysSince(m.dueDate) >= OVERDUE_EXTRA_DAYS ? 1 : 0) : 0;
  }
  if (!['reminder', 'heist', 'made'].includes(m.source)) return 0;
  return daysSince(m.dueDate) >= IGNORED_DAYS ? 1 : 0;
}

// Checks the key first. Apps Script can't set a status code, so errors are JSON too:
//   unauthorized  no key, or a wrong one. Nothing else is told
//   busy          too many requests in this minute
//   refused       the POST isn't what we expect, with the `reason`. Nothing was changed
//   failed        something went wrong here. The log of the script has more
// With the old key, the answer also has `oldKey`: the last day it works.
function respond_(e, work) {
  let result;
  try {
    const params = (e && e.parameter) || {};
    const key = whichKey_(params.key);
    if (!key) {
      countWrongKey_();
      result = { ok: false, error: 'unauthorized' };
    } else if (isTooBusy_()) {
      result = { ok: false, error: 'busy' };
    } else {
      const usedBy = (who) => { if (key.until) noteOldKey_(who); };
      result = Object.assign({ ok: true }, work(params, usedBy), key.until ? { oldKey: day_(new Date(key.until)) } : {});
    }
  } catch (error) {
    if (error && error.isRefused) {
      console.warn('Refused a POST: %s', error.message);
      result = { ok: false, error: 'refused', reason: error.message };
    } else {
      console.error(error && error.stack || error);
      result = { ok: false, error: 'failed' };
    }
  }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

// Never put what was sent in the reason: it goes to the log too.
function refuse_(reason) {
  throw Object.assign(new Error(reason), { isRefused: true });
}

// The body of a POST, as an object. The app's images start with "image", and only those may be big.
function readBody_(e) {
  const text = String((e.postData && e.postData.contents) || '{}');
  if (text.length > (/^\s*\{\s*"image"\s*:/.test(text.slice(0, 100)) ? IMAGE_MAX + 1000 : BODY_MAX)) refuse_('The body is too big');
  let body;
  try { body = JSON.parse(text); } catch (error) { refuse_('The body is not JSON'); } // its own message has a piece of the text
  if (!body || typeof body !== 'object' || Array.isArray(body)) refuse_('The body is not an object');
  return body;
}

// One list of the body. Empty is fine, but something without a single usable item is a mistake in
// the Shortcut, and may not replace what is saved.
function listIn_(body, name) {
  const value = body[name];
  const items = toList_(value);
  const isEmpty = (v) => v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && v.every((x) => x === null || x === '' || (Array.isArray(x) && !x.length)));
  if (!items.length && !isEmpty(value)) refuse_(`"${name}" is not a list`);
  return items;
}

/* ---------- The key ---------- */

// Null when it's wrong, or { until }: when the old key stops, and null for the current one.
// Without a key in Script Properties, everything is rejected.
function whichKey_(given) {
  const props = PropertiesService.getScriptProperties();
  const is = (key) => typeof given === 'string' && Boolean(key) && key.length >= 16 && given === key;
  const key = props.getProperty('KEY');
  if (is(key)) return { until: null };
  if (!key) return null; // also not the old one
  const until = props.getProperty('OLD_KEY_UNTIL');
  return until && Date.parse(until) > Date.now() && is(props.getProperty('OLD_KEY')) ? { until } : null;
}
const randomKey_ = () => (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40);
const WHERE_KEY = 'Project Settings (the gear) > Script Properties > KEY';

// Run by hand. The app and the shortcuts each need the new key within 7 days.
function newKey() {
  const props = PropertiesService.getScriptProperties();
  const until = props.getProperty('OLD_KEY_UNTIL');
  // Twice by accident would stop the key that everything still uses.
  if (until && Date.parse(until) > Date.now()) {
    console.log('Nothing changed: the last old key still works until %s. Run removeOldKey first if you really want another new key.', when_(until));
    return;
  }
  const before = props.getProperty('KEY');
  const ends = new Date(Date.now() + OLD_KEY_DAYS * 86400000).toISOString();
  props.deleteProperty('OLD_KEY_USED');
  if (before) props.setProperties({ OLD_KEY: before, OLD_KEY_UNTIL: ends });
  props.setProperty('KEY', randomKey_());
  console.log('There is a new key. Copy it from %s.\n%s', WHERE_KEY, before
    ? `The old one works until ${when_(ends)}. Put the new one in the app, Missions Sync, Missions Sleep, Missions Purchase, Missions Revolut and Missions Messages. checkSetup tells what still uses the old one. Did it leak? Then run removeOldKey now.`
    : 'There was no old one.');
}

// Run by hand, or by the trigger once its time is over.
function removeOldKey() {
  const props = PropertiesService.getScriptProperties();
  const had = Boolean(props.getProperty('OLD_KEY'));
  ['OLD_KEY', 'OLD_KEY_UNTIL', 'OLD_KEY_USED'].forEach((name) => props.deleteProperty(name));
  console.log(had ? 'The old key is gone. Only the one in Script Properties works.' : 'There was no old key.');
}
function forgetOldKey_() {
  const until = PropertiesService.getScriptProperties().getProperty('OLD_KEY_UNTIL');
  if (until && Date.parse(until) <= Date.now()) removeOldKey();
}

// What still uses the old key, for checkSetup: { "the app": "2026-12-14T09:00:00.000Z" }
function noteOldKey_(who) {
  const props = PropertiesService.getScriptProperties();
  props.setProperty('OLD_KEY_USED', JSON.stringify(Object.assign(usedOldKey_(), { [who]: new Date().toISOString() })));
}
function usedOldKey_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('OLD_KEY_USED')) || {}; } catch (error) { return {}; }
}
const when_ = (iso) => `${day_(new Date(iso))} ${Utilities.formatDate(new Date(iso), TZ, 'HH:mm')}`;

/* ---------- Not too many requests ---------- */

// Counted in the cache, which forgets by itself. Two requests at the same moment can count as one,
// and that's fine. When the cache doesn't work, everything else still should.
function countUp_(name, seconds) {
  try {
    const cache = CacheService.getScriptCache();
    const count = (Number(cache.get(name)) || 0) + 1;
    cache.put(name, String(count), seconds);
    return count;
  } catch (error) { return 0; }
}
const isTooBusy_ = () => countUp_(`requests:${Math.floor(Date.now() / 60000)}`, 120) > MAX_PER_MINUTE;

// Only counted, for checkSetup. Google doesn't tell who is asking, so blocking after too many wrong
// keys would let a stranger lock me out.
const WRONG_KEYS = 'wrong-keys';
const countWrongKey_ = () => countUp_(WRONG_KEYS, 21600); // 6 hours after the last one

/* ========== Run by hand, or by the trigger ========== */

function setup() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('KEY')) props.setProperty('KEY', randomKey_());
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === 'refresh')
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('refresh').timeBased().everyMinutes(30).create();
  refresh();
  console.log('Setup is done. Copy your secret key from %s.', WHERE_KEY);
}

// The trigger runs this every 30 minutes.
function refresh() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // the previous run is still busy
  try {
    forgetOldKey_();
    scanMail_();
    forgetPlaces_();
    noteDay_(today_());
    forgetOldDone_();
    forgetOldInvites_();
    forgetOldMade_(today_());
    settleRates_();
    finishArrived_();
    chargeCosts_(today_());
    noteSharks_(today_());
    matchBills_(today_());
    noteHeists_(today_());
    noteBossNow_(today_()); // before the week, so Sunday's stars have the pardon
    noteWeek_(today_());
    forgetOldMoney_(today_());
    try { moveImages_(); findNameImage_(); } catch (error) { console.warn('The images are not in Drive yet. Run checkSetup and allow it. %s', error.message); }
  } finally {
    lock.releaseLock();
  }
}

function checkSetup() {
  const check = (name, work) => {
    try { console.log('%s: %s', name, work()); } catch (error) { console.error('%s: FAILED. %s', name, error.message); }
  };
  check('Secret key', () => (whichKey_(PropertiesService.getScriptProperties().getProperty('KEY')) ? 'OK' : 'MISSING or shorter than 16 characters. Run setup.'));
  check('Old key', () => {
    const until = PropertiesService.getScriptProperties().getProperty('OLD_KEY_UNTIL');
    if (!until || Date.parse(until) <= Date.now()) return 'none';
    const used = Object.entries(usedOldKey_()).map(([who, at]) => `\n  - ${who} used it last on ${when_(at)}`).join('');
    return `works until ${when_(until)}.${used || ' Nothing has used it since the new one.'}`;
  });
  check('Requests with a wrong key', () => `${Number(CacheService.getScriptCache().get(WRONG_KEYS)) || 0} lately. A few are normal, for example after you change the key.`);
  check('30-minute trigger', () => (ScriptApp.getProjectTriggers().some((t) => t.getHandlerFunction() === 'refresh') ? 'OK' : 'MISSING. Run setup.'));
  check('Email errands found', () => {
    refresh(); // read the newest emails first
    const items = emailMissions_(load_('mail', { items: [] }).items || [], today_());
    return `${items.length}${items.map((i) => `\n  - ${summary_(i)}, ${showsWhen_(i, today_())}`).join('')}`;
  });
  check('Notification', () => {
    const data = loadAll_();
    return count_(data, buildMissions_(data, today_()), today_()).text;
  });
  check('Boss', () => {
    const data = loadAll_();
    const today = today_();
    const boss = noteBoss_(data, buildMissions_(data, today), today);
    if (!boss) return `not picked yet, from ${BOSS_FROM}`;
    if (!boss.id) return 'none today, quiet streets';
    const days = Object.keys(data.bosses).map((day) => bossResult_(data.bosses[day], data.done, day)).filter(Boolean);
    return `${boss.rule}, ${bossResult_(boss, data.done, today).status}. ${days.filter((r) => r.status === 'beaten').length} of ${days.length} beaten`;
  });
  check('Character', () => {
    const data = loadAll_();
    const { since, days } = log_(data, today_());
    const { sleep, sleepBy, off } = days[today_()] || {};
    const by = { rec: 'recorded in the safehouse', health: 'from Apple Health', tap: 'tapped' }[sleepBy] || sleepBy;
    return `counting since ${since}, ${sleep ? `${sleep} hours of sleep, ${by}` : 'no sleep known yet'}, ${off ? `no work today (${off})` : 'no day off'}, ${STAGES.filter((stage) => data.images[stage]).length} of ${STAGES.length} images`;
  });
  check('Loan sharks', () => sharkSummary_());
  // Without the amounts, because Google keeps logs.
  check('Cash', () => {
    const { money, costs } = loadAll_();
    const bought = money.filter((m) => m.kind === 'buy').map((m) => m.at).sort();
    const cleared = money.filter((m) => m.kind === 'clear' && !m.undone).length;
    const next = paydays_(today_()).find((day) => day > today_());
    return `the next payday is ${next}, ${costs.length} monthly payments, ${bought.length} purchases${bought.length ? `, the last one on ${when_(bought[bought.length - 1])}` : ''}, ${cleared} payments cleared by themselves. ${ratesSummary_(money)}`;
  });
  check('Heists', () => heistSummary_(today_()));
  check('Made on the map', () => `${loadAll_().made.length} missions`); // without the places, because Google keeps logs
  check('Revolut', () => bankSummary_(today_()));
  check('MobilePay', () => mobilePaySummary_(today_()));
  check('Messages', () => chatSummary_(today_()));
  check('Invites', () => inviteSummary_(today_()));
  check('Images in Google Drive', () => {
    const folder = imageFolder_();
    moveImages_();
    const name = findNameImage_();
    return `OK, in the folder "${folder.getName()}", ${Object.keys(loadAll_().images).length} of ${IMAGES.length} images${name ? `, the name from ${name}` : ''}`;
  });
}

// Reads the last 14 days again and logs what happens to each email. Changes nothing.
// The log is private: it shows your subjects and senders.
function explainEmails() {
  const today = today_();
  const since = Date.now() - MAIL_DAYS * 86400000;
  const { items, threads, isCut, hidden } = readInbox_(since, {}, load_('mail', {}).clearsSince);
  const missions = emailMissions_(items.filter((item) => !item.cleared), today);
  const count = { opened: 0, updated: 0, settled: 0, skipped: 0 };
  const lines = [];
  threads.forEach(({ id, mails, notes, item }) => mails.forEach((mail, i) => {
    if (mail.at < since) return;
    const told = explainNote_(notes[i]);
    count[told.kind]++;
    let result = told.text;
    // What became of it in the end
    if (item && i === mails.length - 1) {
      const left = items.find((x) => x.thread === id);
      result += `\n    => ${left ? showsWhen_(left, today) : isExpired_(item, today) ? 'over, so not a mission any more' : 'settled by another email'}`;
    }
    lines.push({ at: mail.at, text: explainMail_(mail, result) });
  }));
  lines.sort((a, b) => a.at - b.at);
  logAll_(lines.map((l) => l.text));
  console.log('%s emails scanned: %s opened a mission, %s updated one, %s settled one, %s skipped.%s', lines.length,
    count.opened, count.updated, count.settled, count.skipped, isCut ? ` Only the newest ${MAIL_MAX_THREADS} conversations were read.` : '');
  console.log('%s missions left, without the ones that are over, settled or double:%s', missions.length,
    missions.map((i) => `\n  - ${summary_(i)}, ${showsWhen_(i, today)}`).join('') || ' none');
  console.log('%s conversations under Promotions or Social were not scanned.', hidden());
}

// A long log is cut off, so a few at a time.
function logAll_(texts) {
  for (let i = 0; i < texts.length; i += 10) console.log('%s', texts.slice(i, i + 10).join('\n\n'));
}
const explainMail_ = (mail, result) => `${mail.day}  "${clean_(mail.subject, 120)}"\n    from ${clean_(mail.from, 100)}\n    ${result}`;
function explainNote_(note) {
  const kind = note.skipped ? 'skipped' : note.closes ? 'settled' : note.updates ? 'updated' : 'opened';
  return { kind, text: {
    skipped: `SKIPPED: ${note.skipped}`,
    settled: 'SETTLES earlier missions from this sender, such as a paid bill or a cancelled booking',
    updated: `UPDATES the mission: ${summary_(note)}`,
    opened: `NEW MISSION: ${summary_(note)}`,
  }[kind] };
}

// What became of every reminder and event in the last Missions Sync, and of every email from today.
// Changes nothing. The log is private, like the one of explainEmails.
function explainSync() {
  const today = today_();
  const data = loadAll_();
  const { shortcut } = data;
  const inbox = readInbox_(Date.now() - MAIL_DAYS * 86400000, {});
  data.mail = { items: inbox.items, invites: inbox.invites };
  const all = currentItems_(data, today);
  const fate = (id) => fate_(id, all, data.done, today);
  const at = shortcut.at ? `${shortcut.at.slice(0, 10)} ${Utilities.formatDate(new Date(shortcut.at), TZ, 'HH:mm')}` : 'before this version, so run it once more';
  console.log('Last Missions Sync: %s. It sent %s reminders and %s events.', at, shortcut.reminders.length, shortcut.events.length);

  const job = jobOf_(data);
  const lines = shortcut.events.map((event) => {
    const start = parseWhen_(event.start);
    const about = {};
    const item = itemFromEvent_(event, job, about);
    const trip = tripFromEvent_(event);
    const head = `EVENT  "${clean_(event.title, 70)}", ${[[start.date || 'no date', !isAllDay_(event) && start.time].filter(Boolean).join(' '), clean_(event.location, 80)].filter(Boolean).join(', ')}`;
    const result = trip ? `SHOWN as a trip: the strip at the top, from ${addDays_(trip.from, -UPCOMING_DAYS)}`
      : !start.date ? `SKIPPED: no start date the script can read: "${clean_(event.start, 40)}"`
      : !item ? 'SKIPPED: a day off, which only takes "Clock in" away'
      : isExpired_(item, today) ? 'SKIPPED: it is over' : fate(item.id);
    return `${head}${item ? `\n    ${item.category}: ${item.travel ? 'a journey' : about.why}` : ''}\n    ${result}`;
  }).concat(shortcut.reminders.map((r) => {
    const item = itemFromReminder_(r);
    const head = `REMINDER  "${clean_(r.title, 70)}", ${item && item.date ? [item.date, item.time].filter(Boolean).join(' ') : 'no date'}`;
    const result = !item ? 'SKIPPED: it is already completed on the phone' : isExpired_(item, today) ? 'SKIPPED: a meal that is over' : fate(item.id);
    return `${head}${item ? `\n    ${item.category}` : ''}\n    ${result}`;
  }));
  logAll_(lines);

  const mails = [];
  inbox.threads.forEach(({ id, mails: thread, notes, item }) => thread.forEach((mail, i) => {
    if (mail.day !== today) return;
    let result = explainNote_(notes[i]).text;
    if (INVITE.test(mail.subject)) {
      const event = shortcut.events.find((e) => clean_(e.title).toLowerCase() === inviteTitle_(mail.subject));
      result += `\n    => ${event ? 'that event was in the last Missions Sync, see above' : 'NOT in the last Missions Sync. Look for it in the Calendar app, and accept it there'}`;
    } else if (item && !notes[i].skipped && !notes[i].closes) {
      const left = inbox.items.find((x) => x.thread === id);
      result += `\n    => ${left ? fate(left.id) : isExpired_(item, today) ? 'SKIPPED: it is over' : 'settled by another email'}`;
    }
    mails.push({ at: mail.at, text: `EMAIL  ${explainMail_(mail, result)}` });
  }));
  logAll_(mails.sort((a, b) => a.at - b.at).map((m) => m.text));
  console.log('%s emails from today. %s of the last %s days are under Promotions or Social, and were not read.', mails.length, inbox.hidden(), MAIL_DAYS);
}

// Where one item is in the app, and why: "UPCOMING: greyed out, a mission on 2026-12-16"
function fate_(id, all, done, today) {
  const item = all.find((i) => i.id === id || i.aliases.includes(id));
  if (!item) return 'HIDDEN: not on the list';
  const into = item.id === id ? '' : `MERGED into "${item.title}" from the ${item.source === 'calendar' ? 'calendar' : item.source}, which is:\n    `;
  const finished = [item.id].concat(item.aliases).map((i) => done.get(i)).find(Boolean);
  const where = item.address ? `at ${item.address}, if the app can find that` : item.travel && item.travel.departs ? 'only in the list' : item.category === 'work' ? 'at the office, or at home without an office address' : 'in the safehouse';
  const next = nextInSeries_(item, all, today);
  return into + (finished ? (finished.dropped ? 'HIDDEN: you dropped it in the app' : 'FINISHED in the app, so it is gone the day after')
    : isForToday_(item, today) ? `SHOWN: a ${isCold_(item, today) ? 'cold case' : isOverdue_(item, today) ? 'mission that is overdue' : 'mission now'}, ${where}`
    : item.date > addDays_(today, UPCOMING_DAYS) ? `HIDDEN: more than ${UPCOMING_DAYS} days away. Greyed out from ${addDays_(item.date, -UPCOMING_DAYS)}`
    : next !== item ? `HIDDEN: it repeats, so only the next one shows, on ${next.date}`
    : `UPCOMING: greyed out, a mission on ${activeFrom_(item)}, ${where}`);
}

const summary_ = (item) => `${item.title} (${[item.category, item.date || 'no date', item.time, item.cost, item.place].filter(Boolean).join(', ')})`;

function showsWhen_(item, today) {
  if (isForToday_(item, today)) return 'in the app now';
  const from = addDays_(item.date, -UPCOMING_DAYS);
  return `greyed out in the app ${from <= today ? 'now' : `from ${from}`}, a mission on ${activeFrom_(item)}`;
}

function addTestMissions() {
  const today = today_();
  saveShortcut_({
    reminders: [
      { title: 'Clean the kitchen', due: addDays_(today, -1) },
      { title: 'Buy milk and bread', due: today },
      { title: 'Test: rykker from the gym', due: addDays_(today, -1) },
      { title: 'Test: decide on a subscription', due: today },
      { title: 'Test: sort the old photos', due: addDays_(today, -COLD_DAYS - 10) },
      { title: 'Test: buy wrapping paper', due: addDays_(today, 2) },
      { title: 'Test: pay the rent', due: addDays_(today, 6) },
    ],
    events: [
      { title: 'Test: haircut', start: `${today}T13:30`, location: 'Jægersborggade 20, 2200 København N', notes: 'Made up by addTestMissions.' },
      { title: 'Test: team sync', start: `${today}T11:00`, location: 'https://meet.example.com/test' },
      { title: 'Test: hand in the bike', start: `${today}T16:00`, location: 'Vesterbrogade 100, 1620 København V' },
      { title: 'Test: dinner with Robin', start: `${today}T19:00` },
      { title: 'Test: meeting with the pension fund', start: `${addDays_(today, 1)}T10:00` },
      ...[1, 2, 3].map((n) => ({ title: 'Test: standup', start: `${addDays_(today, n)}T09:15` })),
    ],
  });
  console.log('Added. Open the app to see them. Run removeTestMissions when you are done.');
}

function removeTestMissions() {
  saveShortcut_({ reminders: [], events: [] });
  console.log('Removed.');
}

/* ========== Storage: Script Properties ========== */

// A value can hold 9 KB, so each list is JSON cut into pieces: "mail" holds the
// number of pieces, "mail.0", "mail.1"... the pieces themselves.
const PIECE = 4000; // characters; at most 2 bytes each after escaping

const stored_ = (value) => JSON.stringify(value)
  .replace(/[\u0100-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

function save_(name, value) {
  const props = PropertiesService.getScriptProperties();
  const json = stored_(value);
  const pieces = {};
  let count = 0;
  for (let i = 0; i < json.length; i += PIECE) pieces[`${name}.${count++}`] = json.slice(i, i + PIECE);
  const before = Number(props.getProperty(name)) || 0;
  pieces[name] = String(count);
  props.setProperties(pieces);
  for (let i = count; i < before; i++) props.deleteProperty(`${name}.${i}`);
}

function load_(name, fallback, all) {
  const props = all || PropertiesService.getScriptProperties().getProperties();
  let json = '';
  for (let i = 0; i < (Number(props[name]) || 0); i++) json += props[`${name}.${i}`] || '';
  try { return JSON.parse(json); } catch (error) { return fallback; }
}

function loadAll_() {
  const all = PropertiesService.getScriptProperties().getProperties();
  const done = new Map(Object.keys(all).filter((k) => k.startsWith(DONE)).map((k) => [k.slice(DONE.length), readDone_(all[k])]));
  return {
    shortcut: load_('shortcut', { reminders: [], events: [] }, all),
    mail: load_('mail', { items: [] }, all),
    chat: load_('chat', { items: [] }, all),
    invites: invitesFrom_(all),
    weeks: weeksFrom_(all),
    bosses: bossesFrom_(all),
    bank: load_('bank', {}, all),
    done,
    mine: Object.fromEntries(Object.keys(PRIVATE).map((name) => [name, all[PRIVATE[name]] || ''])),
    days: daysFrom_(all),
    costs: readCosts_(all[PRIVATE.costs]),
    money: moneyFrom_(all),
    heists: heistsFrom_(all),
    sharks: sharksFrom_(all),
    made: madeFrom_(all),
    images: Object.fromEntries(IMAGES.filter((name) => all[IMAGE + name]).map((name) => [name, all[IMAGE + name].split(' ')[0]])),
    cash: [...done.values()].reduce((sum, d) => sum + d.reward, Number(all[OLD_CASH]) || 0),
  };
}

// Only here and in my browsers, never in the code. The app finds the addresses on the map.
// JOB is my employer's name and the domain of my work email, with a comma in between.
// COSTS are my monthly payments, see tidyCosts_.
const PRIVATE = { home: 'HOME', office: 'OFFICE', name: 'NAME', job: 'JOB', costs: 'COSTS' };
function savePrivate_(name, value) {
  const props = PropertiesService.getScriptProperties();
  const text = name === 'costs' ? tidyCosts_(value, props.getProperty(PRIVATE.costs)) : clean_(value, name === 'name' ? 24 : 150);
  // Read the emails again, to see which ones are from work.
  if (name === 'job' && text !== (props.getProperty(PRIVATE.job) || '')) save_('mail', Object.assign(load_('mail', {}), { rules: 0 }));
  if (text) props.setProperty(PRIVATE[name], text); else props.deleteProperty(PRIVATE[name]);
}

// Finished missions, one property each: "done:mail-18c2..." holds when, and the reward. That
// way, two requests at the same time can't overwrite each other. A dropped one has "drop"
// instead of a reward. The last part is the kind, if it counts for my character. My cash is the
// sum, so a mission that two browsers finished, or sent twice, only pays once.
const DONE = 'done:';
const DROP = 'drop';
const OLD_CASH = 'cash'; // what the missions paid that are forgotten by now

function readDone_(value) {
  const [at, reward, kind] = value.split(' ');
  return Object.assign({ at, reward: Number(reward) || 0 }, reward === DROP ? { dropped: true } : {}, kind ? { kind } : {});
}

// The app sends changes again until it gets an answer, so this can run twice for one.
function saveDone_(params) {
  const read = (list) => String(list || '').split(',').slice(0, 100)
    .map((text) => text.match(/^((?:mail|chat|reminder|event|work|meal|gym|pay|heist|inst|hit|made)-[\w-]{1,60})(?:\.(\d{1,4}|drop)\.(\d{10})(?:\.([a-z]{1,10}))?)?$/)).filter(Boolean);
  const props = PropertiesService.getScriptProperties();
  const done = read(params.done).map(([, id, reward, seconds, kind]) => {
    const at = seconds ? new Date(Number(seconds) * 1000) : new Date();
    return [DONE + id, `${at.toISOString()} ${reward || 0}${KINDS.includes(kind) ? ` ${kind}` : ''}`];
  });
  if (done.length) props.setProperties(Object.fromEntries(done));
  read(params.undone).forEach(([, id]) => props.deleteProperty(DONE + id));
}

function forgetOldDone_() {
  const props = PropertiesService.getScriptProperties();
  const oldest = addDays_(today_(), -DONE_DAYS);
  Object.entries(props.getProperties()).filter(([k, v]) => k.startsWith(DONE) && v < oldest).forEach(([k, v]) => {
    props.setProperty(OLD_CASH, String((Number(props.getProperty(OLD_CASH)) || 0) + readDone_(v).reward));
    props.deleteProperty(k);
  });
  props.getKeys().filter((k) => /^(sleep|off):/.test(k) && k.split(':')[1] < oldest).forEach((k) => props.deleteProperty(k));
  const oldWeek = addDays_(today_(), -WEEK_KEEP_DAYS);
  props.getKeys().filter((k) => (k.startsWith(WEEK) || k.startsWith(BOSS)) && k.slice(k.indexOf(':') + 1) < oldWeek).forEach((k) => props.deleteProperty(k));
}

// An earlier version looked addresses up here and saved the results. The app does that now.
function forgetPlaces_() {
  const props = PropertiesService.getScriptProperties();
  props.getKeys().filter((k) => /^places(\.|$)/.test(k)).forEach((k) => props.deleteProperty(k));
}

// Keeps only the fields we use, cut to a sensible length.
function saveShortcut_(body) {
  const saved = load_('shortcut', { reminders: [], events: [] });
  const tidy = (name, fields) => {
    const items = listIn_(body, name);
    const named = items.filter((item) => typeof item.title !== 'object' && clean_(item.title));
    if (items.length && !named.length) refuse_(`Nothing in "${name}" has a title`);
    return named.slice(0, MAX_ITEMS).map((item) => {
      const kept = {};
      fields.forEach((f) => { if (!['undefined', 'object'].includes(typeof item[f]) && item[f] !== '') kept[f] = String(item[f]).slice(0, ['organizer', 'calendar'].includes(f) ? 100 : 300); });
      return kept;
    });
  };
  if ('reminders' in body) saved.reminders = tidy('reminders', ['title', 'due', 'created', 'notes', 'location', 'completed']);
  if ('events' in body) {
    saved.events = tidy('events', ['title', 'start', 'end', 'allDay', 'notes', 'location', 'organizer', 'calendar']);
    saved.trips = trips_(saved, today_(), true);
    saved.daysOff = daysOff_(saved, today_());
  }
  saved.at = new Date().toISOString();
  if (stored_(saved).length > SHORTCUT_MAX) refuse_('Too much text in the reminders and events');
  save_('shortcut', saved);
}

// The Shortcuts app is sloppy about lists: they can arrive nested, as one single
// item, or as JSON text with one item per line.
function toList_(value) {
  const items = [];
  const add = (v, depth) => {
    if (depth > 5) return; // nobody nests them that deep
    if (Array.isArray(v)) { v.forEach((x) => add(x, depth + 1)); return; }
    if (typeof v === 'string') {
      const text = v.trim();
      if (!text) return;
      let parsed;
      try { parsed = JSON.parse(text); } catch (error) { /* maybe one per line */ }
      if (parsed !== undefined) { add(parsed, depth + 1); return; }
      const lines = text.split('\n');
      if (lines.length > 1) add(lines, depth + 1);
      return;
    }
    if (v && typeof v === 'object') items.push(v);
  };
  add(value, 0);
  return items;
}

/* ========== My character ========== */

// The script only keeps the facts of each day. The app turns them into Fitness, Energy, Sleep,
// Hustle and Respect (js/character.js), so a rule can change without losing anything.

// { since, date, days: { "2026-12-14": { gym, meal, work, shift, plans, pay, paylate, missions, meals, sleep, sleepBy, off, boss, bossKind, hit, free } } }
// `sleepBy` is where the hours came from: "rec" (the safehouse), "health" or "tap".
// since is the first day that counts, date is today. A day without anything is left out. `missions` is how many
// missions I finished that day, and `meals` which meals I logged, for the weekly recap (js/recap.js).
function log_(data, today) {
  const days = {};
  const on = (day) => { days[day] = days[day] || {}; return days[day]; };
  const since = data.days.since || today;
  data.done.forEach((d, id) => {
    if (isMissionDone_(id, d)) { const day = on(day_(new Date(d.at))); day.missions = (day.missions || 0) + 1; }
    if (!d.kind) return;
    const day = on(day_(new Date(d.at)));
    day[d.kind] = (day[d.kind] || 0) + 1;
    const meal = d.kind === 'meal' && mealOf_(d.at);
    if (meal && !(day.meals || []).includes(meal)) day.meals = (day.meals || []).concat(meal);
  });
  Object.keys(data.days.sleep).forEach((day) => { on(day).sleep = data.days.sleep[day]; on(day).sleepBy = data.days.sleepBy[day]; });
  // The boss of each day: beaten, missed or picked, and what the mission counted for (`bossKind`)
  Object.keys(data.bosses || {}).forEach((day) => {
    const result = bossResult_(data.bosses[day], data.done, day);
    if (!result || day > today) return;
    on(day).boss = result.status;
    if (result.kind) on(day).bossKind = result.kind;
  });
  // A day with a hit on a loan shark, and one on which he was at 0. Also of one that I removed since.
  (data.sharks || []).forEach((shark) => {
    (shark.days || []).forEach((day) => { on(day).hit = 1; });
    if (shark.over) on(shark.over.day).free = (on(shark.over.day).free || 0) + 1;
  });
  for (let day = since; day <= today; day = addDays_(day, 1)) {
    const off = data.days.off[day] || (isHoliday_(day) ? 'holiday' : null);
    if (off) on(day).off = off;
  }
  return { since, date: today, days };
}

// Breakfast before 11:00, lunch until 15:00, dinner until 22:00, by when I logged it. Like mealSlot in
// js/character.js. Later it doesn't count.
const MEAL_TIMES = [['breakfast', '11:00'], ['lunch', '15:00'], ['dinner', '22:00']];
function mealOf_(at) {
  const clock = Utilities.formatDate(new Date(at), TZ, 'HH:mm');
  const meal = MEAL_TIMES.find(([, by]) => clock < by);
  return meal ? meal[0] : null;
}
// A mission I finished, for the recap: not one I dropped, not the gym and meal buttons, and not a reminder that
// was only finished along with its twin (those have no reward and no kind).
const isMissionDone_ = (id, d) => !d.dropped && !/^(gym|meal)-/.test(id) && (d.reward > 0 || Boolean(d.kind));

// The wanted level when each week begins, and on Sunday at 20:00 when it's over, with the payments that are still
// overdue then. For the weekly recap, because by the time I open the app it can be Tuesday. One property per week,
// "week:2026-12-14" with {"start":2,"end":0,"overdue":0}. The trigger runs every 30 minutes, so it's on time.
const WEEK = 'week:';
const WEEK_ENDS = '20:00';
const WEEK_KEEP_DAYS = 120;
function noteWeek_(today) {
  const props = PropertiesService.getScriptProperties();
  const monday = mondayOf_(today);
  let saved = {};
  try { saved = JSON.parse(props.getProperty(WEEK + monday) || '{}'); } catch (error) { saved = {}; }
  const isOver = today === addDays_(monday, 6) && Utilities.formatDate(new Date(), TZ, 'HH:mm') >= WEEK_ENDS;
  const needs = !('start' in saved) || (isOver && !('end' in saved));
  if (!needs) return;
  const data = loadAll_();
  const missions = buildMissions_(data, today);
  const { stars } = count_(data, missions, today);
  if (!('start' in saved)) saved.start = stars;
  if (isOver && !('end' in saved)) Object.assign(saved, { end: stars, overdue: overduePayments_(missions, data.done) });
  props.setProperty(WEEK + monday, JSON.stringify(saved));
}
const overduePayments_ = (missions, done) => missions.filter((m) => m.overdue && m.payment && ![m.id].concat(m.aliases).some((id) => done.has(id))).length;
function weeksFrom_(all) {
  const weeks = {};
  Object.keys(all).filter((k) => k.startsWith(WEEK)).sort().slice(-10).forEach((k) => {
    try { weeks[k.slice(WEEK.length)] = JSON.parse(all[k]); } catch (error) { /* a broken one is left out */ }
  });
  return weeks;
}

// The daily boss: one mission a day, picked at 07:00 (or at the first sync after it), the same in every browser.
// Beaten when it's finished before 22:00 that day, by any route. The app gives +12 Respect for it, instead of
// the mission's own, and one wanted star less for the rest of that day (count_). Not beaten: nothing is lost.
// One property per day, "boss:2026-12-14" with {"id":"mail-1a","ids":["mail-1a","reminder-2b"],"rule":"overdue","days":4},
// or {"id":null} for a day without a boss. Once picked, it stays for the day, also when the mission goes away.
const BOSS = 'boss:';
const BOSS_FROM = '07:00';
const BOSS_UNTIL = '22:00';
const NEVER_BOSS = ['plans', 'meal', 'gym']; // and "Clock in"; invites aren't missions
function bossesFrom_(all) {
  const bosses = {};
  Object.keys(all).filter((k) => k.startsWith(BOSS)).forEach((k) => {
    try { bosses[k.slice(BOSS.length)] = JSON.parse(all[k]); } catch (error) { /* a broken one is left out */ }
  });
  return bosses;
}

// The days since it was due, or since I got it when it has no day
function waited_(m, today) {
  const from = m.dueDate && m.dueDate < today ? m.dueDate : m.since;
  return from && from < today ? daysBetween_(from, today) : 0;
}
const daysBetween_ = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);

// The first rule that finds one wins: overdue money, the oldest first; then a deadline today or tomorrow; then
// the chore I avoided longest. Ties: the bigger amount, then the one in "The heat is on". Never plans, meals,
// the gym, "Clock in" or a cold case, and never yesterday's boss. A chore has no time and isn't from the calendar: an
// appointment can't be avoided.
function pickBoss_(missions, done, today, yesterday) {
  const before = new Set(yesterday && yesterday.id ? yesterday.ids || [yesterday.id] : []);
  const ids = (m) => [m.id].concat(m.aliases || []);
  // Not a cold case either: those are out of the wanted level on purpose, and would win "avoided" every day
  const open = missions.filter((m) => !ids(m).some((id) => done.has(id) || before.has(id)) && !NEVER_BOSS.includes(m.category) && !m.shift && !m.cold);
  const tomorrow = addDays_(today, 1);
  const isChore = (m) => !m.time && m.source !== 'calendar';
  const byDay = (a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0);
  const rules = [
    ['overdue', (m) => m.overdue && m.payment, byDay],
    ['deadline', (m) => isChore(m) && Boolean(m.dueDate) && m.dueDate >= today && m.dueDate <= tomorrow, byDay],
    ['avoided', (m) => isChore(m) && waited_(m, today) >= 1, (a, b) => waited_(b, today) - waited_(a, today)],
  ];
  for (let r = 0; r < rules.length; r++) {
    const [rule, fits, order] = rules[r];
    const heat = (m) => (m.chapter === 'heat' ? 1 : 0);
    const list = open.filter(fits).sort((a, b) => order(a, b) || (b.amount || 0) - (a.amount || 0) || heat(b) - heat(a) || (a.id < b.id ? -1 : 1));
    if (!list.length) continue;
    const m = list[0];
    const days = rule === 'deadline' ? daysBetween_(today, m.dueDate) : waited_(m, today);
    return { id: m.id, ids: ids(m), rule, days };
  }
  return null;
}

// Today's boss, picked once from 07:00. null before then.
function noteBoss_(data, missions, today) {
  if (data.bosses[today]) return data.bosses[today];
  if (Utilities.formatDate(new Date(), TZ, 'HH:mm') < BOSS_FROM) return null;
  const boss = pickBoss_(missions, data.done, today, data.bosses[addDays_(today, -1)]) || { id: null };
  PropertiesService.getScriptProperties().setProperty(BOSS + today, JSON.stringify(boss));
  data.bosses[today] = boss;
  return boss;
}
// From the trigger, which has nothing loaded yet
function noteBossNow_(today) {
  if (PropertiesService.getScriptProperties().getProperty(BOSS + today)) return;
  if (Utilities.formatDate(new Date(), TZ, 'HH:mm') < BOSS_FROM) return;
  const data = loadAll_();
  noteBoss_(data, buildMissions_(data, today), today);
}

// beaten (with when, and what it counted for), missed after 22:00, or picked while it can still be beaten.
// null on a day without a boss.
function bossResult_(boss, done, day) {
  if (!boss || !boss.id) return null;
  const until = new Date(momentOf_(day, BOSS_UNTIL));
  const hit = (boss.ids || [boss.id]).map((id) => done.get(id))
    .find((d) => d && !d.dropped && day_(new Date(d.at)) === day && new Date(d.at) < until);
  if (hit) return { status: 'beaten', at: hit.at, kind: hit.kind || null };
  return { status: new Date() >= until ? 'missed' : 'picked' };
}
// One star less for the rest of the day I beat the boss
const pardon_ = (data, today) => {
  const result = bossResult_(data.bosses[today], data.done, today);
  return result && result.status === 'beaten' ? 1 : 0;
};
// For the app: { date, id, ids, rule, days, status, at }, { date, id: null } on a quiet day, or null before 07:00
function bossFor_(data, today) {
  const boss = data.bosses[today];
  if (!boss) return null;
  return Object.assign({ date: today }, boss, bossResult_(boss, data.done, today) || {});
}

// One property per day, for the same reason as the finished missions.
const SLEEP = 'sleep:'; // "7.4 health", "7.5 tap" or "7.83 rec"
const OFF = 'off:';     // "trip" or "free"
function daysFrom_(all) {
  const pick = (prefix, read) => Object.fromEntries(Object.keys(all).filter((k) => k.startsWith(prefix)).map((k) => [k.slice(prefix.length), read(all[k])]));
  const oldest = addDays_(today_(), -DONE_DAYS);
  return {
    since: all.since && all.since < oldest ? oldest : all.since, sleep: pick(SLEEP, parseFloat), sleepBy: pick(SLEEP, (v) => String(v).split(' ')[1] || 'tap'),
    off: pick(OFF, String),
  };
}

// Remembers whether today is a trip or a day off, because the calendar forgets. Also the first day.
function noteDay_(today) {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('since')) props.setProperty('since', today);
  const off = dayOff_(load_('shortcut', { reminders: [], events: [] }), today);
  if (off) props.setProperty(OFF + today, off);
  else if (props.getProperty(OFF + today)) props.deleteProperty(OFF + today);
}

function dayOff_(shortcut, day) {
  const isNow = (range) => range.from <= day && range.to >= day;
  return trips_(shortcut, day, true).some(isNow) ? 'trip' : daysOff_(shortcut, day).some(isNow) ? 'free' : null;
}

// "Ferie", "Day off" or "Syg", all day and as the whole title: { from, to }. "Robin ferie" isn't mine.
const DAY_OFF = /^\P{L}*((sommer|vinter|efterårs|jule|påske)?ferie|feriefri|feriedag|feriefridag|fridag|fri|afspadsering|omsorgsdag|barsel|days? off|off( work)?|vacation|holidays?|annual leave|on leave|leave|pto|syg|sygedag|sygemeldt|barns? (første |1\. )?sygedag|sick( day| leave)?)\P{L}*$/iu;
function dayOffFromEvent_(event) {
  return isAllDay_(event) && DAY_OFF.test(clean_(event.title, 70)) ? daysOf_(event) : null;
}

// Like trips_: one that has begun isn't sent any more, so it's kept until it's over.
function daysOff_(shortcut, today) {
  const sent = (shortcut.events || []).map(dayOffFromEvent_).filter(Boolean);
  const begun = (shortcut.daysOff || []).filter((d) => d.from < today && !sent.some((s) => s.from === d.from));
  return begun.concat(sent).filter((d) => d.to >= today);
}

// Danish public holidays that can be on a weekday.
function isHoliday_(day) {
  const monthDay = day.slice(5);
  if (['01-01', '12-25', '12-26'].concat(EXTRA_DAYS_OFF).includes(monthDay)) return true;
  // Maundy Thursday, Good Friday, Easter Monday, Ascension Day, Whit Monday
  const easter = easter_(Number(day.slice(0, 4)));
  return [-3, -2, 1, 39, 50].some((n) => addDays_(easter, n) === day);
}

// Easter Sunday (the "anonymous Gregorian" method)
function easter_(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return isoDay_(year, Math.floor(n / 31), (n % 31) + 1);
}

// Every working day. It pays after the last hour; the app checks that. The app also decides
// whether it's at the office or at home, because only the phone knows where I am.
function clockIn_(data, today) {
  if (!isWorkday_(today) || dayOff_(data.shortcut, today)) return [];
  return [Object.assign(missionFromItem_({
    id: `work-${today}`, kind: 'shift', source: 'work', category: 'work', title: 'Clock in',
    date: today, time: WORK.from, bonus: WORK.bonus, tip: `Your salary is ready after ${WORK.to}.`,
  }, today), { shift: { from: WORK.from, to: WORK.to } })];
}

const isWorkday_ = (day) => WORK.days.includes(new Date(`${day}T12:00:00Z`).getUTCDay()) && !isHoliday_(day);

// The next 10 working days, for the office on the map: { from: "09:00", days: ["2026-12-14", ...] }.
// More than one, so the app also knows the next one after days without internet.
function shifts_(data, today) {
  const off = trips_(data.shortcut, today, true).concat(daysOff_(data.shortcut, today));
  const days = [];
  for (let i = 0; i < 60 && days.length < 10; i++) {
    const day = addDays_(today, i);
    if (isWorkday_(day) && !off.some((range) => range.from <= day && range.to >= day)) days.push(day);
  }
  return { from: WORK.from, to: WORK.to, days };
}

// Apple Health wins from what I tapped in the app.
// Where the hours came from, the strongest last: the safehouse's recording ("rec") wins from Apple Health, and Health
// from a tap. Without an Apple Watch, Health only has what another sleep app wrote, and the safehouse replaces that.
const SLEEP_FROM = ['tap', 'health', 'rec'];
function saveSleep_(day, hours, from) {
  const props = PropertiesService.getScriptProperties();
  if (!(hours > 0 && hours <= 24) || day > today_() || day < addDays_(today_(), -2)) return;
  const before = (props.getProperty(SLEEP + day) || '').split(' ')[1];
  if (SLEEP_FROM.indexOf(before) > SLEEP_FROM.indexOf(from)) return;
  props.setProperty(SLEEP + day, `${Math.round(hours * 100) / 100} ${from}`);
}

// Hours asleep last night, or null. A night runs from 18:00 to 18:00, like in the Health app. The
// iPhone and the Watch can both have samples of the same hour, so overlapping ones count once.
const NOT_ASLEEP = /bed|seng|awake|vågen|wake/i;
function sleepFromSamples_(samples, today) {
  const at = (value) => {
    const { date, time } = parseWhen_(value);
    return date && time ? Math.round((Date.parse(`${date}T${time}:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 60000) : NaN;
  };
  const asleep = toList_(samples).slice(0, 1000)
    .filter((s) => s && clean_(s.value) && !NOT_ASLEEP.test(s.value))
    .map((s) => [Math.max(at(s.start), -360), Math.min(at(s.end), 1080)]) // minutes from midnight
    .filter(([start, end]) => end > start)
    .sort((a, b) => a[0] - b[0]);
  let total = 0;
  let until = -Infinity;
  asleep.forEach(([start, end]) => {
    total += Math.max(0, end - Math.max(start, until));
    until = Math.max(until, end);
  });
  return total ? Math.round(total / 0.6) / 100 : null;
}

// The images of my character and the skyline, in a folder of my Google Drive, exactly as I picked them.
// Script Properties only has "hash file-id" for each one.
// Google has no permission for one folder, so the script is allowed to use all of my Drive. It must
// never do that: only this folder, which it made itself, and the files in it. So a file is looked up
// in the folder and not by its id, which could be the id of anything.
const IMAGE = 'image:';
// How each one begins in base64. For WebP that is "RIFF", the size, and "WEBP": a WAV is a RIFF too.
const IMAGE_TYPES = [['image/jpeg', 'jpg', /^\/9j\//], ['image/png', 'png', /^iVBORw0KGgo/], ['image/webp', 'webp', /^UklGR.{6}XRUJQ/]];
// The folder, or null when there is none yet, or when I deleted it.
function savedFolder_() {
  const id = PropertiesService.getScriptProperties().getProperty('IMAGE_FOLDER');
  if (!id) return null;
  // Without permission, this fails too, and then making a new one does.
  try { const folder = DriveApp.getFolderById(id); if (!folder.isTrashed()) return folder; } catch (error) { console.warn('The images folder is gone: %s', error.message); }
  return null;
}
function imageFolder_() {
  const saved = savedFolder_();
  if (saved) return saved;
  const folder = DriveApp.createFolder(IMAGE_FOLDER);
  PropertiesService.getScriptProperties().setProperty('IMAGE_FOLDER', folder.getId());
  return folder;
}
// Null when it isn't in our folder, or in the bin.
function ourFile_(id) {
  const folder = savedFolder_();
  const files = folder && folder.getFiles();
  while (files && files.hasNext()) {
    const file = files.next();
    if (file.getId() === id) return file.isTrashed() ? null : file;
  }
  return null;
}

function saveImage_(image) {
  const { stage, hash, data } = image || {};
  if (!IMAGES.includes(stage)) refuse_('Unknown image');
  const [type, ending] = (data && typeof data === 'string' && IMAGE_TYPES.find(([, , start]) => start.test(data.slice(0, 20)))) || [];
  // Not one regular expression for all of it: 20 million characters are too many to match at once.
  const isImage = type && data.length <= IMAGE_MAX && !/[^A-Za-z0-9+/=]/.test(data) && /^[0-9a-f]{16}$/.test(String(hash));
  if (data && !isImage) refuse_('Not an image we can keep');
  const props = PropertiesService.getScriptProperties();
  const lock = LockService.getUserLock();
  if (!lock.tryLock(30000)) throw new Error('Another image is being saved');
  try {
    const before = props.getProperty(IMAGE + stage);
    if (data) {
      const file = imageFolder_().createFile(Utilities.newBlob(Utilities.base64Decode(data), type, stage === NAME_IMAGE ? `name.${ending}` : `${STAGES.includes(stage) ? 'character' : 'skyline'}-${stage}.${ending}`));
      props.setProperty(IMAGE + stage, `${hash} ${file.getId()}`);
    } else {
      props.deleteProperty(IMAGE + stage);
    }
    if (before) forgetImage_(stage, before);
  } finally {
    lock.releaseLock();
  }
  return loadAll_().images;
}

// The old file goes to the bin of my Drive. If I deleted it myself, there is nothing to do.
function forgetImage_(stage, saved) {
  const [, where] = saved.split(' ');
  if (isInPieces_(where)) {
    const mine = PropertiesService.getUserProperties();
    for (let i = 0; i < Number(where); i++) mine.deleteProperty(`${IMAGE}${stage}.${i}`);
    return;
  }
  try { const file = ourFile_(where); if (file) file.setTrashed(true); } catch (error) { console.warn('Could not remove the old image: %s', error.message); }
}

// { stage, hash, data }, or null
function loadImage_(stage) {
  const saved = IMAGES.includes(stage) && PropertiesService.getScriptProperties().getProperty(IMAGE + stage);
  if (!saved) return null;
  const [hash, where] = saved.split(' ');
  if (isInPieces_(where)) return { stage, hash, data: imageFromPieces_(stage, where) };
  const file = ourFile_(where);
  return file && { stage, hash, data: Utilities.base64Encode(file.getBlob().getBytes()) };
}

// My name can also be a file that I put in the folder myself: name.png, .jpg or .webp. Only files in our own
// folder, by their name, the same as ourFile_. When I replace it in Drive, the hash changes and every app
// gets the new one. Returns the file's name, or null.
const NAME_FILE = /^name\.(png|jpe?g|webp)$/i;
function findNameImage_() {
  const props = PropertiesService.getScriptProperties();
  const saved = props.getProperty(IMAGE + NAME_IMAGE);
  const [hash, where] = (saved || '').split(' ');
  if (saved && isInPieces_(where)) return null; // never: names came after Drive
  const folder = savedFolder_();
  if (!folder) return null; // no folder yet, or Drive didn't answer: then it waits
  let file = saved ? ourFile_(where) : null;
  const files = file ? null : folder.getFiles();
  while (files && files.hasNext()) {
    const next = files.next();
    if (!next.isTrashed() && NAME_FILE.test(next.getName())) { file = next; break; }
  }
  if (!file) {
    if (saved) props.deleteProperty(IMAGE + NAME_IMAGE); // I deleted it
    return null;
  }
  const data = Utilities.base64Encode(file.getBlob().getBytes());
  if (data.length > IMAGE_MAX || !IMAGE_TYPES.some(([, , start]) => start.test(data.slice(0, 20)))) return null;
  const now = hashOf_(data);
  if (now !== hash || file.getId() !== where) props.setProperty(IMAGE + NAME_IMAGE, `${now} ${file.getId()}`);
  return file.getName();
}
// The same as hashOf in js/images.js: SHA-256 of the base64, the first 8 bytes in hex
function hashOf_(data) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, data, Utilities.Charset.UTF_8)
    .slice(0, 8).map((byte) => ((byte + 256) % 256).toString(16).padStart(2, '0')).join('');
}

// An earlier version kept them in User Properties, in pieces of 8000 characters: "hash 12".
const isInPieces_ = (where) => /^\d{1,3}$/.test(where);
function imageFromPieces_(stage, count) {
  const mine = PropertiesService.getUserProperties();
  let data = '';
  for (let i = 0; i < Number(count); i++) data += mine.getProperty(`${IMAGE}${stage}.${i}`) || '';
  return data;
}
function moveImages_() {
  const props = PropertiesService.getScriptProperties();
  STAGES.forEach((stage) => {
    const [hash, where] = (props.getProperty(IMAGE + stage) || '').split(' ');
    if (where && isInPieces_(where)) saveImage_({ stage, hash, data: imageFromPieces_(stage, where) });
  });
}

/* ========== My cash ========== */

// My real money, in kroner. The script keeps a log of what changed, and the app adds it up
// (js/money.js), like with the character. One property per entry, "money:<id>", for the same reason as the
// finished missions: { id, at, kind, amount, name, from, undone }. The kinds:
//   salary  what I can spend starts again from this, from the start of the day `from`: payday. Without
//           that day it came early, and it counts from this moment
//   set     the same, from this moment: I looked at my account
//   vault   my savings are this much now
//   buy     a purchase from Missions Purchase (Apple Pay in Wallet) or Missions Revolut. `via` is "revolut"
//           for one from Revolut, and "both" when both told about it: then `twin` is the other one's id. See saveBuy_
//           `bill` is the `fix` that this purchase was ("fix-<payment>-<month>"), so that one takes nothing off, or "no" when
//           I said it wasn't one. See matchBills_
//           `updates` is how Revolut changed it later: [{ at, from, to, more }], see updateBuy_. `amount` is always the
//           latest. `more` is how many kroner that was more, or less when it's below 0
//   fix     a monthly payment that goes by itself, on its day. Takes nothing off while a purchase has it as its `bill`
//   paid    one that I pay myself. Its id is the one of its mission
//   clear   a payment mission that finished by itself: "clear-<mission id>", with { mission, via, late,
//           charge }. via is "purchase" or "revolut" (a purchase paid it, so it takes nothing off) or "receipt"
//           (an email). Only a receipt with `charge` takes its amount off. See recordClears_
//   got     money from a friend: from MobilePay (`via` is "mobilepay", and the id "got-..."), or entered by hand. It adds to what I
//           can spend. `mission` is the reminder about it that it finished, see "Friends"
//   sent    money to a friend, entered by hand, or "sent-<mission id>" when I finished a mission about it and said yes. It comes off
// And four about a heist, with its id as `heist`. Together they are its take, see "Heists":
//   cut     a payday's part, "cut-<heist>-<payday>". It comes off what I can spend
//   extra   something I added myself, with my note as the name. That comes off too
//   correction  I set the take to an exact amount: the difference, also below 0. Only the take changes,
//           unless it has `cash`: then the difference comes off what I can spend, or goes back to it
//   prep    what a prep step cost, "prep-<mission id>". The purchase took it off already, so this takes nothing
//           off. With `pocket` I paid it from the savings, so it doesn't add to the take either; `back` then gives
//           back what the purchase took, because the cut had taken that money before
// And three about a loan shark, with its id as `shark`, see "Loan sharks":
//   hit     what I paid him. It comes off what I can spend and off what I owe. "money-...", or "hit-<shark>-<payday>" for one that I
//           said yes to on payday
//   inst    an instalment, "inst-<shark>-<month>": `amount` comes off what I owe, and `amount` + `fee` off what I can spend. Undone, it
//           wasn't paid, and `failed` is since when I know
//   owe     I corrected what I owe: the difference, also below 0. My cash stays the same
// A `buy` with `shark` is a hit of its own. With an `inst` or a `hit` as its `bill` it's the same payment as that one, which then only
// takes what the purchase didn't.
// Undoing one only marks it, so a purchase that is sent again, or a monthly payment, doesn't come back.
const MONEY = 'money:';
function moneyFrom_(all) {
  return Object.keys(all).filter((k) => k.startsWith(MONEY)).map((k) => readMoney_(k.slice(MONEY.length), all[k])).filter(Boolean)
    .sort((a, b) => (a.at < b.at ? -1 : 1));
}
function readMoney_(id, text) {
  try { const entry = JSON.parse(text); return entry && entry.at ? Object.assign({ id }, entry) : null; } catch (error) { return null; }
}
function putMoney_(id, entry) {
  const { at, kind, amount, name, from, undone, mission, via, late, charge, twin, heist, pocket, back, cash, bill, original, currency, rate, needsRate, updates, shark, fee, failed } = entry;
  PropertiesService.getScriptProperties().setProperty(MONEY + id, JSON.stringify({
    at, kind, amount, name: name || undefined, from: from || undefined, undone: undone || undefined,
    mission: mission || undefined, via: via || undefined, late: late || undefined, charge: charge || undefined, twin: twin || undefined,
    heist: heist || undefined, pocket: pocket || undefined, back: back || undefined, cash: cash || undefined, bill: bill || undefined,
    original: currency ? original : undefined, currency: currency || undefined, rate: currency ? rate || undefined : undefined, needsRate: needsRate || undefined,
    updates: updates && updates.length ? updates : undefined, shark: shark || undefined, fee: fee || undefined, failed: failed || undefined,
  }));
}

// The app's changes. It sends them again until it gets an answer, so each has its own id. What isn't
// right is left out: the app can't do anything about it either.
const FROM_APP = { money: ['salary', 'set', 'vault', 'extra', 'correction', 'got', 'sent', 'hit', 'owe'], sent: ['sent'], hit: ['hit'], inst: ['inst'], pay: ['paid'], cut: ['cut'], prep: ['prep'] };
const OF_HEIST = ['cut', 'extra', 'correction', 'prep'];
const OF_SHARK = ['hit', 'inst', 'owe'];
function saveMoney_(text) {
  let changes;
  try { changes = JSON.parse(text); } catch (error) { return; }
  if (!Array.isArray(changes)) return;
  const props = PropertiesService.getScriptProperties();
  changes.slice(0, 40).forEach((change) => {
    const { id, at, kind, amount, name, from, undone, heist, mission, pocket, cash, bill, shark, fee } = change || {};
    const [, prefix] = String(id).match(/^(money|pay|buy|fix|clear|cut|prep|got|sent|hit|inst)-[\w-]{1,70}$/) || [];
    if (!prefix || (prefix === 'clear' && !undone)) return; // only the script clears
    if (undone) {
      const saved = readMoney_(id, props.getProperty(MONEY + id));
      if (saved) putMoney_(id, Object.assign(saved, { undone: true }, saved.kind === 'inst' && !saved.undone ? { failed: new Date().toISOString() } : {}));
      if (saved && ['hit', 'inst'].includes(prefix)) props.deleteProperty(DONE + id); // the mission about it is open again
      return;
    }
    if (prefix === 'buy') { answerBill_(id, bill); return; }
    const isAmount = typeof amount === 'number' && (amount >= 0 || ['correction', 'owe'].includes(kind)) && Math.abs(amount) < 1e8;
    if (!(FROM_APP[prefix] || []).includes(kind) || !isAmount || isNaN(Date.parse(at))) return;
    if (OF_HEIST.includes(kind)) {
      if (!isHeistId_(heist) || (kind === 'prep' && id !== prepId_(mission))) return;
      // What the script counted itself, from a purchase or on payday, is more exact than the app's guess
      const saved = readMoney_(id, props.getProperty(MONEY + id));
      if (saved && !saved.undone && ['cut', 'prep'].includes(kind)) return;
      putMoney_(id, { at: new Date(at).toISOString(), kind, amount: ore_(amount), name: clean_(name, 70), heist, mission: kind === 'prep' ? mission : null, pocket: kind === 'prep' && Boolean(pocket), cash: kind === 'correction' && Boolean(cash) });
      return;
    }
    if (OF_SHARK.includes(kind)) {
      const owner = isHeistId_(shark) && sharksFrom_(props.getProperties()).find((x) => x.id === shark && !x.gone);
      if (!owner || (kind === 'hit' && !(amount > 0)) || (prefix !== 'money' && !id.startsWith(`${prefix}-${shark}-`))) return;
      const saved = readMoney_(id, props.getProperty(MONEY + id));
      if (saved && !saved.undone) return; // a purchase or the day itself was first
      const isFee = kind === 'inst' && typeof fee === 'number' && fee > 0 && fee < 1e6;
      putMoney_(id, { at: new Date(at).toISOString(), kind, amount: ore_(amount), name: owner.name, shark, fee: isFee ? ore_(fee) : null });
      return;
    }
    if (prefix === 'sent' && id !== `sent-${mission}`) return;
    if (['got', 'sent'].includes(kind) && !(amount > 0)) return;
    const saved = readMoney_(id, props.getProperty(MONEY + id));
    if (kind === 'got' && saved) return; // it can have finished a reminder by now
    const isDay = /^\d{4}-\d\d-\d\d$/.test(from) && !isNaN(Date.parse(from));
    putMoney_(id, { at: new Date(at).toISOString(), kind, amount: ore_(amount), name: clean_(name, 40), from: kind === 'salary' && isDay ? from : null, mission: prefix === 'sent' ? mission : null });
  });
}
const ore_ = (amount) => Math.round(amount * 100) / 100;

function savePurchase_(body) {
  if (JSON.stringify(body).length > PURCHASE_MAX) refuse_('The purchase is too big');
  const price = priced_(body.amount);
  const at = purchasedAt_(body.time);
  const store = (typeof body.store !== 'object' && clean_(body.store, 40)) || 'Purchase';
  return saveBuy_(Object.assign({ store, at, isRevolut: false }, price));
}

// One purchase, from Wallet or from Revolut. Both tell about the same Apple Pay purchase with a Revolut card,
// with another name ("Musikbox Eu" and "Musikbox"), and in either order. So a purchase from the other one with the
// same amount, within 15 minutes and with a name that fits, or within 3 minutes with any name, is the same one:
// it gets Revolut's name, and `twin` remembers the other id, so a retry of either counts once. It stays one entry,
// so Undo undoes both, also when the second comes after it.
// In another currency, the amount is in kroner and the original is kept (see priced_). Its id has the original, so a
// retry on another day, with another rate, is still the same one.
function saveBuy_(buy) {
  const { store, amount, at, isRevolut, currency } = buy;
  const what = currency ? `${buy.original} ${currency}` : amount;
  const id = `buy-${hash_((isRevolut ? ['revolut'] : []).concat(store.toLowerCase(), what, at.slice(0, 16)).join('|'))}`;
  const foreign = currency ? { original: buy.original, currency } : {};
  // They come at the same moment. Not the script lock: the email scan holds that one for a while.
  const lock = LockService.getUserLock();
  const isLocked = lock.tryLock(10000);
  try {
    const props = PropertiesService.getScriptProperties();
    const entries = moneyFrom_(props.getProperties());
    const known = entries.find((m) => m.id === id || m.twin === id || (m.updates || []).some((u) => u.twin === id));
    if (known) return Object.assign({ store: known.name, amount }, foreign, { isNew: false });
    // Wallet can tell about the new amount too, see updateBuy_
    const update = isRevolut ? null : updateOf_(entries, buy);
    if (update) {
      update.change.twin = id;
      putMoney_(update.m.id, update.m);
      return Object.assign({ store: update.m.name, amount }, foreign, { isNew: false, merged: true });
    }
    const twin = twinOf_(entries, Object.assign({}, buy, { name: store }));
    if (twin) {
      const name = isRevolut ? store : twin.name;
      putMoney_(twin.id, Object.assign(twin, { name, via: 'both', twin: id }, buy.updates ? { updates: buy.updates.map((u) => Object.assign(u, { twin: twin.id })) } : {}));
      // Revolut's name can fit a payment mission that the other one didn't.
      const cleared = !twin.undone && !paidBy_(entries, twin).length && !twin.needsRate ? clearByPurchase_(Object.assign({}, twin, { name }), 'revolut') : null;
      return Object.assign({ store: name, amount }, foreign, { isNew: false, merged: true }, cleared ? { cleared } : {});
    }
    if (entries.length >= MONEY_ENTRIES) refuse_('Too many purchases');
    const entry = Object.assign({ at, kind: 'buy', amount, name: store, via: isRevolut ? 'revolut' : null }, foreign, { rate: buy.rate, needsRate: buy.needsRate, updates: buy.updates });
    putMoney_(id, entry);
    // Without a rate, nobody knows yet what it paid. settleRates_ does it at the next sync.
    const cleared = buy.needsRate ? null : clearByPurchase_(Object.assign({ id }, entry), isRevolut ? 'revolut' : 'purchase');
    return Object.assign({ store, amount }, foreign, buy.needsRate ? { needsRate: true } : {}, { isNew: true }, cleared ? { cleared } : {});
  } finally {
    if (isLocked) lock.releaseLock();
  }
}

// The purchase from the other source that is this one, or null. The closest one, when there are more.
function twinOf_(entries, buy) {
  const at = Date.parse(buy.at);
  return entries
    .filter((m) => m.kind === 'buy' && !m.twin && (m.via === 'revolut') !== buy.isRevolut && sameBuyAmount_(atFirst_(m), buy))
    .map((m) => ({ m, apart: Math.abs(Date.parse(m.at) - at) }))
    .filter(({ m, apart }) => isSameMoment_(m, buy.name, apart))
    .sort((a, b) => a.apart - b.apart)
    .map(({ m }) => m)[0] || null;
}
const isSameMoment_ = (m, name, apart) => apart <= SAME_BUY_ANY_NAME * 60000 || (apart <= SAME_BUY_MINUTES * 60000 && sameMerchant_(m.name, name));
// What it cost before Revolut changed it, because that is what Wallet told
function atFirst_(m) {
  const [first] = m.updates || [];
  return first ? Object.assign({}, m, { original: first.from, amount: m.currency ? Math.round(first.from * m.rate) : first.from }) : m;
}
// The entries that this purchase made: the mission it cleared, and the prep step of a heist it paid
const paidBy_ = (entries, buy) => entries.filter((m) => m.id !== buy.id && ['clear', 'prep'].includes(m.kind) && m.via !== 'receipt' && m.at === buy.at && m.amount === buy.amount);

// The same amount of one purchase. In kroner to the øre. In one other currency, the originals to the cent. Converted,
// the kroner within 3% or 2 kr: Wallet can tell the kroner the bank took, and that rate isn't the day's.
function sameBuyAmount_(a, b) {
  const ore = (n) => Math.round(n * 100);
  if (a.currency && a.currency === b.currency) return Math.abs(ore(a.original) - ore(b.original)) <= 1;
  if (a.needsRate || b.needsRate) return false;
  if (a.currency || b.currency) return Math.abs(a.amount - b.amount) <= slack_(Math.max(a.amount, b.amount), true);
  return Math.abs(ore(a.amount) - ore(b.amount)) <= 1;
}
// How far apart two amounts of one payment can be
const slack_ = (amount, isForeign) => (isForeign ? Math.max(CLEAR_KR, amount * FOREIGN_SLACK) : CLEAR_KR);

// Looser than sameStore_, because the amount and the time say a lot already: "Musikbox Eu" is "Musikbox", and
// "LYDBOGPAY" is "Lydbog", because one contains the other.
const REGION = ['eu', 'dk', 'com', 'int', 'intl', 'europe'];
function sameMerchant_(a, b) {
  if (sameStore_(a, b)) return true;
  const [x, y] = [a, b].map((name) => storeWords_(name).filter((w) => !REGION.includes(w)).join(''));
  return x.length >= 3 && y.length >= 3 && (x.includes(y) || y.includes(x));
}

/* ---------- Revolut ---------- */

// Missions Revolut sends each notification of the Revolut app: { title, body, time }. Two kinds count:
//   title "Musikbox", body "⚒ Paid 12,50 kr. at Musikbox\n⚠️ DKK Balance: 345,67 kr."
//   title "Musikbox", body "🛍️ You spent 18,40 €\nEUR balance: 96,30 €", also with "at Musikbox"
//     A purchase, like one from Wallet (saveBuy_), in any currency. The store is in the line, or else it's the title
//   title "City Bus", body "🚌 Payment updated from 2 € to 5,20 €\nEUR balance: 91,10 €"
//     The new amount of an earlier purchase, see updateBuy_
// The rest (money in, top-ups, exchanges, transfers, declined payments, offers) is ignored, and only counted for
// checkSetup. The latest balance of each currency is kept, for the Cash screen. The body itself is never kept, and
// nothing of it is logged.
// The signs of an amount. "kr" is always Danish, "$" is US dollars.
const FOREIGN = '(?:us)?\\$|[€£]|(?:eur|usd|gbp|sek|nok|chf|pln|czk|huf|isk|ron|bgn|try|thb|jpy|cad|aud)(?!\\p{L})';
const SIGNS = { '€': 'EUR', $: 'USD', us$: 'USD', '£': 'GBP' };
const KRONER = 'kr(?:oner)?(?!\\p{L})\\.?|dkk(?!\\p{L})|,-';
const NUMBER_ = '\\d+(?:[.,]\\d+)*';
// "18,40 €", "€18.40" or "12 kr."
const SUM_ = `(?:(?:${KRONER}|${FOREIGN})\\s*[-−]?\\s*${NUMBER_}|[-−]?\\s*${NUMBER_}\\s*(?:${KRONER}|${FOREIGN}))`;
// After an amount: "at" and the store, or nothing. The line breaks can be lost, so the balance or an emoji can follow.
// So "You spent 900 kr. this week" isn't a purchase, and "Paid 200 kr. to Alex" neither.
const AFTER_SUM = '\\s*(?:at(?!\\p{L})\\s*(.*)|[.!]?\\s*(?:(?:\\p{Extended_Pictographic}|(?:[a-z]{3}\\s+)?balance(?!\\p{L})).*)?)$';
const PAID_AT = /(?<!\p{L})(?<!(?<!\p{L})(?:were|was|been|got|get|being)\s+)paid\s+(.+?)\s+at(?:\s+(.*))?$/iu;
const SPENT = new RegExp(`(?<!\\p{L})you(?:['’]ve)?\\s+spent\\s+(${SUM_})${AFTER_SUM}`, 'iu');
const UPDATED = new RegExp(`(?<!\\p{L})payment\\s+updated\\s+from\\s+(${SUM_})\\s+to\\s+(${SUM_})${AFTER_SUM}`, 'iu');
// In the title or another line: then no money went out, or it's a summary of more than one purchase
const NOT_A_PAYMENT = /(?<!\p{L})(declined|refund(ed)?|reversed|reverted|unsuccessful|(payment|card|transaction) (has )?failed|did(n['’]t| not) go through|weekly|monthly|summary|recap|(this|last|your) (week|month|year))(?!\p{L})/iu;
const ANY_AMOUNT = new RegExp(`(?:\\p{Sc}|(?<!\\p{L})(?:${KRONER}|${FOREIGN}))\\s*[-−]?\\s*\\d|\\d\\s*(?:\\p{Sc}|${KRONER}|${FOREIGN})`, 'iu');
function saveBank_(body) {
  if (JSON.stringify(body).length > BANK_MAX) refuse_('The notification is too big');
  if (typeof body.body !== 'string') refuse_('There is no body');
  // Shortcuts can send the line breaks as \n. A space between thousands is a special one, which clean_ would make a normal one
  const text = body.body.replace(/\\n/g, '\n').replace(/(\d)[\u00a0\u2009\u202f](?=\d{3})/g, '$1');
  const title = typeof body.title === 'string' ? clean_(body.title, 100) : '';
  const at = purchasedAt_(body.time);
  const balances = balancesIn_(text);
  const lines = text.split(/\r?\n|\u2028/).map((line) => clean_(line, 300));
  const find = (pattern) => {
    const i = lines.findIndex((line) => pattern.test(line));
    return i >= 0 && ![title].concat(lines.filter((line, n) => n !== i)).some((other) => NOT_A_PAYMENT.test(other)) ? lines[i].match(pattern) : null;
  };
  // On one line, the balance can come right after the store.
  const storeIn = (after) => clean_((after || '').replace(/\s*(?:\p{Extended_Pictographic}|(?<!\p{L})(?:[a-z]{3}\s+)?balance(?!\p{L})).*$/iu, '')
    .replace(/[\s.,;:!·•-]+$/u, ''), 40) || clean_(title, 40) || 'Revolut';
  const updated = find(UPDATED);
  const paid = !updated && (find(PAID_AT) || find(SPENT));
  const answer = updated ? updateBuy_({ store: storeIn(updated[3]), at, from: readAmount_(updated[1]), to: readAmount_(updated[2]) })
    : paid ? saveBuy_(Object.assign({ store: storeIn(paid[2]), at, isRevolut: true }, priced_(paid[1]))) : null; // in kroner, also from another currency
  const hasAmount = ANY_AMOUNT.test(`${title}\n${text}`.replace(/(?:[a-z]{3}\s+)?(?<!\p{L})balance\s*:?[^\n]*/giu, ''));
  noteBank_({ at, balances, isIgnored: !answer, hasAmount });
  return answer || { ignored: true };
}

// "Payment updated from 2 € to 5,20 €": a bus first takes a small amount, and the real one later. It changes the purchase of
// `from` at that store in the last 3 days, so only the difference comes off, or goes back. Its time stays: `updates` has when
// it changed, because a balance or a salary can be in between. Then only the difference counts after it (js/money.js).
// What it cleared or paid for a heist changes too. Without an earlier purchase, it's one of `to`. null when there is nothing to do.
function updateBuy_({ store, at, from, to }) {
  if (isNaN(from.value) || isNaN(to.value)) refuse_('The amount is too big');
  const lock = LockService.getUserLock(); // like saveBuy_
  const isLocked = lock.tryLock(10000);
  try {
    const entries = moneyFrom_(PropertiesService.getScriptProperties().getProperties());
    const apart = (time) => Date.parse(at) - Date.parse(time);
    const here = entries.filter((m) => m.kind === 'buy' && apart(m.at) >= -60000 && apart(m.at) <= UPDATE_DAYS * 86400000 && sameMerchant_(m.name, store));
    const before = priceOf_(from.value, from.currency);
    // One that I undid stays undone, so another one goes first
    const old = here.filter((m) => sameBuyAmount_(m, before)).sort((a, b) => Boolean(a.undone) - Boolean(b.undone))[0];
    const answer = (m, isNew) => Object.assign({ store: m.name, amount: m.amount }, m.currency ? { original: m.original, currency: m.currency } : {}, m.needsRate ? { needsRate: true } : {}, { isNew, updated: true });
    if (old) {
      const paid = paidBy_(entries, old);
      // With the rate it had, so the difference is only about the amount
      const price = priceOf_(to.value, to.currency, old.currency === to.currency ? old.rate : null);
      const change = { at, from: from.value, to: to.value, more: price.needsRate ? 0 : ore_(price.amount - old.amount) };
      const next = Object.assign({}, old, { original: null, currency: null, rate: null, needsRate: null }, price,
        { name: store, via: old.via || 'both', updates: (old.updates || []).concat(change) });
      // Wallet was first with the new amount
      const twin = twinOf_(entries.filter((m) => m.id !== old.id && !m.via && !m.undone), Object.assign({ at, name: store, isRevolut: true }, price));
      if (twin) {
        change.twin = twin.id;
        putMoney_(twin.id, Object.assign(twin, { undone: true }));
      }
      putMoney_(old.id, next);
      paid.forEach((m) => putMoney_(m.id, Object.assign(m, { amount: next.amount }, m.currency ? { original: next.original, currency: next.currency, rate: next.rate } : {})));
      const cleared = !next.undone && !next.needsRate && next.amount && !paid.length ? clearByPurchase_(next, 'revolut') : null;
      return Object.assign(answer(next, false), cleared ? { cleared } : {});
    }
    // The same notification twice
    const known = here.find((m) => (m.updates || []).some((u) => u.from === from.value && u.to === to.value && Math.abs(apart(u.at)) <= SAME_BUY_MINUTES * 60000));
    if (known) return answer(known, false);
  } finally {
    if (isLocked) lock.releaseLock();
  }
  if (!to.value) return null;
  return saveBuy_(Object.assign({ store, at, isRevolut: true, updates: [{ at, from: from.value, to: to.value, more: 0 }] }, priceOf_(to.value, to.currency)));
}

// The change that this purchase from Wallet is about: { m, change }, or null
function updateOf_(entries, buy) {
  return entries.filter((m) => m.kind === 'buy').flatMap((m) => (m.updates || []).map((change) => ({ m, change })))
    .find(({ m, change }) => !change.twin && isSameMoment_(m, buy.store, Math.abs(Date.parse(change.at) - Date.parse(buy.at)))
      && sameBuyAmount_(Object.assign({}, m, { original: change.to, amount: m.currency ? Math.round(change.to * m.rate) : change.to }), buy)) || null;
}

// Every balance in the text: "DKK Balance: 345,67 kr. EUR balance: 96,30 €" to [{ currency: "DKK", balance: 345.67 }, ...]. The sign
// says which currency, or else the code before it, or else it's kroner. One below 0 is left out.
const BALANCE = /(?<!\p{L})(?:([a-z]{3})\s+)?balance\s*:?\s*(?=([^\n]{0,40}))/giu;
function balancesIn_(text) {
  return [...String(text).matchAll(BALANCE)].map(([, code, rest]) => {
    const found = /^\s*[-−]/.test(rest) ? null : readAmount_(rest.replace(/(?:[a-z]{3}\s+)?balance.*$/iu, ''));
    if (!found || isNaN(found.value)) return null;
    const isCode = code && new RegExp(`^(?:${FOREIGN})$`, 'iu').test(code);
    return { currency: found.isPlain && isCode ? code.toUpperCase() : found.currency, balance: found.value };
  }).filter(Boolean);
}

// Only the balances and when, and the times of what was ignored (`withAmount`: those that had an amount), never any text.
function noteBank_({ at, balances, isIgnored, hasAmount }) {
  const bank = readBank_(load_('bank', {}));
  const week = Date.now() - 8 * 86400000;
  const add = (times, isOne) => times.filter((time) => Date.parse(time) > week).concat(isOne ? [at] : []).slice(-200);
  balances.forEach(({ currency, balance }) => {
    const last = bank.balances[currency];
    if (!last || at >= last.at) bank.balances[currency] = { balance, at };
  });
  save_('bank', { balances: bank.balances, ignored: add(bank.ignored, isIgnored), withAmount: add(bank.withAmount, isIgnored && hasAmount) });
}
// Before 22 December 2026 there was only one balance, in kroner
function readBank_(bank) {
  const { balances, balance, at, ignored, withAmount } = bank || {};
  return { balances: balances || (at && typeof balance === 'number' ? { DKK: { balance, at } } : {}), ignored: ignored || [], withAmount: withAmount || [] };
}
// For the app: [{ currency, balance, at, kr }], kroner first. `kr` is what it is in kroner, and isn't there without a rate.
function revolutBalances_(saved) {
  const { balances } = readBank_(saved);
  return Object.keys(balances).sort((a, b) => (b === 'DKK') - (a === 'DKK') || (a < b ? -1 : 1)).map((currency) => {
    const { balance, at } = balances[currency];
    const { amount, needsRate } = balance ? priceOf_(balance, currency) : { amount: 0 };
    return Object.assign({ currency, balance, at }, needsRate ? {} : { kr: amount });
  });
}

// For checkSetup, without amounts: "2 payments this week (1 also from Wallet), 3 notifications ignored (1 with an amount), last at
// 19:40". When purchases are missing and that second number grows, Revolut has a new wording.
function bankSummary_(today) {
  const all = PropertiesService.getScriptProperties().getProperties();
  const bank = readBank_(load_('bank', {}, all));
  const monday = mondayOf_(today);
  const paid = moneyFrom_(all).filter((m) => m.kind === 'buy' && ['revolut', 'both'].includes(m.via));
  const week = paid.filter((m) => day_(new Date(m.at)) >= monday);
  const thisWeek = (times) => times.filter((time) => day_(new Date(time)) >= monday).length;
  const balanceAt = Object.keys(bank.balances).map((currency) => bank.balances[currency].at).sort().pop();
  const last = paid.map((m) => m.at).concat(bank.ignored).sort().pop();
  if (!last) return 'nothing yet. Make the Missions Revolut automation, see SETUP.md';
  const both = week.filter((m) => m.via === 'both').length;
  const some = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return `${some(week.length, 'payment')} this week${both ? ` (${both} also from Wallet)` : ''}, ${some(thisWeek(bank.ignored), 'notification')} ignored (${thisWeek(bank.withAmount)} with an amount), last at ${clockOf_(last, today)}`
    + `${balanceAt ? `. The balance is from ${clockOf_(balanceAt, today)}` : ''}`;
}
// "14:05", or "14:05 on 2026-12-13"
function clockOf_(at, today) {
  const day = day_(new Date(at));
  return `${Utilities.formatDate(new Date(at), TZ, 'HH:mm')}${day === today ? '' : ` on ${day}`}`;
}
function mondayOf_(today) {
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  return addDays_(today, -((weekday + 6) % 7));
}

// "86", "kr 1.249,00", "-86.50 DKK" or "Paid 86,00 kr. at Netto" to { value, currency }: "DKK", "EUR"... The first
// amount in the text counts: after it can come what is left on the card.
const PAID_AMOUNT = new RegExp(`(?<!\\p{L})(${KRONER}|${FOREIGN})\\s*[-−]?\\s*(\\d+(?:[.,]\\d+)*)|(?<![\\d.,])(\\d+(?:[.,]\\d+)*)\\s*(${KRONER}|${FOREIGN})`, 'iu');
function amountIn_(value) {
  const found = readAmount_(value);
  if (!found) refuse_('There is no amount in "amount"');
  if (!(found.value > 0)) refuse_('The amount is too big, or nothing');
  return found;
}
// The same, but null without an amount, and 0 is fine. `isPlain`: only a number, so the currency is a guess
function readAmount_(value) {
  const text = clean_(String(value === undefined || value === null ? '' : value).replace(/(\d)[\u00a0\u2009\u202f](?=\d{3})/g, '$1'));
  const [, plain] = text.match(/^[-−+]?\s*(\d+(?:[.,]\d+)*)$/) || [];
  const [, before, first, second, after] = (!plain && text.match(PAID_AMOUNT)) || [];
  if (!plain && !first && !second) return null;
  const sign = plain ? 'kr' : (before || after).toLowerCase();
  const currency = new RegExp(`^(?:${KRONER})$`, 'iu').test(sign) ? 'DKK' : SIGNS[sign] || sign.toUpperCase();
  // 1 or 2 digits after the last sign are øre or cents. 3 are thousands
  const [, whole, part] = (plain || first || second).match(/^(.*?)(?:[.,](\d{1,2}))?$/);
  const amount = Number(`${whole.replace(/[.,]/g, '')}.${part || 0}`);
  return { value: amount < 1e6 ? amount : NaN, currency, isPlain: Boolean(plain) };
}

/* ---------- Other currencies ---------- */

// A purchase in any currency: { amount } in kroner, or { amount, original, currency, rate } with the amount converted
// and rounded to whole kroner. Without any rate it's { amount: 0, original, currency, needsRate: true }, kept until
// settleRates_ finds one. "Correct it" in the app fixes a rate that is a bit off.
function priced_(value) {
  const found = amountIn_(value);
  return priceOf_(found.value, found.currency);
}
function priceOf_(original, currency, known) {
  if (currency === 'DKK') return { amount: original };
  const rate = known || rateOf_(currency);
  return rate ? { amount: Math.round(original * rate), original, currency, rate } : { amount: 0, original, currency, needsRate: true };
}
// The same for a text from an email: { amount, isForeign }, or null without an amount or a rate
function inKroner_(text) {
  if (!text) return null;
  try {
    const price = priced_(text);
    return price.needsRate ? null : { amount: price.amount, isForeign: Boolean(price.currency) };
  } catch (error) { return null; } // no amount
}

// Kroner for one of the currency, from frankfurter.app once a day, kept as "rate:EUR" with "2026-12-21 7.4612".
// Only the currency's code is sent, nothing else. When it can't be reached: the last rate, then 7.46 for a euro.
// Null for another currency without any rate.
const RATE = 'rate:';
function rateOf_(currency) {
  const props = PropertiesService.getScriptProperties();
  const [day, saved] = String(props.getProperty(RATE + currency) || '').split(' ');
  const last = Number(saved) > 0 ? Number(saved) : null;
  if (day === today_() && last) return last;
  const fresh = fetchRate_(currency);
  if (fresh) {
    props.setProperty(RATE + currency, `${today_()} ${fresh}`);
    return fresh;
  }
  return last || (currency === 'EUR' ? EURO_PEG : null);
}
function fetchRate_(currency) {
  if (!/^[A-Z]{3}$/.test(currency)) return null;
  try {
    const answer = UrlFetchApp.fetch(`${RATES_URL}?from=${currency}&to=DKK`, { muteHttpExceptions: true });
    const rate = answer.getResponseCode() === 200 ? Number(((JSON.parse(answer.getContentText()) || {}).rates || {}).DKK) : NaN;
    if (rate > 0 && rate < 10000) return rate;
    console.warn('No exchange rate for %s: the answer was %s', currency, answer.getResponseCode());
  } catch (error) {
    console.warn('No exchange rate for %s. Run checkSetup and allow it to connect to an external service. %s', currency, error.message);
  }
  return null;
}

// The purchases that are waiting for a rate get one when there is one, and can then finish a payment mission.
function settleRates_() {
  const waiting = () => moneyFrom_(PropertiesService.getScriptProperties().getProperties()).filter((m) => m.needsRate && !m.undone);
  if (!waiting().length) return;
  const lock = LockService.getUserLock(); // like saveBuy_
  const isLocked = lock.tryLock(10000);
  try {
    waiting().forEach((m) => {
      const rate = rateOf_(m.currency);
      if (!rate) return;
      const settled = Object.assign(m, { amount: Math.round(m.original * rate), rate, needsRate: false });
      putMoney_(m.id, settled);
      clearByPurchase_(settled, ['revolut', 'both'].includes(m.via) ? 'revolut' : 'purchase');
    });
  } finally {
    if (isLocked) lock.releaseLock();
  }
}

// For checkSetup: "2 in another currency (1 waiting for a rate). Rates: EUR 7.46 today, USD 6.41 on 2026-12-20"
function ratesSummary_(money) {
  const all = PropertiesService.getScriptProperties().getProperties();
  const foreign = money.filter((m) => m.kind === 'buy' && m.currency);
  const waiting = foreign.filter((m) => m.needsRate && !m.undone).length;
  if (!all[RATE + 'EUR']) rateOf_('EUR'); // also to see that the script may connect
  const rates = Object.keys(PropertiesService.getScriptProperties().getProperties()).filter((k) => k.startsWith(RATE)).sort().map((k) => {
    const [day, rate] = PropertiesService.getScriptProperties().getProperty(k).split(' ');
    return `${k.slice(RATE.length)} ${Number(rate).toFixed(2)} ${day === today_() ? 'today' : `on ${day}`}`;
  });
  return `${foreign.length} in another currency${waiting ? ` (${waiting} waiting for a rate)` : ''}. Rates: ${rates.join(', ') || `none yet, a euro is ${EURO_PEG}`}`;
}

// Shortcuts can send its dates in any format. One that is far from now is a misunderstanding.
function purchasedAt_(value) {
  const now = Date.now();
  const clock = clean_(value, 60).match(/^(\d{1,2})[:.](\d\d)$/);
  const { date, time } = clock ? { date: today_(), time: `${pad_(clock[1])}:${clock[2]}` } : parseWhen_(clean_(value, 60));
  const at = date && time ? momentOf_(date, time) : NaN;
  if (Math.abs(now - at) < 60000) return new Date(now).toISOString(); // it has no seconds, and could seem to be before my last change
  return new Date(at > now - 2 * 86400000 && at < now + 600000 ? Math.min(at, now) : now).toISOString();
}
// When it's this time in Copenhagen, in milliseconds. That is 1 or 2 hours ahead of UTC.
function momentOf_(day, time) {
  const utc = Date.parse(`${day}T${time}:00Z`);
  return [2, 1].map((hours) => utc - hours * 3600000).find((at) => day_(new Date(at)) === day && Utilities.formatDate(new Date(at), TZ, 'HH:mm') === time) || utc;
}

// My monthly payments, as JSON: [{ id, name, amount, day, since }]. With a day, it goes by itself. Without
// one, I pay it myself: then it's a mission, due the day before payday. `since` is when I added it, or
// changed the day; nothing is taken for days before that.
function tidyCosts_(text, before) {
  let list;
  try { list = JSON.parse(text || '[]'); } catch (error) { return before || ''; }
  if (!Array.isArray(list)) return before || '';
  const known = readCosts_(before);
  const costs = list.slice(0, MAX_COSTS).map((cost) => {
    const { id, name, amount, day } = cost || {};
    if (!/^[a-z0-9]{4,16}$/.test(id) || !clean_(name) || !(typeof amount === 'number' && amount > 0 && amount < 1e6)) return null;
    const on = Number.isInteger(day) && day >= 1 && day <= 31 ? day : null;
    const old = known.find((k) => k.id === id);
    return { id, name: clean_(name, 40), amount: ore_(amount), day: on, since: old && old.day === on ? old.since : today_() };
  }).filter(Boolean);
  return costs.length ? stored_(costs) : '';
}
function readCosts_(text) {
  try { return JSON.parse(text) || []; } catch (error) { return []; }
}

// Its day in that month, or the last one of a short month
const costDay_ = (cost, year, month) => isoDay_(year, month, Math.min(cost.day, new Date(Date.UTC(year, month, 0)).getUTCDate()));

// The ones that go by themselves. Also last month's, for when the script couldn't run on the day.
function chargeCosts_(today) {
  const props = PropertiesService.getScriptProperties();
  const sharks = sharksFrom_(props.getProperties());
  readCosts_(props.getProperty(PRIVATE.costs)).filter((cost) => cost.day).forEach((cost) => {
    monthsAround_(today, -1, 0).forEach(([year, month]) => {
      const day = costDay_(cost, year, month);
      const id = `fix-${cost.id}-${day.slice(0, 7)}`;
      if (day < cost.since || day > today || props.getProperty(MONEY + id) || isSharks_(cost, day, sharks)) return;
      putMoney_(id, { at: new Date(momentOf_(day, '00:00')).toISOString(), kind: 'fix', amount: cost.amount, name: cost.name });
    });
  });
}

/* ---------- A purchase that is a monthly payment ---------- */

// A monthly payment with a day comes off by itself (`fix`), and when I pay it with Apple Pay or Revolut, it also comes in as a
// purchase. That is one payment. The purchase is what really happened, so that one counts, and `bill` on it says
// which `fix` it was: the app then counts that one as 0 (`once` in js/money.js). So it doesn't matter which comes first, and
// when I undo the purchase, the `fix` counts again.
// By itself only within 1 kr and 5 days, when the store is the payment's name or one I confirmed for it before. With
// another store, the app asks me once. One purchase for each payment a month. When it paid a mission from an email, up to 14
// days after its day: my card was declined then, and I paid it later.
const BILL_STORES = 'billstores'; // { payment id: [the stores I confirmed] }
const NO_STORE = ['Purchase', 'Revolut']; // what saveBuy_ gets without a name
const loadStores_ = () => load_(BILL_STORES, {});
const isBillStore_ = (cost, stores, store) => [cost.name].concat(stores[cost.id] || [])
  .some((name) => sameStore_(name, store) || name.toLowerCase() === store.toLowerCase());

// { links: [{ buy, bill }], asks: [{ id, bills: [{ id, name }] }] }: what is sure, and what only I know
function billMatches_(today) {
  const all = PropertiesService.getScriptProperties().getProperties();
  const costs = readCosts_(all[PRIVATE.costs]).filter((cost) => cost.day);
  if (!costs.length) return { links: [], asks: [] };
  const entries = moneyFrom_(all);
  const active = entries.filter((m) => !m.undone);
  const byId = new Map(entries.map((m) => [m.id, m]));
  const stores = loadStores_();
  const sharks = sharksFrom_(all);
  const taken = new Set(active.map((m) => m.bill).filter(Boolean));
  // A step of a heist isn't a monthly payment
  const steps = new Set(active.filter((m) => m.kind === 'clear' && String(m.mission).startsWith('heist-')).map((m) => `${m.at} ${m.amount}`));
  const repaid = new Set(active.filter((m) => m.kind === 'clear' && m.via !== 'receipt' && String(m.mission).startsWith('mail-')).map((m) => `${m.at} ${m.amount}`));
  const start = active.filter((m) => ['salary', 'set'].includes(m.kind)).pop();
  const oldest = [addDays_(today, -ASK_DAYS), start && (start.from || day_(new Date(start.at)))].filter(Boolean).sort()[0];
  const pairs = active.filter((m) => m.kind === 'buy' && !m.bill && !m.shark && !m.needsRate && !steps.has(`${m.at} ${m.amount}`)).flatMap((buy) => {
    const on = day_(new Date(buy.at));
    return costs.flatMap((cost) => monthsAround_(on, -1, 1).map(([year, month]) => {
      const day = costDay_(cost, year, month);
      const id = `fix-${cost.id}-${day.slice(0, 7)}`;
      const fix = byId.get(id);
      const apart = Math.abs(daysBetween_(on, day));
      const off = Math.abs((fix || cost).amount - buy.amount);
      const most = day < on && repaid.has(`${buy.at} ${buy.amount}`) ? REPAID_DAYS : BILL_DAYS;
      if (apart > most || day < cost.since || isSharks_(cost, day, sharks) || (fix && fix.undone) || taken.has(id) || [on, day].sort()[1] < oldest) return null;
      // Converted, the day's rate isn't the bank's. That is close enough to ask, but not to be sure.
      if (off > BILL_KR + 0.001 && !(buy.currency && off <= slack_(buy.amount, true))) return null;
      return { buy, bill: id, name: cost.name, apart, isSure: off <= BILL_KR + 0.001 && isBillStore_(cost, stores, buy.name) };
    }));
  }).filter(Boolean).sort((a, b) => a.apart - b.apart || (a.buy.at < b.buy.at ? -1 : 1));
  const linked = new Set();
  const links = pairs.filter(({ buy, bill, isSure }) => {
    if (!isSure || linked.has(buy.id) || taken.has(bill)) return false;
    linked.add(buy.id);
    taken.add(bill);
    return true;
  });
  const asks = new Map();
  pairs.filter(({ buy, bill }) => !linked.has(buy.id) && !taken.has(bill))
    .forEach(({ buy, bill, name }) => asks.set(buy.id, (asks.get(buy.id) || []).concat({ id: bill, name })));
  return { links, asks: [...asks].map(([id, bills]) => ({ id, bills })) };
}

// Notes what is sure, and returns what to ask me. On every sync and every 30 minutes, so it also works when the
// payment was charged first, or when I add it in the settings later.
function matchBills_(today) {
  const found = billMatches_(today);
  if (!found.links.length) return found.asks;
  const lock = LockService.getUserLock(); // like saveBuy_, which can be merging that purchase
  const isLocked = lock.tryLock(10000);
  try {
    const { links, asks } = billMatches_(today);
    links.forEach(({ buy, bill }) => putMoney_(buy.id, Object.assign({}, buy, { bill })));
    return asks;
  } finally {
    if (isLocked) lock.releaseLock();
  }
}

// What I answered, or undid: `bill` is the payment's "fix-<payment>-<month>", or "no"
function answerBill_(id, bill) {
  const props = PropertiesService.getScriptProperties();
  const all = props.getProperties();
  const buy = readMoney_(id, all[MONEY + id]);
  if (!buy || buy.kind !== 'buy' || buy.undone || buy.bill === bill) return;
  // Which failed payment it was, see paymentAsks_. That isn't a `bill`: it can still be a monthly payment too.
  if (String(bill).startsWith('mail-')) {
    const item = !paidBy_(moneyFrom_(all), buy).length && openItems_(all).find((i) => i.id === bill && isFailedBuy_(buy, i));
    if (item) clearMission_(item, buy, ['revolut', 'both'].includes(buy.via) ? 'revolut' : 'purchase', all);
    return;
  }
  if (/^(inst|hit|money)-/.test(bill)) { answerHit_(buy, bill, all); return; }
  const costIn = (text) => (String(text).match(/^fix-([a-z0-9]{4,16})-\d{4}-\d\d$/) || [])[1];
  const stores = loadStores_();
  if (bill === 'no') {
    // It was a mistake, so the store isn't sure any more either
    const cost = costIn(buy.bill);
    if (cost && stores[cost]) save_(BILL_STORES, Object.assign(stores, { [cost]: stores[cost].filter((name) => !sameStore_(name, buy.name) && name.toLowerCase() !== buy.name.toLowerCase()) }));
  } else {
    const cost = readCosts_(all[PRIVATE.costs]).find((c) => c.day && c.id === costIn(bill));
    if (!cost || moneyFrom_(all).some((m) => m.bill === bill && !m.undone)) return; // another browser was first
    if (!isBillStore_(cost, stores, buy.name) && !NO_STORE.includes(buy.name)) {
      save_(BILL_STORES, Object.assign(stores, { [cost.id]: (stores[cost.id] || []).concat(buy.name).slice(-10) }));
    }
  }
  putMoney_(id, Object.assign(buy, { bill }));
}

// The ones I pay myself, as errands. One that I forgot is overdue, like any other bill.
function costItems_(data, today) {
  return (data.costs || []).filter((cost) => !cost.day).flatMap((cost) => paydays_(today)
    .map((payday) => ({ payday, date: addDays_(payday, -1) }))
    .filter(({ date }) => date >= cost.since)
    .map(({ payday, date }) => ({
      id: `pay-${cost.id}-${payday}`, kind: 'bill', source: 'money', category: 'bill', title: cost.name, date, cost: money_(cost.amount, 'kr'), amount: cost.amount,
      tip: 'Finishing it takes it off what you can spend.',
    })));
}

// The last payday (today, if it's today) and the next three.
function paydays_(today) {
  const days = monthsAround_(today, -1, 3).map(([year, month]) => paydayIn_(year, month));
  const last = days.filter((day) => day <= today).length - 1;
  return days.slice(last, last + 4);
}
// The 25th, or the last business day before it. paydayIn in js/money.js is the same, and a test
// compares them.
function paydayIn_(year, month) {
  let day = isoDay_(year, month, PAYDAY);
  while (isBankClosed_(day)) day = addDays_(day, -1);
  return day;
}
// Weekends and the Danish bank closing days. Not isHoliday_, which is about work and has my own
// EXTRA_DAYS_OFF: these are fixed, and have the Friday after Ascension too.
function isBankClosed_(day) {
  if ([0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay())) return true;
  if (['01-01', '06-05', '12-24', '12-25', '12-26', '12-31'].includes(day.slice(5))) return true;
  // Maundy Thursday, Good Friday, Easter Monday, Ascension Day, the Friday after it, Whit Monday
  const easter = easter_(Number(day.slice(0, 4)));
  return [-3, -2, 1, 39, 40, 50].some((n) => addDays_(easter, n) === day);
}
// [year, month] of the months from `from` to `to`, where 0 is this one
function monthsAround_(today, from, to) {
  const now = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1;
  return Array.from({ length: to - from + 1 }, (_, i) => [Math.floor((now + from + i) / 12), ((now + from + i) % 12) + 1]);
}

// Everything that can still change what I have: since the last salary or look at my account, and my savings.
function forgetOldMoney_(today) {
  const props = PropertiesService.getScriptProperties();
  const entries = moneyFrom_(props.getProperties());
  const last = (kinds) => entries.filter((m) => kinds.includes(m.kind) && !m.undone).pop();
  const start = last(['salary', 'set']);
  const vault = last(['vault']);
  const oldest = [addDays_(today, -MONEY_DAYS), start && (start.from || day_(new Date(start.at)))].filter(Boolean).sort()[0];
  // The take of a heist goes back to its first day
  const heists = heistsFrom_(props.getProperties()).filter((h) => !h.over).map((h) => h.id);
  // And what I owe a loan shark goes back to his
  const sharks = sharksFrom_(props.getProperties()).filter((x) => !x.gone && !x.over).map((x) => x.id);
  // Without its purchase, a monthly payment would count again
  const isKept = (m) => day_(new Date([m.at].concat((m.updates || []).map((u) => u.at)).sort().pop())) >= oldest;
  const pays = (m) => m.bill && entries.some((fix) => fix.id === m.bill && isKept(fix));
  entries.filter((m) => !isKept(m) && !pays(m) && m !== vault && !heists.includes(m.heist) && !sharks.includes(m.shark)).forEach((m) => props.deleteProperty(MONEY + m.id));
}

/* ---------- Payments that finish by themselves ---------- */

// A bill, a debt or a failed payment, or a heist's prep step that costs something. Finishing one raises Respect: by 3,
// or by 5 when it was overdue.
const isPaymentItem_ = (item) => FAMILY[item.kind] === 'payment' || ['bill', 'debt'].includes(item.category) || Boolean(item.heist && item.amount);
const clearId_ = (missionId) => `clear-${missionId}`;

// Who wants the money. Older items don't have `store`, but their title does.
function storeOf_(item) {
  if (item.store) return item.store;
  const [, name] = String(item.title || '').match(/^(?:Settle your|Fix your|Pay) (.+?)(?: debt| payment)?$/) || [];
  return name && !/^(the bill|a debt)$/i.test(name) ? name : '';
}

// "SOUNDCLOUD.COM", "SoundCloud Ltd" and "Sound Cloud" are one store. So are "Netto" and "Netto Nørrebro 1234".
const LEGAL = /(?<![\p{L}\d])(aps|a\/s|as|i\/s|ivs|k\/s|p\/s|amba|inc|ltd|llc|gmbh|ab|oy|bv|sa|plc|corp|co|limited)(?![\p{L}\d])\.?/giu;
function storeWords_(text) {
  return String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/aa/g, 'a')
    .replace(/^\s*[a-z]{2,8}\s*\*\s*/, '') // "PAYPAL *SPOTIFY", "SumUp *Kaffebar": the one in between
    .replace(/(?<![\p{L}\d])www\./gu, '')
    .replace(/\.(com|dk|net|org|io|co|app|eu|se|no|de|uk)(?![\p{L}\d])/gu, ' ')
    .replace(LEGAL, ' ')
    .split(/[^\p{L}\d&]+/u).filter((w) => w && !/^\d+$/.test(w));
}
function sameStore_(a, b) {
  const [x, y] = [storeWords_(a), storeWords_(b)];
  if (!x.length || !y.length) return false;
  if (x.join('') === y.join('')) return x.join('').length >= 3;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.join('').length >= 3 && short.every((w) => long.includes(w));
}
// A purchase and a receipt of one payment: the same store, about the same amount, a few days apart.
// In another currency, within 3%.
const samePayment_ = (entry, store, amount, at, isForeign) => sameStore_(entry.name, store)
  && Math.abs(entry.amount - amount) <= slack_(Math.max(entry.amount, amount), isForeign || Boolean(entry.currency))
  && Math.abs(Date.parse(entry.at) - Date.parse(at)) <= SAME_PAYMENT_DAYS * 86400000;

// { original, currency, rate } of a text in another currency, to keep with the entry
function originalOf_(text) {
  const { value, currency } = amountIn_(text);
  return { original: value, currency, rate: rateOf_(currency) };
}

// A receipt in my email settled a payment mission: it's finished, and its amount comes off my cash once.
// Not when it was taken already: by a purchase of the same store and amount, or as a monthly payment that
// goes by itself. Only the store, amount, date and mission are kept, never the email.
function recordClears_(items) {
  const props = PropertiesService.getScriptProperties();
  const all = props.getProperties();
  const entries = moneyFrom_(all);
  const buys = entries.filter((m) => m.kind === 'buy' && !m.undone);
  const isUsed = (buy) => paidBy_(entries, buy).length || entries.some((m) => m.kind === 'clear' && m.twin === buy.id);
  // A loan shark's instalment comes off by itself too
  const fixed = readCosts_(all[PRIVATE.costs]).filter((cost) => cost.day).concat(sharksFrom_(all).filter((x) => !x.gone));
  const oldest = Date.now() - MONEY_DAYS * 86400000;
  items.filter((item) => item.cleared && item.cleared.at > oldest).forEach((item) => {
    // Another email about the same failed payment can have been cleared already
    const twins = items.filter((other) => isSameFailure_(other, item));
    const ids = [item].concat(twins).reduce((list, i) => list.concat(i.id, i.also || []), []);
    if (ids.some((id) => all[MONEY + clearId_(id)])) return;
    const at = new Date(item.cleared.at).toISOString();
    const store = storeOf_(item);
    const price = inKroner_(item.cleared.cost) || inKroner_(item.cost);
    const amount = price && price.amount;
    const isNamed = !amount || fixed.some((cost) => sameStore_(cost.name, store)) || buys.some((buy) => samePayment_(buy, store, amount, at, price.isForeign));
    // Paid under another name: `twin` says which purchase, so it isn't used twice
    const other = isNamed ? null : buys.find((buy) => isFailedBuy_(buy, item) && !isUsed(buy));
    const late = isOverdue_(item, day_(new Date(item.cleared.at)));
    const original = price && price.isForeign ? originalOf_(item.cleared.cost || item.cost) : {};
    const entry = Object.assign({ at, kind: 'clear', amount: amount || 0, name: store || item.title, mission: item.id, via: 'receipt', late, charge: !isNamed && !other, twin: other && other.id }, original);
    putMoney_(clearId_(item.id), entry);
    entries.push(Object.assign({ id: clearId_(item.id) }, entry));
    all[MONEY + clearId_(item.id)] = JSON.stringify(entry);
    if (!all[DONE + item.id]) props.setProperty(DONE + item.id, `${at} 0 ${late ? 'paylate' : 'pay'}`);
  });
}

// A purchase from Missions Purchase or Missions Revolut pays the payment mission of the same store, when the amounts are within
// 2 kr, or when the mission has no amount in kroner. It took the money already, so the clear takes nothing.
// When more than one mission fits, none is finished. Returns the store of the one it finished.
// When no mission has that store's name, a failed payment of exactly this amount counts, see isFailedBuy_.
// `isNew`: the ids of missions that were only just found, see clearPaidMail_. Then it only finishes one of those.
function clearByPurchase_(buy, via, isNew) {
  const props = PropertiesService.getScriptProperties();
  const all = props.getProperties();
  // A receipt came first: this is the same payment, so that one takes nothing off any more.
  const receipt = moneyFrom_(all).find((m) => m.kind === 'clear' && m.via === 'receipt' && (m.charge || String(m.mission).startsWith('heist-')) && !m.undone
    && samePayment_(m, buy.name, buy.amount, buy.at, Boolean(buy.currency)));
  if (receipt) {
    putMoney_(receipt.id, Object.assign(receipt, { charge: false }));
    const prep = readMoney_(prepId_(receipt.mission), all[MONEY + prepId_(receipt.mission)]);
    if (prep && prep.pocket && !prep.undone) putMoney_(prep.id, Object.assign(prep, { back: true }));
    return null;
  }
  const left = openItems_(all);
  const named = left.filter((item) => isPaymentItem_(item) && !item.friend && idsOf_(item).some((id) => /^(mail|chat)-/.test(id)) && sameStore_(storeOf_(item), buy.name));
  const open = named.filter((item) => !isNew || isAfterMail_(buy, item));
  const costOf = (item) => inKroner_(item.cost);
  const near = open.filter((item) => !costOf(item) || Math.abs(costOf(item).amount - buy.amount) <= slack_(buy.amount, Boolean(buy.currency) || costOf(item).isForeign));
  const exact = near.filter((item) => costOf(item));
  // A heist's step only has my guess of the amount, so an exact one goes first.
  const steps = isNew ? [] : left.filter((item) => stepFits_(item, buy.name, buy.amount) && !near.includes(item));
  let list = exact.length ? exact : near.concat(steps);
  if (!named.length && !steps.length && buy.bill !== 'no') {
    // A receipt came first, and calls the company something else: it's the same payment, like above
    const items = load_('mail', {}).items || [];
    const before = moneyFrom_(all).find((m) => m.kind === 'clear' && m.via === 'receipt' && m.charge && !m.undone
      && Math.abs(Date.parse(m.at) - Date.parse(buy.at)) <= FAILED_DAYS * 86400000
      && items.some((item) => item.id === m.mission && isFailedBuy_(buy, item)));
    if (before) {
      putMoney_(before.id, Object.assign(before, { charge: false, twin: buy.id }));
      return null;
    }
    list = left.filter((item) => isFailedBuy_(buy, item));
  }
  if (list.length !== 1) return null;
  const item = list[0];
  if (isNew && !isNew.has(item.id)) return null;
  return clearMission_(item, buy, via, all);
}

const idsOf_ = (item) => [item.id].concat(item.aliases || []);
// The missions that aren't finished or cleared
function openItems_(all) {
  const data = loadAll_();
  return currentItems_(data, today_()).filter((item) => !item.cleared && !idsOf_(item).some((id) => data.done.has(id) || all[MONEY + clearId_(id)]));
}

// This purchase finishes this mission. Returns the store.
function clearMission_(item, buy, via, all) {
  const props = PropertiesService.getScriptProperties();
  const late = isOverdue_(item, day_(new Date(buy.at)));
  const store = (!item.heist && storeOf_(item)) || buy.name;
  const original = buy.currency ? { original: buy.original, currency: buy.currency, rate: buy.rate } : {};
  putMoney_(clearId_(item.id), Object.assign({ at: buy.at, kind: 'clear', amount: buy.amount, name: store, mission: item.id, via: via || 'purchase', late }, original));
  if (item.heist) putPrep_(item, buy.at, buy.amount, true);
  if (!all[DONE + item.id]) props.setProperty(DONE + item.id, `${buy.at} 0 ${late ? 'paylate' : 'pay'}`);
  return store;
}

// The email that my card was declined is only read at the next scan, and by then I can have paid already. So for the missions
// of new emails, this looks at the purchases since. Not one that paid something else, and only for new ones: which
// purchase paid what, was decided for the others when it came in.
const isAfterMail_ = (buy, item) => typeof item.at === 'number' && Date.parse(buy.at) >= item.at - 60000; // a purchase can be without seconds
function clearPaidMail_(items) {
  const open = items.filter((item) => isPaymentItem_(item) && !item.cleared);
  if (!open.length) return;
  const isNew = new Set(open.map((item) => item.id));
  const entries = moneyFrom_(PropertiesService.getScriptProperties().getProperties());
  const clears = entries.filter((m) => m.kind === 'clear');
  entries.filter((m) => m.kind === 'buy' && !m.undone && !m.needsRate
    && open.some((item) => (isAfterMail_(m, item) && sameStore_(storeOf_(item), m.name)) || isFailedBuy_(m, item))
    && !paidBy_(entries, m).length && !clears.some((c) => c.twin === m.id || samePayment_(c, m.name, m.amount, m.at, Boolean(m.currency))))
    .forEach((m) => clearByPurchase_(m, ['revolut', 'both'].includes(m.via) ? 'revolut' : 'purchase', isNew));
}

/* ---------- A failed payment, under more than one name ---------- */

// The company without its country and legal form: "Musikbox Ireland Limited" is "Musikbox". storeWords_ takes off
// Ltd, Inc, ApS, A/S, GmbH and the like.
const COUNTRY = ['ireland', 'irland', 'denmark', 'danmark', 'sweden', 'sverige', 'norway', 'norge', 'finland', 'germany', 'deutschland',
  'france', 'netherlands', 'nederland', 'luxembourg', 'uk', 'usa', 'eu', 'europe', 'europa', 'international', 'sarl', 'sas', 'dac'];
const companyOf_ = (name) => storeWords_(name).filter((w) => !COUNTRY.includes(w)).join('');
// The same amount in the same currency, exactly. Both from readAmount_, or null.
const isSamePrice_ = (a, b) => Boolean(a && b) && a.currency === b.currency && Math.round(a.value * 100) === Math.round(b.value * 100);

const isFailure_ = (item) => item.kind === 'payment' && item.source === 'email';
const isClose_ = (a, b) => Math.abs(a.at - b.at) <= SAME_FAILURE_HOURS * 3600000;
// Two emails about one failed payment, such as one from the company and one from Stripe
function isSameFailure_(a, b) {
  if (!isFailure_(a) || !isFailure_(b) || !isClose_(a, b)) return false;
  const company = companyOf_(storeOf_(a));
  return Boolean(company) && company === companyOf_(storeOf_(b)) && (!a.cost || !b.cost || isSamePrice_(readAmount_(a.cost), readAmount_(b.cost)));
}

// My bank can call the company something else altogether. Then a purchase can be a failed payment when it's exactly its
// amount and currency, within 3 days after the email. Not one that I said wasn't it.
function isFailedBuy_(buy, item) {
  if (!isFailure_(item) || buy.needsRate || buy.bill === 'no') return false;
  const after = Date.parse(buy.at) - item.at;
  const paid = { currency: buy.currency || 'DKK', value: buy.currency ? buy.original : buy.amount };
  return after >= -60000 && after <= FAILED_DAYS * 86400000 && isSamePrice_(readAmount_(item.cost), paid);
}

// The purchases that can be more than one failed payment, so only I know: [{ id, bills: [{ id, name }] }], like
// billMatches_. Not one whose store has a mission of its name.
function paymentAsks_() {
  const all = PropertiesService.getScriptProperties().getProperties();
  const entries = moneyFrom_(all);
  const clears = entries.filter((m) => m.kind === 'clear');
  const oldest = Date.now() - (FAILED_DAYS + FADE_DAYS) * 86400000;
  const buys = entries.filter((m) => m.kind === 'buy' && !m.undone && !m.needsRate && !m.bill && !m.shark && Date.parse(m.at) > oldest && !paidBy_(entries, m).length
    && !clears.some((c) => c.twin === m.id || samePayment_(c, m.name, m.amount, m.at, Boolean(m.currency))));
  if (!buys.length) return [];
  const left = openItems_(all);
  return buys.map((buy) => {
    if (left.some((item) => isPaymentItem_(item) && sameStore_(storeOf_(item), buy.name))) return null;
    const fits = left.filter((item) => isFailedBuy_(buy, item));
    return fits.length > 1 ? { id: buy.id, bills: fits.map((item) => ({ id: item.id, name: storeOf_(item) || item.title })) } : null;
  }).filter(Boolean);
}
// One question per purchase, also when it can be a monthly payment too
function joinAsks_(monthly, failed) {
  const asks = new Map();
  monthly.concat(failed).forEach(({ id, bills }) => asks.set(id, (asks.get(id) || []).concat(bills)));
  return [...asks].map(([id, bills]) => ({ id, bills }));
}

/* ---------- Heists ---------- */

// My big savings goals. One property per heist, "heist:<id>", so two browsers can change two of them:
//   { name, target, deadline, cut, autoCut, autoSince, steps: [{ id, title, due, estimate, pocket }], created, started, over }
// target and cut are kroner, and cut is for every payday. With autoCut I have a recurring transfer, so the script
// counts it by itself, for the paydays after `autoSince`. The first one that isn't over is the active one, since the
// day `started`; the others wait. `skipped` are the paydays without a cut, because a loan shark was alive. `over` is how it ended: { kind: "complete" or "over", day, take, steps, of, onTime, cuts }.
// The take isn't kept here: it's the sum of the entries with this heist in "My cash". Whether a step is done isn't
// either: every step is a mission, "heist-<heist>-<step>", and is finished like any other. js/heist.js has the same sums.
const HEIST = 'heist:';
const isHeistId_ = (id) => typeof id === 'string' && /^[a-z0-9]{4,16}$/.test(id);
const stepMission_ = (heist, step) => `heist-${heist.id}-${step.id}`;
const prepId_ = (missionId) => `prep-${missionId}`;
const isDay_ = (day) => /^\d{4}-\d\d-\d\d$/.test(day) && !isNaN(Date.parse(day));

function heistsFrom_(all) {
  return Object.keys(all).filter((k) => k.startsWith(HEIST)).map((k) => {
    try { return Object.assign({ id: k.slice(HEIST.length) }, JSON.parse(all[k])); } catch (error) { return null; }
  }).filter(Boolean).sort((a, b) => (a.created < b.created ? -1 : a.created > b.created ? 1 : a.id < b.id ? -1 : 1));
}
function putHeist_(heist) {
  const kept = Object.assign({}, heist);
  delete kept.id;
  PropertiesService.getScriptProperties().setProperty(HEIST + heist.id, stored_(kept));
}

// From the app's settings: one heist, or { id, gone: true }. One that is over can only be removed. What the script
// keeps itself (started, over, autoSince) isn't taken from the app. Never log any of it.
function saveHeist_(text, today) {
  let sent;
  try { sent = JSON.parse(text); } catch (error) { return; }
  const { id, gone, name, target, deadline, cut, autoCut, steps, created } = sent || {};
  if (!isHeistId_(id)) return;
  const props = PropertiesService.getScriptProperties();
  if (gone) { props.deleteProperty(HEIST + id); return; }
  const heists = heistsFrom_(props.getProperties());
  const before = heists.find((h) => h.id === id);
  const isKroner = (n) => typeof n === 'number' && n > 0 && n < 1e8;
  if ((before && before.over) || !clean_(name) || !isKroner(target) || !isDay_(deadline)) return;
  if (!before && (deadline <= today || heists.filter((h) => !h.over).length >= MAX_HEISTS)) return;
  putHeist_({
    id, name: clean_(name, 40), target: ore_(target), deadline, cut: isKroner(cut) ? ore_(cut) : 0, autoCut: Boolean(autoCut),
    autoSince: !autoCut ? undefined : before && before.autoCut ? before.autoSince : today,
    steps: (Array.isArray(steps) ? steps : []).filter((s) => s && isHeistId_(s.id) && clean_(s.title)).slice(0, MAX_STEPS).map((s) => ({
      id: s.id, title: clean_(s.title, 70), due: isDay_(s.due) ? s.due : undefined, estimate: isKroner(s.estimate) ? ore_(s.estimate) : undefined, pocket: s.pocket ? true : undefined,
    })),
    created: before ? before.created : new Date(isNaN(Date.parse(created)) ? Date.now() : Math.min(Date.parse(created), Date.now())).toISOString(),
    started: before ? before.started : undefined, skipped: before ? before.skipped : undefined,
  });
}

// The take: everything that was put in, minus what I corrected. A step paid from the savings was in it already.
const takeOf_ = (entries, heistId) => ore_(entries.filter((m) => m.heist === heistId && !m.undone && !m.pocket).reduce((sum, m) => sum + m.amount, 0));

// The paydays after `after` and before the deadline, until `until`. Not the one of the deadline itself.
function heistPaydays_(heist, after, until) {
  const months = (Number(until.slice(0, 4)) - Number(after.slice(0, 4))) * 12 + Number(until.slice(5, 7)) - Number(after.slice(5, 7));
  return months < 0 ? [] : monthsAround_(after, 0, months).map(([year, month]) => paydayIn_(year, month))
    .filter((day) => day > after && day <= until && day < heist.deadline && !(heist.skipped || []).includes(day));
}

// The active heist: counts the cuts that went by themselves, and ends it. Then the next one starts.
function noteHeists_(today) {
  const props = PropertiesService.getScriptProperties();
  const waiting = heistsFrom_(props.getProperties()).filter((h) => !h.over);
  if (!waiting.length) return;
  const trips = trips_(load_('shortcut', { reminders: [], events: [] }), today, true);
  const sharks = sharksFrom_(props.getProperties()).filter(isAlive_);
  const pausedSince = sharks.map((x) => day_(new Date(x.created))).sort()[0];
  for (let i = 0; i < waiting.length; i++) {
    const heist = waiting[i];
    if (!heist.started) { heist.started = today; putHeist_(heist); }
    // While I owe a loan shark, a payday has no cut, and nobody misses it later
    const skipped = !pausedSince ? [] : heistPaydays_(heist, heist.started, today).filter((day) => day >= pausedSince && !props.getProperty(`${MONEY}cut-${heist.id}-${day}`));
    if (skipped.length) { heist.skipped = (heist.skipped || []).concat(skipped).slice(-60); putHeist_(heist); }
    if (heist.autoCut && heist.cut) {
      const after = heist.autoSince > heist.started ? heist.autoSince : heist.started;
      heistPaydays_(heist, after, today).filter((day) => !props.getProperty(`${MONEY}cut-${heist.id}-${day}`)).forEach((day) => {
        // From the start of payday, like the salary, so it comes off the new one also when I enter that later.
        putMoney_(`cut-${heist.id}-${day}`, { at: new Date(momentOf_(day, '00:00')).toISOString(), kind: 'cut', amount: heist.cut, heist: heist.id });
      });
    }
    heist.over = heistEnd_(heist, props.getProperties(), trips, today);
    if (!heist.over || (pausedSince && heist.over.kind === 'over')) return; // paused, its time isn't up
    putHeist_(heist);
  }
}

// With the target in, it's complete on the deadline, or when a trip over that day begins. Without it, there is
// time until the end of the deadline, and then it's just over. undefined while it goes on.
function heistEnd_(heist, all, trips, today) {
  const entries = moneyFrom_(all);
  const take = takeOf_(entries, heist.id);
  const isHit = take >= heist.target;
  const isAway = trips.some((t) => t.from <= today && t.from <= heist.deadline && t.to >= heist.deadline);
  if (!(today > heist.deadline || (isHit && (isAway || today === heist.deadline)))) return undefined;
  const isStepDone = (step) => { const done = all[DONE + stepMission_(heist, step)]; return Boolean(done) && !readDone_(done).dropped; };
  const paydays = heist.cut ? heistPaydays_(heist, heist.started, today) : [];
  const isOnTime = (day) => entries.some((m) => m.id === `cut-${heist.id}-${day}` && !m.undone && day_(new Date(m.at)) <= addDays_(day, CUT_DAYS));
  return { kind: isHit ? 'complete' : 'over', day: today, take, steps: heist.steps.filter(isStepDone).length, of: heist.steps.length, onTime: paydays.filter(isOnTime).length, cuts: paydays.length };
}

// The prep steps of the active heist, as errands. The words of the title decide the category and the place, like
// with a reminder. Each is there from 3 days before its day, or right away without one.
function heistItems_(data) {
  const heist = (data.heists || []).find((h) => !h.over);
  return !heist ? [] : heist.steps.map((step) => {
    const item = describe_({ title: step.title }, BRAIN.reminder(step.title, ''));
    return Object.assign(item, {
      id: stepMission_(heist, step), kind: 'prep', source: 'heist', heist: heist.id, heistName: heist.name, pocket: Boolean(step.pocket),
      date: step.due || null, time: null, created: heist.started || null,
      cost: step.estimate ? `≈ ${money_(step.estimate, 'kr')}` : item.cost, amount: step.estimate || null,
    });
  });
}

// Whether this payment is for this step: all words of the store are in the step's title, and the amount is about what
// I guessed. Without a guess there is nothing to check it with, so then I finish it myself.
function stepFits_(item, store, amount) {
  if (!item.heist || !item.amount) return false;
  const words = storeWords_(store).filter((w) => !REGION.includes(w));
  const title = storeWords_(item.title);
  const name = words.join('');
  const isNamed = name.length >= 3 && (words.every((w) => title.includes(w)) || (name.length >= 6 && title.join('').includes(name)));
  return isNamed && (!amount || Math.abs(item.amount - amount) <= Math.max(CLEAR_KR, item.amount * STEP_PART));
}

// What the step cost goes in the take, once. `isTaken`: a purchase took it off my cash.
function putPrep_(item, at, amount, isTaken) {
  if (!amount) return;
  putMoney_(prepId_(item.id), { at, kind: 'prep', amount, name: item.title, heist: item.heist, mission: item.id, pocket: item.pocket, back: item.pocket && isTaken });
}

// A receipt in my email finishes the step of its store, like recordClears_ does for a payment mission. Only
// new ones, and not one about a payment that finished something already.
function recordStepReceipts_(closers) {
  const receipts = closers.filter((c) => c.store && c.closes.includes('payment'));
  if (!receipts.length) return;
  const props = PropertiesService.getScriptProperties();
  receipts.forEach((c) => {
    const all = props.getProperties();
    const data = loadAll_();
    const heist = data.heists.find((h) => !h.over);
    if (!heist || day_(new Date(c.at)) < (heist.started || today_())) return;
    const at = new Date(c.at).toISOString();
    const price = inKroner_(c.cost);
    const amount = price && price.amount;
    const isForeign = Boolean(price && price.isForeign);
    const isKnown = data.money.some((m) => m.kind === 'clear' && !m.undone && sameStore_(m.name, c.store) && Math.abs(Date.parse(m.at) - c.at) <= SAME_PAYMENT_DAYS * 86400000
      && (!amount || Math.abs(m.amount - amount) <= slack_(amount, isForeign || Boolean(m.currency))));
    const fits = isKnown ? [] : currentItems_(data, today_()).filter((item) => stepFits_(item, c.store, amount)
      && ![item.id].concat(item.aliases || []).some((id) => data.done.has(id) || all[MONEY + clearId_(id)]));
    if (fits.length !== 1) return;
    const [item] = fits;
    const paid = amount || item.amount || 0;
    const isBought = data.money.some((m) => m.kind === 'buy' && !m.undone && samePayment_(m, c.store, paid, at, isForeign));
    const late = isOverdue_(item, day_(new Date(c.at)));
    // From the savings, it never comes off what I can spend. Without an amount in the email, nobody knows how much.
    putMoney_(clearId_(item.id), { at, kind: 'clear', amount: paid, name: c.store, mission: item.id, via: 'receipt', late, charge: Boolean(amount) && !isBought && !item.pocket });
    putPrep_(item, at, paid, isBought);
    props.setProperty(DONE + item.id, `${at} 0 ${late ? 'paylate' : 'pay'}`);
  });
}

// For checkSetup, without names or amounts, because Google keeps logs
function heistSummary_(today) {
  const { heists, money } = loadAll_();
  const open = heists.filter((h) => !h.over);
  if (!heists.length) return 'none yet. Plan one in the app, under Settings';
  const cuts = open.length ? money.filter((m) => m.kind === 'cut' && m.heist === open[0].id && !m.undone).length : 0;
  return `${open.length ? `1 active, ${cuts} ${cuts === 1 ? 'cut' : 'cuts'} so far, ${daysBetween_(today, open[0].deadline)} days left` : 'none active'}, ${Math.max(0, open.length - 1)} waiting, ${heists.length - open.length} over`;
}

/* ---------- Loan sharks ---------- */

// A debt that I beat like a boss: the opposite of a heist. What I pay is gone, and what I owe goes down. One property each, "shark:<id>":
//   { name, owed, fee, instalment, day, auto, extra, created, since, promises, days, over }
// `owed` is what I owed when I made it, and `fee` a % of what is left, every month on `day`. `instalment` goes on that day too; with
// `auto` by itself, and else I pay it. `extra` is what I want to pay on every payday. `since`: instalments after this day
// count. What is left isn't kept here: it's `owed` plus the corrections (`owe`) minus the hits in "My cash". js/shark.js has the same sums.
//   promises  what I said on payday: { "2027-01-25": { amount, at } }, with 0 for "Not this month"
//   days      the days with a hit, for Respect
//   over      { day, paid, fees, hits }, once he's at 0
// One that I removed keeps only `gone`, `days` and `over`, because Respect is about what I did.
const SHARK = 'shark:';
const isAlive_ = (shark) => !shark.gone && !shark.over;
const instId_ = (shark, day) => `inst-${shark.id}-${day.slice(0, 7)}`;
const hitId_ = (shark, payday) => `hit-${shark.id}-${payday}`;

function sharksFrom_(all) {
  return Object.keys(all).filter((k) => k.startsWith(SHARK)).map((k) => {
    try { return Object.assign({ id: k.slice(SHARK.length) }, JSON.parse(all[k])); } catch (error) { return null; }
  }).filter(Boolean).sort((a, b) => (a.created < b.created ? -1 : a.created > b.created ? 1 : a.id < b.id ? -1 : 1));
}
function putShark_(shark) {
  const kept = Object.assign({}, shark);
  delete kept.id;
  PropertiesService.getScriptProperties().setProperty(SHARK + shark.id, stored_(kept));
}
// With `cost`, the monthly payment that is his instalment
function sharksForApp_(data) {
  return data.sharks.filter((x) => !x.gone).map((x) => Object.assign({}, x, { cost: (data.costs.find((cost) => isSharkCost_(cost, x)) || {}).id }));
}

// From the app: the whole shark, or { id, gone: true }. What the script keeps itself (since, days, over) isn't taken from it, and
// `owed` only once: after that, it's corrected with an `owe` in my cash. Never log any of it.
function saveShark_(text, today) {
  let sent;
  try { sent = JSON.parse(text); } catch (error) { return; }
  const { id, gone, name, owed, fee, instalment, day, auto, extra, created, promises } = sent || {};
  if (!isHeistId_(id)) return;
  const sharks = sharksFrom_(PropertiesService.getScriptProperties().getProperties());
  const before = sharks.find((x) => x.id === id);
  if (gone) {
    if (before) putShark_({ id, gone: true, created: before.created, days: before.days, over: before.over });
    return;
  }
  const isKroner = (n) => typeof n === 'number' && n >= 0 && n < 1e8;
  const isFee = typeof fee === 'number' && fee >= 0 && fee <= 50;
  if ((before && !isAlive_(before)) || !clean_(name) || !(owed > 0) || !isKroner(owed) || !isFee || ![instalment, extra].every(isKroner)) return;
  if (!(Number.isInteger(day) && day >= 1 && day <= 31) || (!before && sharks.filter(isAlive_).length >= MAX_SHARKS)) return;
  // Another browser can have said something about another payday
  const said = Object.assign({}, before && before.promises);
  Object.keys(promises || {}).filter(isDay_).forEach((payday) => {
    const { amount, at } = promises[payday] || {};
    const isNew = !said[payday] || said[payday].at < at;
    if (isKroner(amount) && !isNaN(Date.parse(at)) && isNew) said[payday] = { amount: ore_(amount), at: new Date(at).toISOString() };
  });
  putShark_({
    id, name: clean_(name, 40), owed: before ? before.owed : ore_(owed), fee, instalment: ore_(instalment), day, auto: Boolean(auto), extra: ore_(extra),
    created: before ? before.created : new Date(isNaN(Date.parse(created)) ? Date.now() : Math.min(Date.parse(created), Date.now())).toISOString(),
    since: before && before.day === day ? before.since : today,
    promises: Object.fromEntries(Object.keys(said).sort().slice(-6).map((payday) => [payday, said[payday]])), days: before ? before.days : [],
  });
}

// What an entry takes off what I owe
const hitWorth_ = (m, shark) => (m.shark === shark.id && !m.undone && ['hit', 'inst', 'buy'].includes(m.kind) ? m.amount : 0);
// Below 0 when the last hit was more than he was owed
function owedNow_(entries, shark) {
  return ore_(entries.reduce((sum, m) => sum + (m.shark === shark.id && m.kind === 'owe' && !m.undone ? m.amount : 0) - hitWorth_(m, shark), shark.owed));
}
const feeOf_ = (shark, left) => Math.round(Math.max(0, left) * shark.fee / 100);
// What an instalment is, with this much left: the last one is only the rest
const instOf_ = (shark, left) => ({ amount: ore_(Math.min(shark.instalment, Math.max(0, left))), fee: feeOf_(shark, left) });

// The days of his instalments after `since`, until `until`
function instDays_(shark, until) {
  const months = (Number(until.slice(0, 4)) - Number(shark.since.slice(0, 4))) * 12 + Number(until.slice(5, 7)) - Number(shark.since.slice(5, 7));
  return months < 0 ? [] : monthsAround_(shark.since, 0, months).map(([year, month]) => costDay_(shark, year, month)).filter((day) => day > shark.since && day <= until);
}

// A monthly payment that is his instalment too: about the same day, and either his name with the instalment, with or without the fee, or
// exactly the same amount and day.
function isSharkCost_(cost, shark) {
  if (!cost.day || !shark.instalment || shark.gone) return false;
  const apart = Math.abs(cost.day - shark.day);
  const isNamed = sameStore_(cost.name, shark.name) && Math.min(apart, 31 - apart) <= BILL_DAYS
    && cost.amount >= shark.instalment - BILL_KR && cost.amount <= shark.instalment + feeOf_(shark, shark.owed) + BILL_KR;
  return isNamed || (!apart && Math.abs(cost.amount - shark.instalment) <= BILL_KR);
}
// Then the instalment counts, and that payment doesn't. Also not once he's at 0, because there is nothing left to pay.
const isSharks_ = (cost, day, sharks) => sharks.some((x) => isSharkCost_(cost, x) && day > x.since);

// An email from him about money. While he's alive his instalment says it all: a bill for it, a reminder or a failed payment would be a
// second mission about the same thing.
function isFromShark_(item, shark, stores) {
  return item.source === 'email' && isPaymentItem_(item) && isBillStore_(shark, stores, storeOf_(item) || '?');
}
function isSharkMail_(item, data) {
  const alive = (data.sharks || []).filter((x) => isAlive_(x) && x.instalment);
  if (!alive.length) return false;
  const stores = loadStores_();
  return alive.some((x) => {
    if (!isFromShark_(item, x, stores)) return false;
    const price = item.kind === 'bill' && inKroner_(item.cost);
    return !price || (price.amount >= x.instalment - CLEAR_KR && price.amount <= x.instalment + feeOf_(x, x.owed) + CLEAR_KR);
  });
}

// Everything that goes by itself, on every sync and every 30 minutes: the instalments of their day, what an email says about them,
// the purchases that are hits, and whether he's at 0. Returns what to ask, like matchBills_.
function noteSharks_(today) {
  const props = PropertiesService.getScriptProperties();
  if (!sharksFrom_(props.getProperties()).some((x) => !x.gone)) return [];
  const lock = LockService.getUserLock(); // like saveBuy_
  const isLocked = lock.tryLock(10000);
  try {
    const alive = () => sharksFrom_(props.getProperties()).filter(isAlive_);
    alive().forEach((shark) => chargeShark_(shark, today));
    alive().forEach(readSharkMail_);
    const asks = matchHits_(today);
    sharksFrom_(props.getProperties()).filter((x) => !x.gone).forEach((shark) => settleShark_(shark, today));
    return asks;
  } finally {
    if (isLocked) lock.releaseLock();
  }
}

// An instalment that goes by itself counts as paid on its day
function chargeShark_(shark, today) {
  if (!shark.auto) return;
  const props = PropertiesService.getScriptProperties();
  instDays_(shark, today).filter((day) => !props.getProperty(MONEY + instId_(shark, day))).forEach((day) => {
    const { amount, fee } = instOf_(shark, owedNow_(moneyFrom_(props.getProperties()), shark));
    if (amount || fee) putMoney_(instId_(shark, day), { at: new Date(momentOf_(day, '00:00')).toISOString(), kind: 'inst', amount, fee, name: shark.name, shark: shark.id });
  });
}

// His emails: a failed payment or a reminder after an instalment means that it wasn't paid, and a receipt after that that it was.
function readSharkMail_(shark) {
  const stores = loadStores_();
  const mails = (load_('mail', {}).items || []).filter((item) => typeof item.at === 'number' && isFromShark_(item, shark, stores));
  mails.forEach((item) => {
    const all = PropertiesService.getScriptProperties().getProperties();
    const until = day_(new Date(item.cleared ? item.cleared.at : item.at));
    const day = instDays_(shark, until).pop();
    const m = day && readMoney_(instId_(shark, day), all[MONEY + instId_(shark, day)]);
    if (!m) return;
    if (!item.cleared && ['payment', 'debt'].includes(item.kind) && !m.undone && item.at > Date.parse(m.at)) {
      putMoney_(m.id, Object.assign(m, { undone: true, failed: new Date(item.at).toISOString() }));
      PropertiesService.getScriptProperties().deleteProperty(DONE + m.id);
    } else if (item.cleared && m.undone && item.cleared.at > Date.parse(m.failed || m.at)) {
      payInst_(shark, day, new Date(item.cleared.at).toISOString(), null, 'receipt');
    }
  });
}

// An instalment that was paid at another moment than its day, by a purchase or a receipt. More than it was lowers what I owe too.
function payInst_(shark, day, at, paid, via) {
  const props = PropertiesService.getScriptProperties();
  const all = props.getProperties();
  const id = instId_(shark, day);
  const saved = readMoney_(id, all[MONEY + id]);
  const { amount, fee } = saved ? { amount: saved.amount, fee: saved.fee || 0 } : instOf_(shark, owedNow_(moneyFrom_(all), shark));
  putMoney_(id, { at, kind: 'inst', amount: paid && paid > amount + fee + BILL_KR ? ore_(paid - fee) : amount, fee, name: shark.name, shark: shark.id, via });
  if (!all[DONE + id]) props.setProperty(DONE + id, `${at} 0`); // the mission about it, and the boss that it can be
}

// The purchases from Revolut and Wallet that are hits: { links, asks }. At his name, or a store I confirmed for him:
//   the same amount as a hit I logged myself, within 3 days: that one
//   an instalment, with or without the fee, within 5 days of its day, or later when it wasn't paid: that one
//   anything else: a hit of its own
// With another name, one of the first two is a question.
function hitMatches_(today) {
  const all = PropertiesService.getScriptProperties().getProperties();
  const entries = moneyFrom_(all);
  const active = entries.filter((m) => !m.undone);
  const stores = loadStores_();
  const taken = new Set(active.map((m) => m.bill).filter(Boolean));
  const oldest = addDays_(today, -ASK_DAYS);
  const [links, asks] = [[], []];
  sharksFrom_(all).filter((x) => !x.gone && (!x.over || x.over.day >= oldest)).forEach((shark) => {
    const left = owedNow_(entries, shark);
    const days = shark.instalment ? instDays_(shark, addDays_(today, BILL_DAYS)) : [];
    active.filter((m) => m.kind === 'buy' && !m.bill && !m.needsRate && (!m.shark || m.shark === shark.id) && m.at >= shark.created).forEach((buy) => {
      const on = day_(new Date(buy.at));
      const isNamed = isBillStore_(shark, stores, buy.name);
      if (!isNamed && on < oldest) return;
      const isAbout = (amount) => Math.abs(amount - buy.amount) <= BILL_KR + 0.001;
      const isNear = (amount) => isAbout(amount) || Boolean(buy.currency && Math.abs(amount - buy.amount) <= slack_(buy.amount, true));
      const hits = active.filter((m) => m.kind === 'hit' && m.shark === shark.id && !taken.has(m.id) && isNear(m.amount)
        && Math.abs(Date.parse(m.at) - Date.parse(buy.at)) <= SAME_PAYMENT_DAYS * 86400000)
        .sort((a, b) => Math.abs(Date.parse(a.at) - Date.parse(buy.at)) - Math.abs(Date.parse(b.at) - Date.parse(buy.at)));
      // One that was a hit already can only turn out to be the one I logged later
      const insts = buy.shark ? [] : days.map((day) => {
        const id = instId_(shark, day);
        const m = entries.find((e) => e.id === id);
        const { amount, fee } = m ? { amount: m.amount, fee: m.fee || 0 } : instOf_(shark, left);
        const apart = daysBetween_(day, on);
        const isOpen = !m || m.undone; // not paid, as far as I know
        const fits = isNear(amount) || isNear(amount + fee) || (isNamed && isOpen && apart > 0 && buy.amount > amount + fee);
        return amount && fits && !taken.has(id) && (Math.abs(apart) <= BILL_DAYS || (isOpen && apart > 0)) ? { id, day, apart: Math.abs(apart), isSure: isAbout(amount) || isAbout(amount + fee) || buy.amount > amount + fee } : null;
      }).filter(Boolean).sort((a, b) => a.apart - b.apart);
      const sure = isNamed && ((hits[0] && isAbout(hits[0].amount) && { bill: hits[0].id }) || (insts[0] && insts[0].isSure && { bill: insts[0].id, day: insts[0].day }));
      if (sure) {
        taken.add(sure.bill);
        links.push(Object.assign({ buy, shark }, sure));
      } else if (hits.length || insts.length) {
        if (!buy.shark) asks.push({ id: buy.id, bills: hits.slice(0, 1).concat(insts.slice(0, 1)).map(({ id }) => ({ id, name: shark.name })) });
      } else if (isNamed && !buy.shark && !shark.over) {
        links.push({ buy, shark });
      }
    });
  });
  return { links: links.filter((link, i) => links.findIndex((other) => other.buy.id === link.buy.id) === i), asks };
}
function matchHits_(today) {
  const { links } = hitMatches_(today);
  if (!links.length) return hitMatches_(today).asks;
  links.forEach((link) => linkHit_(link));
  return hitMatches_(today).asks;
}
function linkHit_({ buy, shark, bill, day }) {
  const all = PropertiesService.getScriptProperties().getProperties();
  if (!bill) { putMoney_(buy.id, Object.assign({}, buy, { shark: shark.id })); return; }
  const inst = day && readMoney_(bill, all[MONEY + bill]);
  if (day && (!inst || inst.undone)) payInst_(shark, day, buy.at, buy.amount, 'purchase');
  putMoney_(buy.id, Object.assign({}, buy, { bill, shark: null }));
}
// I said yes: this purchase was that hit or instalment. Its store is his from now on.
function answerHit_(buy, bill, all) {
  const entries = moneyFrom_(all);
  const shark = sharksFrom_(all).find((x) => !x.gone && (entries.some((m) => m.id === bill && m.shark === x.id) || bill.startsWith(`inst-${x.id}-`)));
  if (!shark || entries.some((m) => m.bill === bill && !m.undone)) return; // another browser was first
  const day = bill.startsWith('inst-') ? instDays_(shark, addDays_(today_(), BILL_DAYS)).find((d) => instId_(shark, d) === bill) : null;
  if (bill.startsWith('inst-') ? !day : !entries.some((m) => m.id === bill && !m.undone)) return;
  const stores = loadStores_();
  if (!isBillStore_(shark, stores, buy.name) && !NO_STORE.includes(buy.name)) save_(BILL_STORES, Object.assign(stores, { [shark.id]: (stores[shark.id] || []).concat(buy.name).slice(-10) }));
  linkHit_({ buy, shark, bill, day });
}

// Whether he's at 0, and the days with a hit. An undone last hit brings him back, as long as everything is still in the log.
function settleShark_(shark, today) {
  if (shark.over && addDays_(shark.over.day, REOPEN_DAYS) < today) return;
  const entries = moneyFrom_(PropertiesService.getScriptProperties().getProperties());
  const hits = entries.filter((m) => hitWorth_(m, shark) > 0);
  const days = [...new Set(hits.map((m) => day_(new Date(m.at))))].sort();
  const isFree = owedNow_(entries, shark) <= 0;
  const last = entries.filter((m) => m.shark === shark.id && !m.undone).pop();
  const next = Object.assign({}, shark, { days, over: !isFree ? undefined : {
    day: shark.over ? shark.over.day : last ? day_(new Date(last.at)) : today, paid: ore_(hits.reduce((sum, m) => sum + m.amount, 0)), hits: hits.length,
    fees: ore_(entries.filter((m) => m.shark === shark.id && m.kind === 'inst' && !m.undone).reduce((sum, m) => sum + (m.fee || 0), 0)),
  } });
  if (JSON.stringify(next) !== JSON.stringify(shark)) putShark_(next);
}

// What I said yes to on payday: { payday, amount, due, isKept }. The time to do it begins when I said it. Any hit since
// that payday keeps it, or since I said it when my salary came early.
function promisesOf_(shark, entries) {
  return Object.keys(shark.promises || {}).filter((payday) => shark.promises[payday].amount > 0).sort().map((payday) => {
    const { amount, at } = shark.promises[payday];
    const said = day_(new Date(at));
    return {
      payday, amount, due: addDays_(said > payday ? said : payday, HIT_DAYS),
      isKept: entries.some((m) => ['hit', 'buy'].includes(m.kind) && hitWorth_(m, shark) > 0 && day_(new Date(m.at)) >= (said < payday ? said : payday)),
    };
  });
}

// The missions about him: an instalment that I pay myself or that failed, and what I said yes to on payday. A finished one stays,
// so the app can show it for the rest of the day.
function sharkItems_(data, today) {
  return (data.sharks || []).filter((x) => !x.gone).flatMap((shark) => {
    const left = owedNow_(data.money, shark);
    const isDone = (id) => data.done.has(id);
    const item = (id, kind, date, amount, title, more) => ({
      id, kind: 'shark', source: 'shark', category: kind === 'inst' ? 'debt' : 'bill', title, date, amount, cost: money_(amount, 'kr'), store: shark.name,
      tip: 'Pay it with Apple Pay or Revolut, and it’s done by itself.', shark: Object.assign({ id: shark.id, kind }, more),
    });
    const insts = shark.instalment ? instDays_(shark, addDays_(today, UPCOMING_DAYS)).map((day) => {
      const id = instId_(shark, day);
      const m = data.money.find((e) => e.id === id);
      const isOpen = isAlive_(shark) && (m ? m.undone : !shark.auto && left > 0);
      if (!isOpen && !isDone(id)) return null;
      const { amount, fee } = m ? { amount: m.amount, fee: m.fee || 0 } : instOf_(shark, left);
      return item(id, 'inst', day, ore_(amount + fee), `Pay ${shark.name}`, { month: day.slice(0, 7), amount, fee });
    }) : [];
    const hits = promisesOf_(shark, data.money).map(({ payday, amount, due, isKept }) => {
      const id = hitId_(shark, payday);
      const most = ore_(Math.min(amount, Math.max(0, left)));
      if ((isKept || !isAlive_(shark)) && !isDone(id)) return null;
      return item(id, 'hit', due, most || amount, `Hit ${shark.name}`, { payday, amount: most || amount });
    });
    return insts.concat(hits).filter(Boolean);
  });
}

// For checkSetup, without names or amounts, because Google keeps logs
function sharkSummary_() {
  const { sharks, money } = loadAll_();
  const all = sharks.filter((x) => !x.gone);
  if (!all.length) return 'none';
  const hits = money.filter((m) => all.some((x) => hitWorth_(m, x) > 0)).length;
  return `${all.filter(isAlive_).length} alive, ${all.filter((x) => x.over).length} at 0, ${hits} ${hits === 1 ? 'hit' : 'hits'} so far`;
}

/* ========== Messages ========== */

// Missions Messages sends { from, verdict, time, app } for a message in WhatsApp, Messages, Instagram or another
// app: the sender or the group, the one line that Apple's model on my iPhone wrote about it, when it came, and
// the app, which is optional. Never the message itself. The line is
//   MISSION | type | when | where | title     or     NONE
// type is plans, errand, payment or reply. when and where are free words, in English, French or Danish.
// NONE is answered and forgotten. Only what makes the mission is kept, in "chat", like "mail". Never log it.
const CHAT_KINDS = {
  plans: { kind: 'plan', category: 'plans' },
  plan: { kind: 'plan', category: 'plans' },
  errand: { kind: 'action' },
  payment: { kind: 'bill', category: 'bill' },
  pay: { kind: 'bill', category: 'bill' },
  reply: { kind: 'action', category: 'other' },
};
// The sender's home. A friend's home is never looked up, like in emails.
const AT_THEIRS = /^(?:at |à |a )?(?:mine|my place|my house|my flat|my apartment|chez moi|à la maison|hos mig|hjemme hos mig|hjemme|hos os|chez nous|our place|ours)$/iu;
// Their own name for a place, such as "Robin's" or "hos Robin": a home, never looked up.
const SOMEBODYS = /^(?:\p{L}[\p{L}'’-]*['’]s(?: place| house)?|(?:hos|chez) \p{Lu}\p{L}*(?: \p{Lu}\p{L}*)?)$/u;
const NO_WORDS = /^(?:-+|—|none|null|n\/a|na|nothing|unknown|\?+|ingen|intet|rien|aucun|anytime|whenever|når som helst|n'importe quand)?$/iu;
const FRENCH = [
  [/apr[eè]s[- ]demain/giu, 'i overmorgen'], [/aujourd['’]hui/giu, 'today'], [/ce soir/giu, 'tonight'], [/demain/giu, 'tomorrow'],
  [/(?<!\p{L})(?:ce |cet )?(?:apr[eè]s[- ]midi)(?!\p{L})/giu, 'afternoon'], [/(?<!\p{L})(?:ce )?matin(?!\p{L})/giu, 'morning'],
  [/(?<!\p{L})lundi(?!\p{L})/giu, 'monday'], [/(?<!\p{L})mardi(?!\p{L})/giu, 'tuesday'], [/(?<!\p{L})mercredi(?!\p{L})/giu, 'wednesday'],
  [/(?<!\p{L})jeudi(?!\p{L})/giu, 'thursday'], [/(?<!\p{L})vendredi(?!\p{L})/giu, 'friday'], [/(?<!\p{L})samedi(?!\p{L})/giu, 'saturday'],
  [/(?<!\p{L})dimanche(?!\p{L})/giu, 'sunday'], [/(?<!\p{L})janvier/giu, 'january'], [/(?<!\p{L})f[eé]vrier/giu, 'february'],
  [/(?<!\p{L})mars(?!\p{L})/giu, 'march'], [/(?<!\p{L})avril/giu, 'april'], [/(?<!\p{L})mai(?!\p{L})/giu, 'may'], [/(?<!\p{L})juin/giu, 'june'],
  [/(?<!\p{L})juillet/giu, 'july'], [/(?<!\p{L})ao[uû]t/giu, 'august'], [/(?<!\p{L})septembre/giu, 'september'],
  [/(?<!\p{L})octobre/giu, 'october'], [/(?<!\p{L})novembre/giu, 'november'], [/(?<!\p{L})d[eé]cembre/giu, 'december'],
  [/(?<!\p{L})(?:this |next |ce |på |i )?week-?end(?:en)?(?!\p{L})/giu, 'saturday'],
  [/(?<!\p{L})(?:tmrw|tmr|tomorow|tommorow)(?!\p{L})/giu, 'tomorrow'], [/(?<!\p{L})imorgen(?!\p{L})/giu, 'i morgen'],
];
const CHAT_EVENING = /(?<!\p{L})(?:tonight|evening|soir(?:ée)?|aften|i aften|dinner|middag|aftensmad|dîner|diner|drinks|apéro|apero|party|fest)(?!\p{L})/iu;
// "i morgen" is tomorrow, and "i morgen tidlig" tomorrow morning.
const CHAT_MORNING = /(?<!\p{L})(?:morning|matin|(?<!(?<!\p{L})i )morgen(?:en)?|i morges|formiddag|breakfast|brunch|morgenmad|petit[- ]déjeuner)(?!\p{L})|(?<!\p{L})i morgen tidlig/iu;
const IN_DAYS = /(?<!\p{L})(?:in|om|dans)\s+(\d{1,2})\s+(?:days|dage|jours)(?!\p{L})/iu;
const CHAT_DAY_WORDS = /(?<!\p{L})(?:tonight|evening|aften|afternoon|eftermiddag|morning|formiddag)(?!\p{L})/iu;

function saveChat_(body) {
  if (JSON.stringify(body).length > CHAT_MAX) refuse_('The message is too big');
  if (typeof body.verdict !== 'string') refuse_('There is no verdict');
  if (body.verdict.trim().length > 300) refuse_('The verdict is too long');
  const verdict = clean_(body.verdict, 300);
  if (/^none(?![\p{L}\d])/iu.test(verdict)) return { mission: null };
  if (!/^mission(?![\p{L}\d])/iu.test(verdict)) refuse_('The verdict must start with MISSION or NONE');
  const from = typeof body.from === 'string' ? clean_(body.from, 80) : '';
  if (!from) refuse_('There is no sender');
  const app = typeof body.app === 'string' ? clean_(body.app, 30) : '';
  const item = itemFromChat_(from, verdict, purchasedAt_(body.time), app);
  const saved = load_('chat', { items: [] });
  const today = today_();
  // Expired ones stay a week, so checkSetup can count them.
  const items = (saved.items || []).filter((old) => !isExpired_(old, today) || old.received >= addDays_(today, -8));
  const sameDay = (old) => old.from.toLowerCase() === item.from.toLowerCase() && (old.date || old.received) === (item.date || item.received);
  const twin = item.kind === 'invite'
    ? items.find((old) => old.kind === 'invite' && sameDay(old) && isSimilarPlan_(old.title, item.title))
    : items.find((old) => old.from === item.from && old.title.toLowerCase() === item.title.toLowerCase()
      && sameDay(old) && Math.abs(Date.parse(old.at) - Date.parse(item.at)) <= 3600000);
  if (twin && item.kind === 'invite') {
    // The second message can know the time or the place. What the first one said stays.
    const added = ['time', 'place', 'address', 'lat', 'lng', 'area', 'cost', 'amount', 'app'].filter((f) => !twin[f] && item[f]);
    added.forEach((f) => { twin[f] = item[f]; });
    if (added.includes('time') && /^When: /.test(twin.tip || '')) twin.tip = item.tip;
    if (added.length) save_('chat', { items });
    return { mission: twin.title, isNew: false, invite: true };
  }
  if (twin) return { mission: twin.title, isNew: false };
  if (items.filter((old) => old.received === item.received).length >= CHAT_PER_DAY) refuse_('Too many missions from messages today');
  save_('chat', { items: items.concat(item).slice(-CHAT_KEEP) });
  return Object.assign({ mission: item.title, isNew: true }, item.kind === 'invite' ? { invite: true } : {});
}

// "MISSION | plans | Friday at 8 | mine | Dinner" to an item, see "Items to missions".
function itemFromChat_(from, verdict, at, app) {
  const [, type = '', when = '', where = '', ...rest] = verdict.split('|').map((part) => part.trim());
  const sort = CHAT_KINDS[type.toLowerCase()];
  if (!sort) refuse_('The type must be plans, errand, payment or reply');
  const isReply = sort === CHAT_KINDS.reply;
  const said = clean_(rest.join(' | '), 120);
  if (!said && !isReply) refuse_('The verdict has no title');
  const received = day_(new Date(at));
  const time = chatWhen_(isReply ? '' : when, received, sort.kind === 'plan', said);
  const home = AT_THEIRS.test(where);
  const spot = isReply ? {} : home ? { place: `${from}’s place` } : chatPlace_(where);
  const title = isReply ? `Reply to ${from}` : home ? `${said} at ${from}’s` : said;
  const category = sort.category || BRAIN.reminder(title, `${where}`);
  const isInvite = sort.kind === 'plan';
  const item = Object.assign({
    id: `chat-${hash_([from.toLowerCase(), title.toLowerCase(), time.date || received, at].join('|'))}`,
    kind: isInvite ? 'invite' : sort.kind,
    source: 'chat',
    category,
    title,
    from,
    via: `${app || 'Message'} · ${from}`,
    at,
    received,
    date: isReply ? received : time.date,
    time: time.time,
    tip: time.words ? `When: “${time.words}”` : TIPS[category] || null,
  }, spot);
  if (sort.kind === 'bill') {
    const price = findPrice_(said);
    if (price) item.cost = price.text;
    if (spot.address) item.store = spot.place;
  }
  // An invite also keeps the app, for its tag and the link to reply, and what it costs, if the line says.
  if (isInvite) {
    const price = findPrice_(said);
    if (app) item.app = app;
    if (price) Object.assign(item, { cost: price.text, amount: price.value });
  }
  return item;
}

// Where it is. "mine" is the sender's home, which isn't looked up. A known place has its spot already; an address
// or a public place goes to the app, which looks it up like the places in emails. A district only says where.
function chatPlace_(where) {
  const text = clean_(where, 120).replace(/^(?:at|à|på|i|in)\s+(?=\p{Lu}|\d)/u, '');
  if (NO_WORDS.test(text)) return {};
  if (SOMEBODYS.test(text)) return { place: text };
  const known = knownPlace_(text);
  if (known) return spotOf_(known);
  const address = findAddress_(text);
  if (address) return { place: text, address };
  const isArea = /^(nørrebro|vesterbro|østerbro|amager|frederiksberg|valby|indre by|christianshavn|nordvest|sydhavnen|vanløse|brønshøj|nordhavn)$/i.test(text);
  return isArea ? { place: text } : { place: text, address: text };
}

// The free words of "when" to { date, time, words }, counted from the day it came. `words` is kept when they
// couldn't be read: then it's for that day, without a time. A plain 1 to 11 is in the evening for plans and
// with an evening word, unless it says morning.
function chatWhen_(when, received, isPlan, title) {
  const raw = clean_(when, 120);
  if (NO_WORDS.test(raw)) return { date: null, time: null };
  let text = raw;
  FRENCH.forEach(([pattern, word]) => { text = text.replace(pattern, word); });
  const days = findDays_(text, received, true).filter((d) => d.day >= received);
  // What is left after the dates: "20 Dec at 7" is 7, not 20.
  let rest = text;
  days.slice().reverse().forEach((d) => { rest = `${rest.slice(0, d.start)} ${rest.slice(d.end)}`; });
  const later = rest.match(IN_DAYS);
  if (later) {
    days.push({ day: addDays_(received, Number(later[1])) });
    rest = rest.replace(IN_DAYS, ' ');
  }
  const time = chatTime_(rest, isPlan, `${text} ${title}`);
  const date = days.length ? days[0].day : (time || CHAT_DAY_WORDS.test(text) ? received : null);
  if (!date && !time) return { date: received, time: null, words: raw };
  return { date, time };
}

function chatTime_(text, isPlan, about) {
  const french = text.match(/(?<![\d:.,])(\d{1,2})\s*h(?:\s*(\d{2}))?(?!\p{L})/iu);
  const plain = findTime_(text) || (french && Number(french[1]) < 24 ? `${pad_(french[1])}:${french[2] || '00'}` : null);
  const loose = !plain && text.match(/(?<![\d:.,/-])(\d{1,2})(?:[:.](\d{2}))?(?![\d/:.]|\s*(?:%|kr|st|nd|rd|th|people|personer|pers|min|h(?!\p{L})))/iu);
  const time = plain || (loose && Number(loose[1]) < 24 && Number(loose[2] || 0) < 60 ? `${pad_(loose[1])}:${loose[2] || '00'}` : null);
  if (!time || /\d\s*[ap]\.?m(?!\p{L})/iu.test(text) || /(?<!\d)0\d[:.h]/.test(text)) return time;
  const hour = Number(time.slice(0, 2));
  const isLate = hour >= 1 && hour <= 11 && (isPlan || CHAT_EVENING.test(about)) && !CHAT_MORNING.test(about);
  return isLate ? `${pad_(hour + 12)}${time.slice(2)}` : time;
}

// For checkSetup: "4 missions this week, last at 14:05"
function chatSummary_(today) {
  const items = (load_('chat', { items: [] }).items || []).filter((item) => !item.friend); // a MobilePay request isn't a message
  const monday = mondayOf_(today);
  const week = items.filter((item) => item.received >= monday);
  const last = items.map((item) => item.at).sort().pop();
  if (!last) return 'no missions yet. Make the Missions Messages automation, see SETUP.md';
  return `${week.length} mission${week.length === 1 ? '' : 's'} this week, last at ${clockOf_(last, today)}`;
}

/* ========== Friends ========== */

// Money to and from friends. Missions MobilePay sends each notification of the MobilePay app: { title, body, time, app:
// "MobilePay" }. In Danish or English, and nobody knows its exact words, so it's read broadly:
//   "Du har modtaget 140,00 kr. fra Robin", "Robin har sendt dig 140 kr.", "Robin sent you DKK 140"
//     Money I got: a `got` in "My cash", which adds to what I can spend, once
//   "Robin anmoder om 140 kr.", "Robin requests 140 kr"
//     A request: the mission "Pay Robin 140 kr" for today, kept with the ones from messages
// What I send, reminders, offers, and what failed or was cancelled never count. The text itself is never kept or logged,
// only the amount, the name and the time. What had an amount and no rule for it, is counted for checkSetup.
const FRIENDS_MAX = 2000;       // characters of one notification
const SAME_GOT_MINUTES = 3;     // the same amount from the same friend, this close, is the same notification
const SAME_REQUEST_DAYS = 14;   // a reminder of a request this long after it isn't a new one
const ARRIVED_DAYS = 14;        // money that came in finishes a reminder about it for this long
const isMobilePay_ = (body) => typeof body.app === 'string' && /mobile\s?pay/i.test(body.app.slice(0, 40));

const words_ = (list) => new RegExp(`(?<!\\p{L})(?:${list})(?!\\p{L})`, 'iu');
// \p{Lu} means nothing in a pattern that ignores case, so the words around a name are written both ways
const NAME = "\\p{Lu}[\\p{L}'’-]*(?: (?:(?:af|von|van|de|der|el|al) )?(?:\\p{Lu}\\.(?= \\p{Lu})|\\p{Lu}[\\p{L}'’-]*)){0,3}";
const NO_NAME_WORD = /^(?:mobilepay|vipps|du|you|vi|we|har|has|have|er|is|dig|din|your|penge|money|kr|dkk|en|a|ny|new|nye|overførsel|betaling|payment|transfer|anmodning|request|husk|påmindelse|reminder|hej|hi)(?!\p{L})/iu;
const FROM_NAME = new RegExp(`(?<!\\p{L})(?:[Ff]ra|[Ff]rom|FRA|FROM|af|by) (${NAME})`, 'u');
const NAME_DOES = new RegExp(`(?<!\\p{L})(${NAME}) (?:har |has |is |vil gerne |would like )?(?:lige |netop |just )?(?:sendt?|sendte|overført|overførte|betalt|betalte|sent|transferred|paid|anmode[rt]|anmodede|beder|bedt|bad|request(?:s|ed|ing)|asks|asked|asking)(?!\\p{L})`, 'u');

const FELL_THROUGH = words_('mislyk\\p{L}*|fejlede|fejlet|afvist|afviste|afslået|annuller\\p{L}*|tilbagekaldt|trukket tilbage|udløbet|udløb|(?:blev|kunne|er|gik|kan) ikke|ikke gennemført|failed|declined|rejected|cancell?ed|expired|unsuccessful|refunded|(?:could|did|was|can|has|have)(?: not|n[\'’]t)|not completed');
const REMINDS = words_('påmind\\p{L}*|reminder|reminds?|reminding|husk|remember|rykker|don[\'’]t forget|glem ikke');
const OFFERS = words_('tilbud\\p{L}*|rabat\\p{L}*|bonus|cashback|gavekort\\p{L}*|kupon\\p{L}*|konkurrence\\p{L}*|vind|vinde|spar|op til|offers?|discounts?|vouchers?|gift ?cards?|coupons?|win|save|up to|chance|box|boks|boksen|indsamling\\p{L}*');
const A_REQUEST = words_('anmod\\p{L}*|beder(?: dig)? om|bedt(?: dig)? om|request(?:s|ed|ing)?|ask(?:s|ed|ing)?(?: you)? for');
const PAID_MY_REQUEST = words_('(?:betalt|accepteret|godkendt) din anmodning|(?:paid|accepted|approved) your request');
// Money I send, or ask for: "Du har sendt", "Betaling til Robin", "Robin har modtaget 140 kr. fra dig"
const BY_ME = [
  words_('du (?:har )?(?:lige |netop |nu )?(?:sendt|sendte|sender|overført|overførte|overfører|betalt|betalte|betaler|anmodet|anmodede|anmoder)'),
  words_('you(?:[\'’]ve| have)? (?:just )?(?:sent|paid|transferred|requested)'),
  words_('(?:din|your) (?:anmodning|request|betaling|payment|overførsel|transfer)'),
  /(?<!\p{L})(?:sendt|overført|betalt|betaling|overførsel|sent|transferred|paid|payment|transfer)\s+(?:[\d.,]+\s*(?:kr\.?|dkk)\s+|(?:kr\.?|dkk)\s*[\d.,]+\s+)?(?:er |is )?(?:til|to)\s+(?!(?:dig|you|din|your|mig|me)(?!\p{L}))/iu,
];
const FROM_ME = /(?<!\p{L})(?:modtaget|modtog|fået|fik|received|got)(?!\p{L})[^\n]*(?<!\p{L})(?:fra dig|from you)(?!\p{L})/iu;
const THEY_GOT = /(?<!\p{L})(?<!(?<!\p{L})(?:du|you) )(?:har|has|have)\s+(?:lige |netop |nu |just |now )?(?:modtaget|fået|received|got|gotten)(?!\p{L})/iu;
const I_GOT = words_('du (?:har )?(?:lige |netop |nu )?(?:modtaget|modtog|fået|fik)|you(?:[\'’]ve| have)? (?:just |now )?(?:received|got|gotten)');
const GOT = words_('modtaget|modtog|received|(?:sendt|sendte|overført|overførte|betalt|betalte|givet|gav|sent|paid|transferred|gave|given)(?: [^\\n]{0,40}?)?(?: til| to)? (?:dig|you)|har (?:lige |netop )?overført|overførte|has (?:just )?transferred|transferred');

// What a notification says: { is: 'got' | 'request', amount, name }, or { is: 'known' } for what never counts, or
// { is: 'unknown' }. What says that I got money and also has a word that forbids it is unknown too, so checkSetup counts it.
function readFriend_(title, body) {
  // What a friend wrote along is in quotes, if the app shows it
  const text = `${title}\n${body}`.replace(/["“”„«»][^"“”„«»\n]{0,200}["“”„«»]/g, ' ')
    .replace(/(\d)[\u00a0\u2009\u202f](?=\d{3})/g, '$1').replace(/(?<![\d.,])(\d{1,3}) (?=\d{3}(?:[.,]\d\d)?\s*(?:kr|dkk))/gi, '$1')
    .replace(/((?:kr\.?|dkk)\s*\d{1,3}) (?=\d{3}(?![\d]))/gi, '$1').replace(/[^\S\n]+/g, ' ');
  const isRequest = !PAID_MY_REQUEST.test(text) && A_REQUEST.test(text);
  const isMine = !PAID_MY_REQUEST.test(text) && (BY_ME.some((pattern) => pattern.test(text)) || ((THEY_GOT.test(text) || FROM_ME.test(text)) && !I_GOT.test(text)));
  const isGot = !isMine && (PAID_MY_REQUEST.test(text) || I_GOT.test(text) || (GOT.test(text) && !/(?<!\p{L})(?:modtaget af|received by)(?!\p{L})/iu.test(text)));
  if (isMine) return { is: I_GOT.test(text) ? 'unknown' : 'known' };
  if (FELL_THROUGH.test(text)) return { is: isGot && !isRequest ? 'unknown' : 'known' };
  if (OFFERS.test(text) || (!isRequest && REMINDS.test(text))) return { is: isGot || isRequest ? 'unknown' : 'known' };
  if (!isRequest && !isGot) return { is: 'unknown' };
  const found = readAmount_(text);
  if (!found || found.currency !== 'DKK' || !(found.value > 0)) return { is: 'unknown' };
  return { is: isRequest ? 'request' : 'got', amount: found.value, name: friendIn_(title, text), isReminder: REMINDS.test(text) };
}
function friendIn_(title, text) {
  const tidy = (name) => { const one = clean_(name, 40); return one && !NO_NAME_WORD.test(one) ? one : ''; };
  const [, from] = text.match(FROM_NAME) || [];
  const [, does] = text.match(NAME_DOES) || [];
  // "Robin" as the title, and "Har sendt dig 140 kr." under it
  const alone = new RegExp(`^${NAME}$`, 'u').test(title) ? title : '';
  return tidy(from) || tidy(does) || tidy(alone);
}

function saveMobilePay_(body) {
  if (JSON.stringify(body).length > FRIENDS_MAX) refuse_('The notification is too big');
  if (typeof body.body !== 'string') refuse_('There is no body');
  const title = typeof body.title === 'string' ? clean_(body.title, 100) : '';
  const text = body.body.replace(/\\n/g, '\n');
  const at = purchasedAt_(body.time);
  const said = readFriend_(title, text);
  const answer = said.is === 'got' ? saveGot_(said, at) : said.is === 'request' ? saveRequest_(said, at) : null;
  noteMobilePay_(at, !answer, said.is === 'unknown' && ANY_AMOUNT.test(`${title}\n${text}`));
  return answer || { ignored: true };
}

function saveGot_({ amount, name }, at) {
  const lock = LockService.getUserLock(); // like saveBuy_
  const isLocked = lock.tryLock(10000);
  try {
    const entries = moneyFrom_(PropertiesService.getScriptProperties().getProperties());
    const isSameFriend = (m) => !m.name || !name || m.name.toLowerCase() === name.toLowerCase();
    // Also when I undid it: then it doesn't come back
    const known = entries.find((m) => m.kind === 'got' && m.via === 'mobilepay' && m.amount === amount && isSameFriend(m)
      && Math.abs(Date.parse(m.at) - Date.parse(at)) <= SAME_GOT_MINUTES * 60000);
    if (known) return { got: amount, isNew: false };
    if (entries.length >= MONEY_ENTRIES) refuse_('Too many entries');
    putMoney_(`got-${hash_([name.toLowerCase(), amount, at].join('|'))}`, { at, kind: 'got', amount, name, via: 'mobilepay' });
  } finally {
    if (isLocked) lock.releaseLock();
  }
  const finished = finishArrived_();
  return Object.assign({ got: amount, isNew: true }, finished ? { finished } : {});
}

// "Pay Robin 140 kr", for today. `friend` is what finishing it can take off my cash.
function saveRequest_({ amount, name, isReminder }, at) {
  const received = day_(new Date(at));
  const saved = load_('chat', { items: [] });
  const items = (saved.items || []).filter((old) => !isExpired_(old, today_()) || old.received >= addDays_(today_(), -8));
  const twin = items.find((old) => old.friend && old.friend.amount === amount && old.friend.name.toLowerCase() === name.toLowerCase()
    && Math.abs(Date.parse(old.at) - Date.parse(at)) <= (isReminder ? SAME_REQUEST_DAYS * 86400000 : 3600000));
  if (twin) return { mission: twin.title, isNew: false };
  if (items.filter((old) => old.received === received).length >= CHAT_PER_DAY) refuse_('Too many missions from messages today');
  const cost = Number.isInteger(amount) ? money_(amount, 'kr') : `${amount.toFixed(2).replace('.', ',')} kr`;
  const title = name ? `Pay ${name} ${cost}` : `Pay ${cost} on MobilePay`;
  const item = {
    id: `chat-${hash_(['mobilepay', name.toLowerCase(), amount, at].join('|'))}`, kind: 'bill', source: 'chat', category: 'bill', title,
    from: name || 'MobilePay', via: name ? `MobilePay · ${name}` : 'MobilePay', at, received, date: received, time: null,
    cost, amount, tip: 'Pay it in MobilePay.', friend: { amount, name },
  };
  save_('chat', { items: items.concat(item).slice(-CHAT_KEEP) });
  return { mission: title, isNew: true };
}

// Only the times, never any text
function noteMobilePay_(at, isIgnored, isUnknown) {
  const saved = load_('mobilepay', {});
  const week = Date.now() - 8 * 86400000;
  const add = (times, isOne) => (times || []).filter((time) => Date.parse(time) > week).concat(isOne ? [at] : []).slice(-200);
  save_('mobilepay', { last: saved.last > at ? saved.last : at, ignored: add(saved.ignored, isIgnored), unknown: add(saved.unknown, isUnknown) });
}
// For checkSetup: "money in 2 times and 1 request this week, 3 notifications ignored (1 had an amount but weren’t understood), last at 14:05"
function mobilePaySummary_(today) {
  const saved = load_('mobilepay', {});
  if (!saved.last) return 'nothing yet. Make the Missions MobilePay automation, see SETUP.md';
  const monday = mondayOf_(today);
  const isNow = (at) => day_(new Date(at)) >= monday;
  const got = moneyFrom_(PropertiesService.getScriptProperties().getProperties()).filter((m) => m.kind === 'got' && m.via === 'mobilepay' && isNow(m.at)).length;
  const asked = (load_('chat', { items: [] }).items || []).filter((item) => item.friend && isNow(item.at)).length;
  const some = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return `money in ${some(got, 'time')} and ${some(asked, 'request')} this week, ${some(saved.ignored.filter(isNow).length, 'notification')} ignored `
    + `(${saved.unknown.filter(isNow).length} had an amount but weren’t understood), last at ${clockOf_(saved.last, today)}`;
}

/* ---------- A mission about paying a friend ---------- */

// The one amount in kroner in a title, or null: "Pay Robin 140 kr", "Pay back loan 1.900 kr"
function kronerIn_(title) {
  const text = title.replace(/(?<![\d.,])(\d{1,3}) (?=\d{3}(?!\d))/g, '$1');
  const all = findAmounts_(text);
  const values = [...new Set(all.map((a) => a.value))];
  return values.length === 1 && all.every((a) => / kr$/.test(a.text)) ? values[0] : null;
}
const PAYS = /^\P{L}*(?:remember to |husk at |i |jeg )?(?:pay|repay|send|transfer|give|settle|owe|mobile ?pay|betal|tilbagebetal|overfør|giv|skylder?)(?!\p{L})/iu;
const PAYS_BACK = words_('back|repay|owe|owed|loan|iou|tilbage\\p{L}*|lån|lånet|skylder?|skyldte');
const FAMILY_WORD = words_('mom|mum|mother|dad|father|sister|brother|grandma|grandpa|mor|far|søster|bror|mormor|farmor|morfar|farfar');
// Companies, and what they send: a purchase, a receipt or my monthly payments take care of those
const NOT_A_FRIEND = words_('\\p{L}*regning(?:en|er)?|faktura\\p{L}*|bills?|invoices?|rent|husleje\\p{L}*|\\p{L}*abonnement\\p{L}*|subscription|\\p{L}*medlemskab\\p{L}*|membership|\\p{L}*forsikring\\p{L}*|insurance|\\p{L}*skat|tax(?:es)?|kontingent|el|electricity|gas|water|vand|varme|internet|wifi|phone|telefon|mobil|bøde\\p{L}*|fine|fees?|gebyr|parking|parkering|mortgage|boliglån|bank\\p{L}*|kreditkort|credit card|inkasso|rykker|deposit|depositum');
// { amount, name }, for what I pay to a person, or null. Not for what clears by itself or is taken by itself: a mission from an
// email, a monthly payment or a step of a heist, nor for a store that I paid before.
function friendOf_(item, data) {
  if (item.friend) return item.friend;
  if (idsOf_(item).some((id) => /^(mail|pay|heist)-/.test(id)) || !PAYS.test(item.title)) return null;
  const amount = kronerIn_(item.title);
  if (!amount) return null;
  // "Pay Robin 140 kr for the tickets": what it was for says nothing about who gets it
  const who = item.title.replace(/\s(?:for|til (?!\p{Lu}))\s?.*$/u, (rest) => (/\d/.test(rest) ? rest : ''));
  if (NOT_A_FRIEND.test(who) || COLLECTOR.test(who) || SUBSCRIPTION.test(who)) return null;
  const [, name] = who.replace(PAYS, '').match(new RegExp(`(?<!\\p{L})(${NAME})`, 'u')) || [];
  const isPerson = name && !/^(?:KR|DKK|MobilePay|Revolut|PayPal)(?!\p{L})/u.test(name);
  if (!isPerson && !PAYS_BACK.test(who) && !FAMILY_WORD.test(who)) return null;
  const stores = (data.costs || []).map((cost) => cost.name).concat((data.money || []).filter((m) => m.kind === 'buy').map((m) => m.name));
  if (isPerson && stores.some((store) => sameStore_(store, name))) return null;
  return { amount, name: isPerson ? clean_(name, 40) : '' };
}

/* ---------- Money I'm waiting for ---------- */

const SUM_KR = `(?:(?:kr\\.?|dkk)\\s*)?${NUMBER_}(?:\\s*(?:kr(?:oner)?(?!\\p{L})\\.?|dkk|,-))?`;
const EXPECTS = [
  // "Check that 345 kr arrived", "Tjek om de 345 kr er kommet", "Did Robin send 345 kr?"
  { test: (t) => words_('check|tjek|see if|se om|verify|confirm|make sure|has|have|did|er|har|bekræft').test(t) && words_('arrived?|arrives|land(?:ed|s)?|received?|come|came|comes|(?:is|are) in|sent|send|paid|pay|transferred|kommet|modtaget|landet|indgået|gået ind|sendt|overført|betalt').test(t)
    && !/(?<!\p{L})(?:I|jeg)(?:['’]ve)?(?: have| har)? (?:paid|sent|send|pay|transferred|betalte?|har betalt|sendte?|overførte?)(?!\p{L})/iu.test(t) && !words_('har jeg|did I|have I').test(t) },
  { test: (t) => /^\P{L}*(?:expect|expecting|wait(?:ing)? for|forvent(?:er)?|vent(?:er)? på)(?!\p{L})/iu.test(t) },
  // "Get 345 kr from Robin", "Få 345 kr af Robin", "Get my 345 kr back"
  { test: (t) => new RegExp(`^\\P{L}*(?:get|receive|collect|få|modtag|hent|kræv|opkræv)\\s+(?:(?:the|my|de|mine)\\s+|\\p{L}+['’]s\\s+)?${SUM_KR}\\s.*(?<!\\p{L})(?:from|back|fra|af|hos|tilbage)(?!\\p{L})`, 'iu').test(t) },
  // "Ask Robin for 345 kr", "Get Robin to pay back 345 kr"
  { test: (t) => /^\P{L}*(?:get|ask|remind|få|bed|spørg|mind|ryk)\s+\p{L}+.*(?<!\p{L})(?:for|to (?:pay|send|transfer)|om|til at (?:betale|sende|overføre))(?!\p{L})/iu.test(t) },
  { test: (t) => /(?<!\p{L})(?:owes? me|skylder mig)(?!\p{L})/iu.test(t) },
];
const AT_ATM = words_('atm|cash machine|hæveautomat\\p{L}*|automaten');
const isExpected_ = (item) => ['reminder', 'made'].includes(item.source) && !AT_ATM.test(item.title) && EXPECTS.some((rule) => rule.test(item.title));

// A reminder about money that has to come in is finished when exactly that amount comes in, from MobilePay or entered by hand.
// One amount finishes one reminder, never one that I made after the day it came. When more than one fits, the one with the friend's name does, or else none.
// `mission` on the entry says which, also after an undo, so the same money never finishes anything twice. Returns the title.
function finishArrived_() {
  const props = PropertiesService.getScriptProperties();
  const oldest = Date.now() - ARRIVED_DAYS * 86400000;
  const isWaiting = (m) => m.kind === 'got' && !m.undone && !m.mission && Date.parse(m.at) > oldest;
  if (!moneyFrom_(props.getProperties()).some(isWaiting)) return null;
  const lock = LockService.getUserLock();
  const isLocked = lock.tryLock(10000);
  let title = null;
  try {
    const all = props.getProperties();
    const today = today_();
    let open = openItems_(all).filter(isExpected_);
    moneyFrom_(all).filter(isWaiting).forEach((m) => {
      const on = day_(new Date(m.at));
      const fits = open.filter((item) => kronerIn_(item.title) === m.amount && (!item.created || item.created <= on));
      const named = fits.length > 1 && m.name ? fits.filter((item) => item.title.toLowerCase().includes(m.name.toLowerCase().split(' ')[0])) : fits;
      if (named.length !== 1) return;
      const [item] = named;
      const kind = isPaymentItem_(item) ? (isOverdue_(item, on) ? ' paylate' : ' pay') : '';
      // The reminders that were merged into it are finished too, like in the app
      idsOf_(item).filter((id) => id === item.id || id.startsWith('reminder-')).forEach((id) => props.setProperty(DONE + id, `${m.at} 0${id === item.id ? kind : ''}`));
      putMoney_(m.id, Object.assign(m, { mission: item.id }));
      open = open.filter((other) => other !== item);
      title = item.title;
    });
  } finally {
    if (isLocked) lock.releaseLock();
  }
  return title;
}

/* ========== Invites ========== */

// A plan from a message is an invite: a job offer that I accept or decline in the app, because iOS only sees
// what comes in, never whether I said yes. Errands, payments and replies from messages stay missions, and
// so do plans from emails, the calendar and reminders.
//   new    not decided yet. The app shows it when I open it, and as a "?" on the map
//   in     it's a normal plans mission, with the same id, and Respect when it's done
//   maybe  an invite still, asked again the next day at 10:00
//   pass   gone for good
// One property per invite that I decided about, "invite:chat-..." with "maybe 2026-12-14T09:00:00.000Z", like
// the finished missions. An invite that is still new or maybe after its day, or 7 days after it came without
// one, is over (isExpired_), and nothing is lost.
const OFFER = 'invite:';
const INVITE_STATUSES = ['new', 'in', 'maybe', 'pass'];

function invitesFrom_(all) {
  return Object.fromEntries(Object.keys(all).filter((k) => k.startsWith(OFFER)).map((k) => {
    const [status, at] = String(all[k]).split(' ');
    return [k.slice(OFFER.length), { status, at }];
  }));
}
const statusOf_ = (item, invites) => (invites && invites[item.id] && invites[item.id].status) || 'new';

// The chat items as they count: an invite I'm in on is a plan like any other, and the rest of them aren't
// missions at all.
function chatItems_(data) {
  return ((data.chat && data.chat.items) || [])
    .filter((item) => item.kind !== 'invite' || statusOf_(item, data.invites) === 'in')
    .map((item) => (item.kind === 'invite' ? Object.assign({}, item, { kind: 'plan' }) : item));
}

// What the app shows as job offers: the ones still to decide, with when a maybe comes back.
function buildInvites_(data, today) {
  return ((data.chat && data.chat.items) || [])
    .filter((item) => item.kind === 'invite' && !isExpired_(item, today) && ['new', 'maybe'].includes(statusOf_(item, data.invites)))
    .map((item) => {
      const decided = data.invites[item.id];
      const status = statusOf_(item, data.invites);
      return {
        id: item.id,
        title: item.title,
        from: item.from,
        app: item.app || null,
        via: item.via || null,
        date: item.date || null,
        time: item.time || null,
        place: item.place || null,
        address: item.address || null,
        lat: item.lat || null,
        lng: item.lng || null,
        area: item.area || null,
        cost: item.cost || null,
        amount: item.amount || null,
        tip: item.tip || null,
        at: item.at,
        received: item.received,
        status,
        askAt: status === 'maybe' ? maybeAgain_(decided.at) : null,
      };
    });
}

// The day after I said maybe, at 10:00 in Copenhagen
const maybeAgain_ = (at) => new Date(momentOf_(addDays_(day_(new Date(at)), 1), MAYBE_AGAIN)).toISOString();

// From the app: &invite=chat-1a2b.in.1765700000,chat-3c4d.maybe. The time is when I decided, in seconds; one
// that is far from now is now. "new" takes a decision back, for Undo. Only for invites the script has.
function saveInvites_(text) {
  const asked = String(text || '').split(',').slice(0, INVITES_AT_ONCE)
    .map((part) => part.match(/^(chat-[\w-]{1,60})\.(new|in|maybe|pass)(?:\.(\d{10}))?$/)).filter(Boolean);
  if (!asked.length) return;
  const known = new Set((load_('chat', { items: [] }).items || []).filter((item) => item.kind === 'invite').map((item) => item.id));
  const props = PropertiesService.getScriptProperties();
  const now = Date.now();
  asked.filter(([, id]) => known.has(id)).forEach(([, id, status, seconds]) => {
    if (status === 'new') { props.deleteProperty(OFFER + id); return; }
    const at = Number(seconds) * 1000;
    const when = at > now - 7 * 86400000 && at <= now + 600000 ? Math.min(at, now) : now;
    props.setProperty(OFFER + id, `${status} ${new Date(when).toISOString()}`);
  });
}

// Decisions about invites that are gone from "chat"
function forgetOldInvites_() {
  const props = PropertiesService.getScriptProperties();
  const known = new Set((load_('chat', { items: [] }).items || []).map((item) => item.id));
  props.getKeys().filter((k) => k.startsWith(OFFER) && !known.has(k.slice(OFFER.length))).forEach((k) => props.deleteProperty(k));
}

// Two messages about one plan: "Dinner at Café Noir" and "dinner friday" are one, "Drinks" and "Dinner" two.
// The same sender and day are checked before this.
const PLAN_FILLER = new Set(['a', 'an', 'the', 'at', 'with', 'and', 'for', 'to', 'in', 'on', 'of', 'my', 'your', 'our', 'some',
  'med', 'og', 'til', 'hos', 'på', 'i', 'en', 'et', 'den', 'det', 'chez', 'avec', 'et', 'le', 'la', 'les', 'un', 'une', 'des', 'du', 'de', 'au', 'aux', 's']);
function isSimilarPlan_(a, b) {
  const words = (text) => [...new Set(storeWords_(text).filter((w) => !PLAN_FILLER.has(w)))];
  const [x, y] = [words(a), words(b)];
  if (!x.length || !y.length) return x.join() === y.join();
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.filter((w) => long.includes(w)).length * 2 >= short.length;
}

// For checkSetup: "2 new, 1 maybe, 3 in, the newest at 14:05". Never the title or the sender: Google keeps logs.
function inviteSummary_(today) {
  const data = { chat: load_('chat', { items: [] }), invites: invitesFrom_(PropertiesService.getScriptProperties().getProperties()) };
  const all = (data.chat.items || []).filter((item) => item.kind === 'invite');
  if (!all.length) return 'none yet. Plans from messages come here, see SETUP.md';
  const open = all.filter((item) => !isExpired_(item, today));
  const count = (status) => open.filter((item) => statusOf_(item, data.invites) === status).length;
  const newest = all.map((item) => item.at).sort().pop();
  return `${count('new')} new, ${count('maybe')} maybe, ${count('in')} in, the newest at ${clockOf_(newest, today)}`;
}

/* ========== Missions I made on the map ========== */

// A place I searched, with a title and a day: { title, date, time, name, address, area, lat, lng, category, created }, one
// property each: "made:made-1a2b3c4d". The app knows where it is, so nothing is looked up. It's a chore like a reminder: it
// stays until I finish or drop it, and it can be the boss. Never log any of it.
const MADE = 'made:';
const MADE_KEEP = 100;     // at a time
const MADE_DAYS_AFTER = 7; // kept after it's finished, for Undo
// What kind of place it is only decides when the title says nothing. Nothing that goes away by itself, like a meal.
const MADE_CATEGORIES = ['barber', 'health', 'clothes', 'groceries', 'parcel', 'gym', 'laundry', 'bike'];

function madeFrom_(all) {
  return Object.keys(all).filter((k) => k.startsWith(MADE)).map((k) => {
    try { return Object.assign({ id: k.slice(MADE.length) }, JSON.parse(all[k])); } catch (error) { return null; }
  }).filter(Boolean).sort((a, b) => (a.created < b.created ? -1 : 1));
}

// The app sends it until it's in the answer, so it can come twice.
function saveMade_(text, today) {
  let sent;
  try { sent = JSON.parse(text); } catch (error) { return; }
  const { id, title, date, time, name, address, area, lat, lng, category } = sent || {};
  const isSpot = [[lat, 90], [lng, 180]].every(([n, most]) => typeof n === 'number' && Math.abs(n) <= most);
  if (typeof id !== 'string' || !/^made-[a-z0-9]{4,16}$/.test(id) || !clean_(title) || !isSpot || !isDay_(date)) return;
  if (date < addDays_(today, -60) || date > addDays_(today, 400)) return; // it can have waited offline
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty(MADE + id) || madeFrom_(props.getProperties()).length >= MADE_KEEP) return;
  const isTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  props.setProperty(MADE + id, stored_({
    title: clean_(title, 70), date, time: isTime ? time : undefined, name: clean_(name, 80), address: clean_(address, 120), area: clean_(area, 60),
    lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5, category: MADE_CATEGORIES.includes(category) ? category : undefined, created: today,
  }));
}

function madeItems_(data) {
  return (data.made || []).map((made) => {
    const byTitle = BRAIN.reminder(made.title, '');
    const item = describe_({ title: made.title }, byTitle === 'other' ? made.category || 'other' : byTitle);
    return Object.assign(item, {
      id: made.id, kind: 'todo', source: 'made', created: made.created, date: made.date, time: made.time || null, travel: null,
      place: [made.name, made.address].filter(Boolean).join(', ') || null, address: null, lat: made.lat, lng: made.lng, area: made.area || null,
    });
  });
}

// Finished or dropped a week ago
function forgetOldMade_(today) {
  const props = PropertiesService.getScriptProperties();
  const all = props.getProperties();
  madeFrom_(all).filter(({ id }) => all[DONE + id] && day_(new Date(readDone_(all[DONE + id]).at)) < addDays_(today, -MADE_DAYS_AFTER))
    .forEach(({ id }) => props.deleteProperty(MADE + id));
}

/* ========== Items to missions ========== */

// An "item" is an errand from any source, before it becomes a mission:
// { id, kind, source, category, title, date, time, place, address, cost, tip, bonus }
// A known place also has { lat, lng, area }, and something with a plane, a train or a bus has
// `travel`, see travelOf_.
// kind is "todo" for a reminder or a mission I made on the map, "prep" for a heist's prep step, or a key of FAMILY. place is the text to show; address
// is the part of it that the app looks up for the map. Items from emails also have
// { thread, org, at, received, value, code, moved }.

function buildMissions_(data, today) {
  const isDropped = (id) => Boolean(data.done && data.done.has(id) && data.done.get(id).dropped);
  return currentItems_(data, today)
    .filter((item) => isForToday_(item, today) && !isDropped(item.id))
    .map((item) => missionFromItem_(item, today, data))
    .concat(clockIn_(data, today));
}

// What's coming this week, with the same fields. The app greys these out, and only shows the first
// one of each `series`. It gets all of them, so it also knows the next one after a day offline.
function buildUpcoming_(data, today) {
  return currentItems_(data, today)
    .filter((item) => !isForToday_(item, today) && item.date <= addDays_(today, UPCOMING_DAYS))
    .map((item) => missionFromItem_(item, today, data));
}

// What repeats, such as a daily gym slot: the same title at the same place. Shortcuts doesn't tell
// whether something repeats. null for what can't.
function series_(item) {
  if (!['calendar', 'reminder'].includes(item.source) || (item.travel && item.travel.departs)) return null;
  return hash_([item.title, item.category, item.address || item.place || ''].join('|').toLowerCase());
}
const moment_ = (item) => `${item.date} ${item.time || '99:99'}`;
function nextInSeries_(item, all, today) {
  const series = series_(item);
  return all.filter((other) => series && series_(other) === series && !isForToday_(other, today))
    .reduce((first, other) => (moment_(other) < moment_(first) ? other : first), item);
}

// Everything that isn't over, without doubles.
function currentItems_(data, today) {
  const job = jobOf_(data);
  const items = [
    ...costItems_(data, today), // first, so one that is also a reminder keeps this id
    ...heistItems_(data),
    ...sharkItems_(data, today),
    ...madeItems_(data),
    ...data.shortcut.events.map((event) => itemFromEvent_(event, job)),
    ...data.shortcut.reminders.map(itemFromReminder_),
    ...(data.mail.items || []).filter((item) => !isSharkMail_(item, data)),
    ...chatItems_(data), // from WhatsApp and other messages, and the invites I'm in on
  ].filter((item) => item && !isExpired_(item, today));
  return merge_(items);
}

const emailMissions_ = (items, today) => merge_(items.filter((item) => !isExpired_(item, today)));

// Missions begin on their day, or a few days before when they can be paid early. A parcel that
// is ready can be picked up right away; its date is the last day. null: right away.
function activeFrom_(item) {
  if (!item.date || item.kind === 'parcel') return null;
  if (leavesTheDayBefore_(item)) return addDays_(item.date, -1);
  return addDays_(item.date, -(SHOW_DAYS_BEFORE[item.kind] || EARLY_CATEGORIES[item.category] || 0));
}
const isForToday_ = (item, today) => (activeFrom_(item) || today) <= today;

// For a flight at 01:30 I leave home in the evening. The app knows how far the airport is and
// works out the time (leaveBy in js/missions.js); this is only about which day it is.
const leavesTheDayBefore_ = (item) => Boolean(item.travel && item.travel.departs && item.travel.mode === 'flight' && item.time)
  && minutes_(item.time) < 160;

function isExpired_(item, today) {
  // A meal I skipped is nobody's business: no star, and gone the next day.
  if (item.kind === 'todo') return item.category === 'meal' && Boolean(item.date) && item.date < today;
  if (item.kind === 'prep' || item.kind === 'shark') return false; // it goes with its heist, or when it's paid
  if (item.kind === 'debt') return addDays_(item.received, DEBT_DAYS) < today;
  if (!item.date) return addDays_(item.received, FADE_DAYS) <= today;
  return addDays_(item.date, { bill: BILL_DAYS_AFTER, payment: FADE_DAYS }[item.kind] || 0) < today;
}

// Only chores can be overdue: reminders, and bills, debts and failed payments that should have been paid.
// An appointment whose time has passed is not.
function isOverdue_(item, today) {
  return ['todo', 'prep', 'bill', 'debt', 'payment', 'shark'].includes(item.kind) && Boolean(item.date) && item.date < today;
}

// Reminders never go away by themselves, so the old ones get a chapter of their own.
const isCold_ = (item, today) => ['todo', 'prep'].includes(item.kind) && Boolean(item.date) && item.date < addDays_(today, -COLD_DAYS);

function missionFromItem_(item, today, data) {
  const overdue = isOverdue_(item, today);
  const cold = isCold_(item, today);
  return {
    id: item.id,
    aliases: item.aliases || [],
    title: item.title,
    category: item.category,
    chapter: cold ? 'cold' : overdue ? 'heat' : chapter_(item.time),
    time: item.time || null,
    place: item.place || null,
    address: item.address || null, // the app finds the area and the spot on the map
    lat: item.lat || null, // except for the known places
    lng: item.lng || null,
    area: item.area || null,
    travel: item.travel || null,
    cost: item.cost || (FREE.includes(item.category) ? 'Free' : null),
    tip: item.tip || TIPS[item.category] || null,
    reward: null, // the app uses the category's reward, plus the bonus
    bonus: item.bonus || 0,
    overdue,
    cold,
    dueDate: item.date || null,
    activeFrom: activeFrom_(item), // until then, it's upcoming
    payment: isPaymentItem_(item), // finishing it raises Respect
    amount: item.amount || null, // in kroner, for the boss: the bigger one wins a tie
    since: item.received || item.created || null, // when I got it, for how long I've avoided it
    series: series_(item),
    source: item.source,
    via: item.via || null, // "WhatsApp · Robin", the only source the card shows
    heist: item.heistName || null, // the heist it prepares
    shark: item.shark || null, // { id, kind: "inst" or "hit", month, payday, amount, fee } of a loan shark
    friend: item.shark ? null : friendOf_(item, data || {}), // { amount, name } when it's about paying a person: finishing it asks about my cash
  };
}

function chapter_(time) {
  if (!time) return 'anytime';
  return time < '12:00' ? 'morning' : time < '17:00' ? 'afternoon' : 'evening';
}

// The same errand can be in the calendar and in one or more emails. The first one
// stays (the calendar comes first) and takes over what it is missing. The other ids
// become aliases, so a finished mission stays finished whichever one the app knew.
function merge_(items) {
  const merged = [];
  items.forEach((item) => {
    const i = merged.findIndex((other) => isSame_(other, item));
    if (i < 0) { merged.push(Object.assign({}, item, { aliases: (item.also || []).slice() })); return; }
    const twin = merged[i];
    const aliases = twin.aliases.concat(item.id, item.also || []);
    // Between two emails about money, the newer one knows the amount and the deadline.
    if (isSameMoney_(twin, item)) {
      // Of one failed payment, the shortest name stays
      const short = isSameFailure_(twin, item) && [twin, item].sort((a, b) => storeOf_(a).length - storeOf_(b).length)[0];
      merged[i] = Object.assign(updated_(twin, item), { aliases }, short && { store: storeOf_(short), title: short.title });
      return;
    }
    twin.aliases = aliases;
    if (!twin.address) ['address', 'lat', 'lng', 'area'].forEach((f) => { twin[f] = item[f]; }); // these belong together
    ['time', 'place', 'cost', 'tip', 'code'].forEach((f) => { if (!twin[f]) twin[f] = item[f]; });
    // "Meeting" in the calendar says less than the email from the pension fund.
    if (item.category === 'appointment' && twin.kind === 'appointment' && LOOSE.includes(twin.category)) twin.category = 'appointment';
    // The email knows the flight number, and the calendar often doesn't.
    if (twin.travel && item.travel) {
      twin.travel = Object.assign({}, twin.travel);
      Object.keys(item.travel).forEach((f) => { if (!twin.travel[f]) twin.travel[f] = item.travel[f]; });
    }
  });
  return merged;
}

const LOOSE = ['other', 'appointment', 'work']; // these can be two words for one meeting
function isSame_(a, b) {
  if (a.id === b.id || isSameMoney_(a, b)) return true;
  const bothMail = a.source === 'email' && b.source === 'email';
  if (a.source === b.source && !bothMail) return false;
  if (a.kind === 'parcel' && b.kind === 'parcel') {
    if (a.org !== b.org) return false;
    return a.code && b.code ? a.code === b.code : Boolean(a.place) && a.place === b.place;
  }
  if (a.date !== b.date || !a.date) return false;
  if (a.travel && b.travel && a.travel.departs && b.travel.departs) {
    if (a.travel.mode !== b.travel.mode) return false;
    if (a.travel.number && b.travel.number) return a.travel.number === b.travel.number;
    return !a.time || !b.time || Math.abs(minutes_(a.time) - minutes_(b.time)) <= 15;
  }
  if (a.title.toLowerCase() === b.title.toLowerCase() && a.time === b.time) return true;
  const isVisit = (x) => x.kind === 'appointment' || x.kind === 'plan';
  const isLoose = !bothMail && !a.isMyJob && !b.isMyJob && [a, b].every((x) => LOOSE.includes(x.category));
  if (!isVisit(a) || !isVisit(b) || (a.category !== b.category && !isLoose)) return false;
  if (!a.time || !b.time) return a.category === 'plans' && !bothMail; // "Julefrokost" in the calendar
  return Math.abs(minutes_(a.time) - minutes_(b.time)) <= 15;
}

// Emails from one company about the same money: a bill and its reminders, with or
// without a fee on top, or the same failed payment or renewal again.
function isSameMoney_(a, b) {
  if (isSameFailure_(a, b)) return true;
  // Two amounts within a day are two payments
  if (isFailure_(a) && isFailure_(b) && isClose_(a, b) && a.cost && b.cost && !isSamePrice_(readAmount_(a.cost), readAmount_(b.cost))) return false;
  if (!a.org || a.org !== b.org) return false;
  const kinds = [a.kind, b.kind];
  if (kinds.every((k) => k === 'renewal' || k === 'payment')) return a.kind === b.kind && a.title.split(' before ')[0] === b.title.split(' before ')[0];
  if (!kinds.every((k) => k === 'bill' || k === 'debt' || k === 'payment')) return false;
  if (kinds.every((k) => k === 'bill')) return a.value === b.value && a.date === b.date;
  if (!kinds.includes('debt')) return false;
  const [debt, other] = a.kind === 'debt' ? [a, b] : [b, a];
  if (!debt.value || !other.value) return true;
  const extra = other.kind === 'debt' ? Math.abs(debt.value - other.value) : debt.value - other.value;
  return extra >= 0 && extra <= 400; // reminder fees are 100 kr each, 3 at most, plus 100 for collection
}

/* ========== Reminders and calendar events ========== */

// Shortcuts has no ids for reminders and events, so these come from the content.
// The date is part of it: next week's "Laundry" is a new mission.
function itemFromReminder_(r) {
  if (/^(true|yes|ja|1)$/i.test(r.completed || '')) return null;
  const due = parseWhen_(r.due);
  const category = BRAIN.reminder(clean_(r.title), `${String(r.notes || '')}\n${String(r.location || '')}`);
  return Object.assign(describe_(r, category), {
    id: `reminder-${hash_([r.title, due.date || r.created || ''].join('|'))}`,
    kind: 'todo',
    source: 'reminder',
    created: parseWhen_(r.created).date || null,
    date: due.date,
    time: due.time === '00:00' ? null : due.time, // midnight means "no time set"
  });
}

// `job` is from jobOf_. `about` gets a `why`, for explainSync.
function itemFromEvent_(event, job, about) {
  const start = parseWhen_(event.start);
  if (!start.date || tripFromEvent_(event) || dayOffFromEvent_(event)) return null;
  const end = parseWhen_(event.end);
  const allDay = isAllDay_(event);
  const time = allDay ? null : start.time;
  const length = time && end.time && end.date === start.date ? minutes_(end.time) - minutes_(time) : 0;
  const isMyJob = isMyJob_(event, job);
  const isWorkTime = Boolean(time) && isWorkday_(start.date) && time >= WORK.from && time < WORK.to;
  const category = BRAIN.event(clean_(event.title), String(event.notes || ''), String(event.location || ''), Object.assign(about || {}, { isMyJob, isWorkTime }));
  return Object.assign(describe_(event, category), {
    id: `event-${hash_([event.title, start.date, time || ''].join('|'))}`,
    kind: 'appointment',
    source: 'calendar',
    date: start.date,
    time,
    bonus: Math.max(0, Math.min(200, Math.floor((length - 60) / 30) * 50)), // long ones pay more
  }, isMyJob ? { isMyJob } : {});
}

// How to recognise my own job: { words, invites }. The words are from the settings: my employer, my
// work email's domain and the street of my office. The invites are the subjects of emails from that
// domain, as hashes, because the title of an invitation says nothing about who sent it.
function jobOf_(data) {
  const { job, office } = data.mine || {};
  const street = clean_(office).split(',')[0];
  const words = String(job || '').split(/[,;]/).map((w) => w.trim().replace(/^.*@/, '')).concat(/\p{L}.*\d/u.test(street) ? street : '').filter((w) => w.length > 1);
  return { words: words.length ? wholeWords_(words) : null, invites: ((data.mail || {}).invites || []).map((i) => i.title) };
}
function isMyJob_(event, job) {
  if (!job) return false;
  const text = [event.title, event.location, event.notes, event.organizer, event.calendar].filter(Boolean).join('\n');
  return Boolean(job.words && job.words.test(text)) || job.invites.includes(hash_(clean_(event.title).toLowerCase()));
}
// "Updated invitation: Team sync @ Mon 14 Dec 2026 10:00 (CET) (me@example.com)" is "team sync"
const inviteTitle_ = (subject) => clean_(subject)
  .replace(/^((re|sv|fwd?|vs|(updated |opdateret )?invitation|accepted|declined|accepteret|afvist)( [^:]{0,20})?:\s*)+/i, '').replace(/\s+@ .*$/, '').toLowerCase();

function isAllDay_(event) {
  const [start, end] = [parseWhen_(event.start), parseWhen_(event.end)];
  return /^(true|yes|ja|1)$/i.test(event.allDay || '') || (start.time === '00:00' && (!end.time || end.time === '00:00'));
}

// Reminders go through the email rules too, but with less to prove: I wrote them down
// myself, so there is something to do. The title counts first. The notes only decide when the
// title says nothing, or when they turn a payment into a debt.
function reminderCategory_(title, notes) {
  const first = categoryOfNote_(title);
  if (isMeal_(title, first)) return 'meal';
  if (OUTSIDE.test(title) && (first === 'work' || (first === 'other' && MEETING.test(title)))) return 'appointment';
  if (first !== 'other' && first !== 'bill') return first;
  const more = categoryOfNote_(notes);
  return first === 'other' || more === 'debt' ? more : first;
}

// The same for the calendar. Its notes are often an invitation that somebody else wrote, so they
// come last.
function eventCategory_(title, notes, location, about) {
  const told = about || {};
  const say = (category, why) => { told.why = why; return category; };
  const isOnline = ONLINE.test(location);
  // "Dinner" at a restaurant is a plan.
  if ((!location || VAGUE.test(location)) && isMeal_(title, categoryOfNote_(title))) return say('meal', 'eating, with nobody else in the title');
  const ownNotes = notes.replace(/https?:\/\/\S+/g, ' ');
  const tries = [
    [() => categoryOfNote_(title), 'a word in the title'],
    [() => (isOnline ? 'other' : categoryFromRules_(location, CATEGORY_RULES.concat(NOTE_RULES))), 'a word in the location'],
    [() => categoryOfNote_(ownNotes), 'a word in the notes'],
    [() => (isOnline ? 'work' : WITH_SOMEONE.test(title) ? 'plans' : 'other'), isOnline ? 'it is online' : 'it is with somebody'], // "Walk with Robin"
  ];
  let found = 'other';
  let why = 'no word the script knows';
  for (const [next, reason] of tries) {
    found = next();
    if (found !== 'other') { why = reason; break; }
  }
  // Only my own job is work. A meeting with the bank isn't, and "Bank" alone isn't a bill.
  const isWeakBill = found === 'bill' && categoryFromRules_(title) !== 'bill' && !BILL_WORD.test(title);
  if (found !== 'work' && found !== 'other' && !(isWeakBill && OUTSIDE.test(title))) return say(found, why);
  if (told.isMyJob) return say('work', 'it has your employer, your work email or your office in it');
  if (OUTSIDE.test(`${title}\n${location}`)) return say('appointment', 'with an outside company');
  if (found !== 'work') return say(found, why);
  if (OWN_WORK.test(title)) return say('work', 'a word in the title that is only for your own job');
  if (OUTSIDE.test(ownNotes.slice(0, 400))) return say('appointment', 'its notes are about an outside company');
  return told.isWorkTime ? say('work', 'a meeting during your working hours') : say('appointment', 'a meeting outside your working hours');
}

// Companies and authorities that aren't my job, whatever the meeting is called.
const OUTSIDE = /(?<!\p{L})(\p{L}*pension\p{L}*|\p{L}*bank(en)?|sparekasse\p{L}*|realkredit\p{L}*|kreditforening\p{L}*|boliglån\p{L}*|lån(et)?|mortgage|loan|\p{L}*forsikring\p{L}*|insurance|\p{L}*advokat\p{L}*|lawyers?|attorney|solicitor|notar\p{L}*|revisor\p{L}*|accountant|skat|skattestyrelsen|tax(es)?|\p{L}*kommune[nrs]?|borgerservice|jobcenter\p{L}*|a-?kasse\p{L}*|fagforening\p{L}*|trade union|\p{L}*mægler\p{L}*|real estate|realtor|estate agent|landlord|udlejer\p{L}*|boligselskab\p{L}*|boligforening\p{L}*|fremvisning\p{L}*|apartment viewing|flat viewing|ambassade\p{L}*|embassy|immigration|politi(et)?|police|dyrlæge\p{L}*|vet|financial advis[eo]r|jobsamtale\p{L}*|job interview|recruiter)(?!\p{L})/iu;
// What only colleagues have together. "Meeting" alone can be with anybody.
const OWN_WORK = /(?<!\p{L})(stand-?up|sync|1[:-]1|sprint\p{L}*|retro(spective)?|all[ -]hands|town ?hall|team ?(meeting|møde)\p{L}*|afdelingsmøde\p{L}*|personalemøde\p{L}*|medarbejder\p{L}*|kolleg\p{L}*|colleagues?|onboarding|kontor(et)?|office|arbejde|work)(?!\p{L})/iu;
const MEETING = /(?<!\p{L})(\p{L}*møde[tr]?|meetings?|\p{L}*samtale\p{L}*|calls?|ring(e)?|opkald|konsultation\p{L}*|consultation|\p{L}*rådgivning\p{L}*|appointment|aftale)(?!\p{L})/iu;
// In a newsletter, "meeting" says nothing. "Your meeting" does.
const YOUR_MEETING = /(?<!\p{L})(dit|din|your|vores|our|jeres)\s+(\p{L}+\s+){0,2}(\p{L}*møde[tr]?|meeting|\p{L}*samtale|call|opkald|konsultation|consultation|\p{L}*rådgivning|appointment|aftale|tid)(?!\p{L})/iu;

// "Lunch" and "Cook dinner" are meals. "Lunch with Robin", "Team lunch" and "Book dinner" aren't.
const COOK = /^\P{L}*(cook(ing)?|tilbered|lav(e)? (mad|middag|aftensmad|frokost|morgenmad)|madlavning|meal ?prep|eat|spis(e)?)(?!\p{L})/iu;
const MEAL_WORD = /(?<!\p{L})(frokost|madpakke|aftensmad|morgenmad|middag(smad)?|måltid|lunch|dinner|breakfast|supper|meal)(?!\p{L})/iu;
const MEAL_WITH = /(?<!\p{L})(with|med|hos|for|til|team|work|firma\p{L}*|family|familie\p{L}*|birthday|fødselsdag\p{L}*|christmas|date|party|fest|afdeling\p{L}*)(?!\p{L})|[@:|→]| [-–] /iu; // "Copenhagen - Dinner"
const MEAL_AT = /(?<!\p{L})([Aa]t|[Pp]å|[Ii]n?|[Ff]rokost|[Mm]iddag|[Ll]unch|[Dd]inner|[Bb]reakfast|[Mm]orgenmad) \p{Lu}/u; // "Lunch at Noma", "Dinner Robin"
const MEAL_CHORE = /^\P{L}*(book|bestil|reserv\p{L}*|buy|køb|get|hent|pick up|order|plan\p{L}*|find|invit\p{L}*|ask|spørg|pay|betal)(?!\p{L})/iu;
function isMeal_(title, category) {
  if (!['plans', 'other'].includes(category) || WITH_SOMEONE.test(title)) return false;
  return COOK.test(title) || (MEAL_WORD.test(title) && !MEAL_WITH.test(title) && !MEAL_AT.test(title) && !MEAL_CHORE.test(title));
}

const VAGUE = /^(hjem|hjemme|home|work|arbejde|kontor|kontoret|office|the office)$/i;
const ONLINE = /https?:|\b(zoom|teams|google meet|online)\b/i;

// Companies that collect debts in Denmark. In a reminder, their name says enough.
const COLLECTOR = /(?<!\p{L})(intrum|lowell|collectia|sergel|kredinor|lindorff|gældsstyrelsen)(?!\p{L})/iu;
const NOTE_SUBSCRIPTION = /(?<!\p{L})(opsig\p{L}*|trial|unsubscribe|(update|opdat[eé]r) (my |mit )?(card|kort|betalingskort))(?!\p{L})/iu;
const NOTE_PARCEL = /(?<!\p{L})(hent|afhent|send|aflever|returner|pick ?up|collect|return|drop off)\p{L}*(?!\p{L})[^.\n]{0,30}(?<!\p{L})(pakken?|pakker|parcels?|packages?|ordren?|orders?)(?!\p{L})/iu;
const WITH_SOMEONE = /(?<!\p{L})(med|with)\s+\p{Lu}/u;

function categoryOfNote_(text) {
  const isMoney = DEBT_MONEY.test(text) || BILL_WORD.test(text);
  if (COLLECTOR.test(text) || says_(DEBT, text, SMALL_PRINT) || (isMoney && says_(DEBT_MAYBE, text, SMALL_PRINT))) return 'debt';
  if (says_(FAILED, text, ONLY_IF)) return BIKE.test(text) ? 'bike' : 'subscription';
  if (ENDS.test(text) || RENEWS.test(text) || (PRICE_UP.test(text) && SUBSCRIPTION.test(text)) || NOTE_SUBSCRIPTION.test(text)) return 'subscription';
  if (PARCEL_READY.test(text) || NOTE_PARCEL.test(text)) return 'parcel';
  const byWord = BRAIN.category(text);
  // "Pay before the 1st, to avoid debt collection" is still only a bill.
  const isSure = byWord !== 'debt' || text.split(/[.!?\n]+/).some((part) => !SMALL_PRINT.test(part) && BRAIN.category(part) === 'debt');
  if (byWord !== 'other') return isSure ? byWord : 'bill';
  if (BILL_WORD.test(text) || BILL_DUE.test(text)) return 'bill';
  if (BIKE.test(text)) return 'bike';
  // "Coffee with Alex" is a plan, "buy coffee" isn't.
  return MEET.test(text) || (WITH_SOMEONE.test(text) && PLANS.some(([, words]) => words.test(text))) ? 'plans' : categoryFromRules_(text, NOTE_RULES);
}

function describe_(entry, known) {
  const title = clean_(entry.title, 70);
  const notes = clean_(entry.notes, 300);
  const location = clean_(String(entry.location || '').replace(/\s*\n\s*/g, ', '), 120).replace(/,\s*(Danmark|Denmark)$/i, '');
  const online = ONLINE.test(location);
  const address = findAddress_(location) || findAddress_(`${title}\n${notes}`);
  const vague = VAGUE.test(location);
  const firstNote = String(entry.notes || '').split('\n').map((l) => clean_(l, 140)).find((l) => l && !/https?:|[_=-]{4,}/.test(l));
  const isOwed = known === 'debt' || known === 'bill'; // an exact amount, not a guess at the price
  const cost = isOwed ? findBillAmount_(`${title}\n${notes}`) : findPrice_(`${title}\n${notes}`);
  const item = {
    category: known,
    title: sentence_(title),
    place: online ? 'Online' : location || address || null,
    address: online ? null : address || (location && !vague ? location : null),
    cost: cost ? `${isOwed ? '' : '≈ '}${cost.text}` : null,
    tip: firstNote || (online ? 'Use the link in your calendar.' : null),
  };
  const station = !online && !findAddress_(location) && knownPlace_(location);
  if (station) Object.assign(item, spotOf_(station)); // "Meet Robin", at "Nørreport"
  const ride = travelOf_(title, readable_(entry.notes), online ? '' : location);
  return ride ? Object.assign(item, rideFields_(ride, item)) : item;
}

/* ========== Travel ========== */

const FLIGHT_WORD = /(?<!\p{L})(flights?|flyrejsen?|flytur(en)?|flybillet\p{L}*|flyver (til|fra|hjem)|fly (til|to|fra|from|hjem|home)|plane (to|from|home|tickets?)|boarding|airport|\p{L}*lufthavn(en)?)(?!\p{L})/iu;
const TRAIN_WORD = /(?<!\p{L})(tog(et)? (til|fra|hjem)|togrejsen?|togtur(en)?|togbillet\p{L}*|train (home|tickets?|journey|ride)|dsb|øresundstog\p{L}*|intercity|lyntog\p{L}*|night train|nattog(et)?)(?!\p{L})/iu;
const BUS_WORD = /(?<!\p{L})(bus(sen)? (til|fra|hjem)|bus (home|tickets?)|busbillet\p{L}*|flixbus|rejsebus\p{L}*)(?!\p{L})/iu;
// "Train to Malmö", but not "train to run 10 km"
const TRAIN_TO = /(?<!\p{L})[Tt]rain (to|from) \p{Lu}/u;
const BUS_TO = /(?<!\p{L})([Bb]us|[Cc]oach) (to|from) \p{Lu}/u;
// Airline codes, so that "SK 1234" says enough. With the word flight, any code will do.
const FLIGHT_NUMBER = /(?<![\p{L}\d])(SK|DY|D8|FR|RK|U2|EC|LH|KL|AF|BA|LX|OS|SN|AY|FI|WF|DX|IB|VY|TP|AZ|LO|W6|W4|TK|QR|EK|EW|LS|EI|BT|A3|DL|UA|AA|AC|PC|EY|SQ|TG) ?(\d{3,4})(?![\p{L}\d]|[.,]\d| ?kr)/u;
const ANY_FLIGHT_NUMBER = /(?<![\p{L}\d])([A-Z]{2}|[A-Z]\d|\d[A-Z]) ?(\d{2,4})(?![\p{L}\d]|[.,]\d| ?kr)/u;
// Something to do about a journey, and not the journey itself.
const TRAVEL_CHORE = /^\P{L}*(book|buy|check[ -]?ind?|tjek|pack|pak|pakke|køb|bestil|find|cancel|afbestil|aflys|print|get|order|ask|call|ring|plan|compare|pay|betal|claim|refund|change|ændr|choose|vælg|look)(?!\p{L})|(?<!\p{L})(billetter|tickets?|\p{L}+billet\p{L}*)(?!\p{L})/iu;
const MEET_THERE = /^\P{L}*(hent|pick up|collect|meet|mød|drop off|kør|aflever|say goodbye|welcome)(?!\p{L})/iu;
// Short hops are by train: "Copenhagen → Malmö"
const BY_TRAIN = /^(malm[öøo]|lund|helsingborg|helsingør|göteborg|gothenburg|roskilde|ringsted|odense|aarhus|århus|aalborg|ålborg|esbjerg|kolding|vejle|fredericia|horsens|randers|herning|næstved|køge|hillerød|hamburg)(?!\p{L})/iu;

const wholeWords_ = (words) => new RegExp(`(?<![\\p{L}\\d])(?:${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\d])`, 'iu');
const spotOf_ = (place) => ({ place: `${place.name}, ${place.address}`, address: place.address, lat: place.lat, lng: place.lng, area: place.area });

const namesOf_ = (place, isTravel) => place.aliases.concat((isTravel && place.onlyTravel) || []);

// The known place that is all of this text: "Nørreport St.", "Kastrup"
function knownPlace_(text, isTravel) {
  const plain = text.trim().replace(/[.,]$/, '').toLowerCase();
  return KNOWN_PLACES.find((p) => namesOf_(p, isTravel).includes(plain)) || null;
}
// The first one somewhere in it: "SK 1234, from Kastrup, terminal 2"
function knownPlaceIn_(text, isTravel) {
  return KNOWN_PLACES.map((p) => ({ p, at: text.search(wholeWords_(namesOf_(p, isTravel))) }))
    .filter((hit) => hit.at >= 0).sort((a, b) => a.at - b.at).map((hit) => hit.p)[0] || null;
}
// "København" is the airport for a flight, and København H for a train.
function placeFor_(text, mode) {
  const city = text.split(',')[0].trim().toLowerCase();
  return knownPlaceIn_(text, true) || KNOWN_PLACES.find((p) => p.cityFor === mode && p.city.includes(city)) || null;
}
const isCopenhagen_ = (text) => {
  const place = knownPlaceIn_(text, true);
  return /^(home|hjem)$/i.test(text) || wholeWords_(COPENHAGEN).test(text) || Boolean(place && place.name !== 'Malmö C');
};

// "Copenhagen → Rome", "CPH-FCO", "fra København til Rom", "Flight to Rome" as { from, to }
function routeIn_(text) {
  const plain = text
    .replace(/(?<!\p{L})(flights?|fly(rejse|tur)?|tog(rejse|tur)?|train|bus|coach|flixbus|trip|rejse|departure|afgang|boarding|sas|norwegian|ryanair|easyjet)(?!\p{L})[: ]*/giu, '\n')
    .replace(/\((?![A-Z]{3}\b)[^)\n]*\)/g, ' ').replace(/ *\(([A-Z]{3})\)/g, '');
  const codes = text.match(/(?<![\p{L}\d])([A-Z]{3}) ?(?:[-–—→>/]|->|to) ?([A-Z]{3})(?![\p{L}\d])/u);
  if (codes) return { from: codes[1], to: codes[2] };
  const city = "\\p{Lu}[\\p{L}.'’]*(?: \\p{Lu}[\\p{L}.'’]*){0,2}";
  const hit = plain.match(new RegExp(`(?<![\\p{L}\\d])(?:[Ff]rom |[Ff]ra )?(${city}) ?(?:->|[→➔➝➜✈–—>-]\\uFE0F?| to | til ) ?(${city})`, 'u'));
  if (hit) return { from: cityName_(hit[1]), to: cityName_(hit[2]), isRoute: true };
  const one = (words) => { const m = plain.match(new RegExp(`(?<!\\p{L})(?:${words}) (${city})`, 'u')); return m ? cityName_(m[1]) : null; };
  const home = /(?<!\p{L})(hjem|home)(?!\p{L})/iu.test(plain);
  return { from: one('[Ff]rom|[Ff]ra'), to: one('[Tt]o|[Tt]il') || (home ? 'home' : null) };
}
// "Rome Friday" and "Rome Kl" to "Rome"
function cityName_(text) {
  const extra = new RegExp(`^(?:kl\\.?|at|the|${WEEKDAYS.join('|')}|${MONTH})$`, 'iu');
  const words = text.split(' ');
  while (words.length > 1 && extra.test(words[words.length - 1])) words.pop();
  return words.join(' ').replace(/\.$/, '');
}

function flightNumber_(text, isFlight) {
  const m = text.match(FLIGHT_NUMBER) || (isFlight && text.match(ANY_FLIGHT_NUMBER));
  return m ? `${m[1]} ${m[2]}` : null;
}
const modeOf_ = (text) => (FLIGHT_WORD.test(text) ? 'flight' : TRAIN_WORD.test(text) || TRAIN_TO.test(text) ? 'train' : BUS_WORD.test(text) || BUS_TO.test(text) ? 'bus' : null);

// A flight, train or bus in a reminder, in the calendar or in an email:
// { mode, departs: true, number, to, from, spot }, where `spot` is the known place it leaves from
// and `from` what it's called. { mode } alone is something to do about one, such as "Book a
// flight". null when it's something else.
function travelOf_(title, notes, location) {
  const about = categoryOfNote_(title);
  const isFree = about === 'other' || about === 'travel';
  const inTitle = routeIn_(title);
  const word = modeOf_(title);
  const airport = KNOWN_PLACES[0];
  // Without a word like flight, the whole title has to be a route with Copenhagen or a known place in it.
  const ends = [inTitle.from, inTitle.to].filter(Boolean);
  const isRoute = isFree && ends.length === 2 && ends.some((e) => isCopenhagen_(e) || knownPlaceIn_(e));
  const guess = () => (ends.some((e) => BY_TRAIN.test(e) || (knownPlaceIn_(e) && knownPlaceIn_(e) !== airport)) ? 'train' : 'flight');
  const meeting = MEET_THERE.test(title) ? knownPlaceIn_(`${title}\n${location}`) : null;
  if (meeting) return { mode: meeting === airport ? 'flight' : 'train', spot: meeting };
  let mode = flightNumber_(title, word === 'flight') ? 'flight' : isFree ? word : null;
  if (!mode && isRoute) mode = modeOf_(notes) || guess();
  let isAtAirport = false; // "Rome", at CPH
  if (!mode && isFree) {
    isAtAirport = knownPlace_(location, true) === airport || /lufthavn|airport/i.test(location);
    const isAirport = isAtAirport || knownPlace_(title.replace(/\d{1,2}[:.]\d{2}/, ''), true) === airport || /^lufthavn|^airport$/i.test(title);
    const inNotes = flightNumber_(notes) && (FLIGHT_WORD.test(`${notes}\n${location}`) || /(?<!\p{L})CPH(?!\p{L})/u.test(notes));
    if (isAirport || inNotes) mode = 'flight';
    if (inNotes) isAtAirport = true;
  }
  if (!mode) return null;
  if (TRAVEL_CHORE.test(title) || MEET_THERE.test(title)) return { mode };

  const inNotes = routeIn_(notes);
  const isFull = inNotes.from && inNotes.to && (!inTitle.to || inNotes.to.toLowerCase() === inTitle.to.toLowerCase() || /^[A-Z]{3}$/.test(inNotes.to));
  const isCity = isAtAirport && /^\p{Lu}\p{L}+( \p{Lu}\p{L}+)?$/u.test(title) && !FLIGHT_WORD.test(title) && !knownPlace_(title, true);
  const to = inTitle.to || (isFull ? inNotes.to : null) || (isCity ? title : null);
  const ride = { mode, departs: true, number: mode === 'flight' ? flightNumber_(`${title}\n${location}\n${notes}`, true) : null, to: /^(home|CPH)$/.test(to || '') ? 'Copenhagen' : to, from: null, spot: null };
  const place = location && (!to || !location.toLowerCase().startsWith(to.toLowerCase())) ? location : null;
  // "from Kastrup" in the notes, but not "to Kastrup"
  const named = knownPlaceIn_(`${title}\n${notes}`.replace(/(?<!\p{L})(to|til|→|->) [^\n,(]*/giu, ' '), true);
  const from = inTitle.from || place || (isFull ? inNotes.from : null);
  if (from) return Object.assign(ride, { spot: placeFor_(from, mode), from });
  if (named && !(to && isCopenhagen_(to) && named.name !== 'Malmö C')) return Object.assign(ride, { spot: named });
  if (to && isCopenhagen_(to)) return ride; // on the way back, so it doesn't leave from here
  // Buses stop everywhere, except the long-distance ones.
  if (mode !== 'bus' || /flixbus/i.test(`${title} ${notes}`)) ride.spot = KNOWN_PLACES.find((p) => p.cityFor === mode && p.city === COPENHAGEN);
  return ride;
}

// What travelOf_ found, as the fields of an item.
function rideFields_(ride, item) {
  const { mode, departs, spot } = ride;
  if (!departs) {
    // "Pay for the flight" stays a bill.
    const isFree = item.category === 'other' || item.category === 'travel';
    return Object.assign(isFree ? { category: 'travel', travel: { mode } } : {}, spot && !item.address ? spotOf_(spot) : {});
  }
  const address = spot || !ride.from ? null : findAddress_(ride.from);
  return Object.assign({
    category: 'travel',
    travel: { mode, departs: true, number: ride.number, to: ride.to },
    tip: TIPS[mode],
    place: ride.from,
    address, lat: null, lng: null, area: null,
  }, spot ? spotOf_(spot) : {});
}

// A ticket, a booking or "check in now". Needs a flight number, or a route and a word like
// train in the subject, and a coming date with a time.
const TICKET = /booking|reservation|e-?ticket|itinerary|rejseplan|boarding|billet|ticket|check-?in|bekræft|confirm|your (trip|flight|journey|train|bus)|din (rejse|flyrejse|togrejse)|departure|afgang/i;
function rideFromEmail_(mail, subject, text) {
  if (mail.promo || !TICKET.test(subject) || SECURITY.test(subject)) return null;
  const isFlight = FLIGHT_WORD.test(text) || /(?<![\p{L}\d])[A-Z]{3} ?[-–—→/] ?[A-Z]{3}(?![\p{L}\d])/u.test(text);
  const number = isFlight ? flightNumber_(text, FLIGHT_WORD.test(subject)) : flightNumber_(subject);
  const lines = [subject, ...text.split('\n')];
  const route = lines.map(routeIn_).find((found) => found.from && found.to)
    || lines.filter((l) => modeOf_(l) || flightNumber_(l)).map(routeIn_).find((found) => found.to) || {};
  const mode = number ? 'flight' : modeOf_(subject);
  if (!mode || (!number && (mail.bulk || !(route.from && route.to)))) return null;
  // Not the day it was bought
  const when = findAppointment_(text.split('\n').filter((l) => !/booked|booking date|issued|purchase|bestilt|udstedt|købt|købsdato/i.test(l)).join('\n'), mail.day);
  if (CANCELLED_SUBJECT.test(subject) || says_(CANCELLED, text)) return { closes: ['visit'], category: 'travel', date: when && when.date };
  if (!when) return null;
  const spot = route.from ? placeFor_(route.from, mode) : route.to && isCopenhagen_(route.to) ? null : KNOWN_PLACES.find((p) => p.cityFor === mode && p.city === COPENHAGEN);
  const name = { flight: 'Flight', train: 'Train', bus: 'Bus' }[mode];
  return Object.assign({
    kind: 'appointment',
    title: route.to ? `${name} to ${route.to}` : number ? `${name} ${number}` : name,
    date: when.date,
    time: when.time,
    cost: null,
  }, rideFields_({ mode, departs: true, number, to: route.to, from: route.from, spot }, {}));
}

/* ========== Trips ========== */

// "In Lisbon", all day, isn't something to do. The app shows it as a strip at the top:
// { place, from, to }, or null for any other event.
const NOT_A_TRIP = /^(dag|morgen|aften|office|the office|kontoret|bed|meeting|court|school|skole|week|weekend|sommer|vinter|summer|winter|skov|nørrebro|vesterbro|østerbro|amager|frederiksberg|valby|christianshavn|nordvest|tivoli|christmas|jule?|easter|påske|bank|public|family|new year|nytår)(?!\p{L})/iu;
function daysOf_(event) {
  // The day as it was written down: abroad, the phone has another time zone.
  const day = (value) => (/^\d{4}-\d\d-\d\d(?!.*Z$)/.test(value || '') ? value.slice(0, 10) : parseWhen_(value).date);
  const from = day(event.start);
  if (!from) return null;
  const end = day(event.end) || from;
  // It ends at 23:59 on the last day, or at midnight after it.
  return { from, to: end <= from ? from : /T00:00/.test(event.end) ? addDays_(end, -1) : end };
}
function tripFromEvent_(event) {
  const range = daysOf_(event);
  if (!range) return null;
  const { from, to } = range;
  if (!isAllDay_(event) && parseWhen_(event.start).time && to === from) return null;
  const title = clean_(event.title, 70).replace(/[^\p{L}\p{N}\s.'’&,()/-]+/gu, ' ').replace(/ {2,}/g, ' ').trim();
  const place = "(\\p{Lu}[\\p{L}.'’-]*(?: (?:(?:de|la|le|del|den|der|am|og|and|&) )?\\p{Lu}[\\p{L}.'’-]*){0,3})";
  const trip = '(?:[Tt]rip|[Tt]ur|[Rr]ejse|[Ff]erie|[Hh]olidays?|[Vv]acation|[Ww]eekend|[Gg]etaway|[Ss]ommerferie|[Vv]interferie|[Ss]kiferie|[Ss]kitur|[Ss]torbyferie|[Bb]usiness trip)';
  const m = title.match(new RegExp(`^(?:[Ii]n|[Ii]|[Pp]å) ${place}(?: (?:with|med) .*)?$`, 'u'))
    || title.match(new RegExp(`^${trip} (?:to|til|in|i|på) ${place}`, 'u'))
    || title.match(new RegExp(`^${place} (?:[Tt]rip|[Tt]ur|[Rr]ejse|[Gg]etaway|[Ww]eekend)$`, 'u')) // not "Robin ferie"
    || (new RegExp(`^${trip}$`, 'u').test(title) && clean_(event.location, 60).split(/[,\n]/)[0].match(new RegExp(`^${place}`, 'u')));
  if (!m || NOT_A_TRIP.test(m[1]) || isCopenhagen_(m[1])) return null;
  return { place: m[1], from, to };
}

// The Shortcut only sends events that start today or later. So a trip that has begun is kept
// here until it's over. Before that, a trip that isn't sent any more was deleted.
function trips_(shortcut, today, all) {
  const sent = (shortcut.events || []).map(tripFromEvent_).filter(Boolean);
  const begun = (shortcut.trips || []).filter((t) => t.from < today && !sent.some((s) => s.place === t.place));
  return begun.concat(sent)
    .filter((t, i, list) => t.to >= today && list.findIndex((x) => x.place === t.place && x.from === t.from) === i)
    .filter((t) => all || t.from <= addDays_(today, UPCOMING_DAYS))
    .sort((a, b) => a.from.localeCompare(b.from));
}

/* ========== Gmail ========== */

// Emails are read per conversation, oldest first. An email can open a mission, update
// it, or settle it, so a conversation never has more than one mission at a time.
// A payment or cancellation in another conversation settles it too, see settle_.

function scanMail_() {
  const now = Date.now();
  const saved = load_('mail', {});
  const fresh = saved.rules !== RULES_VERSION;
  // Overlap with the last scan by 6 hours. Reading a conversation twice changes nothing.
  const oldest = now - MAIL_DAYS * 86400000;
  const since = fresh ? oldest : Math.max(oldest, (saved.scannedAt || 0) - 6 * 3600000);
  const clearsSince = saved.clearsSince || now;
  const inbox = readInbox_(since, fresh ? {} : saved, clearsSince);
  recordClears_(inbox.items);
  recordStepReceipts_(inbox.closers.filter((c) => c.at >= Math.max(since, clearsSince)));
  save_('mail', {
    rules: RULES_VERSION,
    clearsSince,
    scannedAt: now,
    items: inbox.items.slice(-MAX_ITEMS),
    closers: inbox.closers.slice(-MAX_ITEMS),
    invites: inbox.invites.slice(-MAX_ITEMS),
  });
  const known = new Set((saved.items || []).map((item) => item.id));
  clearPaidMail_(inbox.items.filter((item) => !known.has(item.id)));
}

// Everything the scan and explainEmails have in common:
// { items, closers, invites, threads: [{ mails, notes, item }], isCut, hidden }
// `clearsSince`: receipts from before then only settle, as before cash. See recordClears_.
function readInbox_(since, saved, clearsSince) {
  const today = today_();
  const { threads, isCut, hidden } = recentThreads_(since);
  const { words } = jobOf_({ mine: { job: PropertiesService.getScriptProperties().getProperty(PRIVATE.job) } });
  const read = threads.map((t) => Object.assign(t, readThread_(t.mails, t.id, words)));
  const isNew = new Set(read.map((t) => t.id));
  const old = (list) => (list || []).filter((x) => !isNew.has(x.thread));
  const byTime = (a, b) => a.at - b.at;
  const longAgo = Date.now() - DEBT_DAYS * 86400000;
  const closers = old(saved.closers).concat(...read.map((t) => t.closers)).filter((c) => c.at > longAgo).sort(byTime);
  const open = old(saved.items).concat(read.map((t) => t.item).filter(Boolean), ...read.map((t) => t.cleared)).sort(byTime);
  const items = settle_(open, closers)
    .filter((item) => !isExpired_(item, today) && (!item.cleared || item.cleared.at >= (clearsSince || Infinity)));
  // What my work sent me, to recognise it in the calendar. See jobOf_.
  const fromWork = [].concat(...threads.map((t) => t.mails)).filter((m) => words && words.test(addressOf_(m.from)))
    .map((m) => ({ title: hash_(inviteTitle_(m.subject)), at: m.at }));
  const invites = (words ? saved.invites || [] : []).filter((i) => i.at > longAgo && !fromWork.some((n) => n.title === i.title)).concat(fromWork)
    .filter((i, n, list) => list.findIndex((x) => x.title === i.title) === n);
  return { items, closers, invites, threads: read, isCut, hidden };
}

function recentThreads_(since) {
  const after = `after:${Math.floor(since / 1000)}`;
  const me = [Session.getEffectiveUser().getEmail(), ...GmailApp.getAliases()].map((a) => a.toLowerCase());
  const collect = (query, max, isPromo) => {
    const found = [];
    for (let start = 0; start < max; start += 50) {
      const page = GmailApp.search(query, start, Math.min(50, max - start));
      GmailApp.getMessagesForThreads(page).forEach((messages, i) => {
        const mails = messages.filter((m) => !m.isDraft()).slice(-30).map((m) => mailFrom_(m, me, isPromo))
          .filter((m) => m.at > Date.now() - THREAD_DAYS * 86400000);
        if (mails.length) found.push({ id: page[i].getId(), mails });
      });
      if (page.length < 50) return { found, isCut: false };
    }
    return { found, isCut: true };
  };
  const main = collect(`${after} -category:promotions -category:social -in:chats -in:sent -in:drafts`, MAIL_MAX_THREADS, false);
  // Gmail sometimes files a failed payment under Promotions. Only look at telling subjects.
  const promos = `${after} {category:promotions category:social}`;
  const telling = collect(`${promos} {${PROMO_SUBJECTS.map((w) => `subject:"${w}"`).join(' ')}}`, 50, true);
  const known = new Set(main.found.map((t) => t.id));
  const extra = telling.found.filter((t) => !known.has(t.id));
  return {
    threads: main.found.concat(extra),
    isCut: main.isCut,
    hidden: () => GmailApp.search(promos, 0, 500).length - extra.length,
  };
}

// Anyone can send me an email, also one that is made to keep the rules busy until Google stops the
// scan. So nothing gets in at full length. Of a long sender, the address at the end has to stay.
const FROM_MAX = 500;
function mailFrom_(m, me, isPromo) {
  const sender = m.getFrom() || '';
  const from = sender.length > FROM_MAX ? `${sender.slice(0, 80)} ${sender.slice(-340)}` : sender;
  const address = addressOf_(from);
  return {
    id: m.getId(),
    from,
    subject: (m.getSubject() || '').slice(0, 1000),
    body: (m.getPlainBody() || '').slice(0, 50000),
    day: day_(m.getDate()),
    at: m.getDate().getTime(),
    mine: me.includes(address),
    bulk: Boolean(m.getHeader('List-Unsubscribe')), // newsletters, but also some real ones
    promo: isPromo,
  };
}

// Plays a conversation back: { item, closers, notes }. The mission keeps the id of the
// email that opened it. Once settled, a new problem in the same conversation is new.
function readThread_(mails, id, job) {
  const people = mails.filter((m) => !m.mine && isPerson_(m, mails.some((x) => x.mine)));
  const context = {
    job, // a pattern for my work's addresses, or null
    thread: id || mails[0].id,
    people: people.map((m) => m.id),
    friend: people.length ? firstName_(people[0].from) : '',
    isGroup: new Set(people.map((m) => addressOf_(m.from))).size > 1,
  };
  let item = null;
  const closers = [];
  const cleared = []; // payments that a receipt in this conversation settled
  const notes = mails.map((mail) => {
    let found;
    try {
      found = BRAIN.email(mail, Object.assign({ open: item }, context)) || { skipped: 'nothing to do' };
    } catch (error) {
      console.warn('Skipped an email: %s', error.message);
      return { skipped: `the script failed on it: ${error.message}` };
    }
    if (found.skipped) return found;
    const stamp = { org: org_(mail.from), thread: context.thread, at: mail.at, received: mail.day };
    if (found.closes) {
      closers.push(Object.assign(stamp, found));
      if (item && found.closes.includes(FAMILY[item.kind])) {
        if (FAMILY[item.kind] === 'payment') cleared.push(clearedBy_(item, stamp));
        item = null;
      }
      return found;
    }
    const fresh = Object.assign({ id: `mail-${mail.id}`, source: 'email' }, stamp, found);
    const updates = item && FAMILY[item.kind] === FAMILY[fresh.kind];
    item = updates ? updated_(item, fresh) : fresh;
    return Object.assign({ updates }, item);
  });
  return { item, closers, notes, cleared };
}

// A payment that a receipt settled stays, as `cleared`, so it can be finished and its money counted
// once (recordClears_). Only what it needs: when, and the amount in the receipt.
const clearedBy_ = (item, closer) => Object.assign({}, item, { cleared: { at: closer.at, cost: closer.cost || null } });

// The newer email wins where it says something, but a debt stays a debt.
function updated_(old, newer) {
  const next = Object.assign({}, old);
  const keep = old.kind === 'debt' && newer.kind !== 'debt' ? ['id', 'org', 'kind', 'category', 'title', 'tip'] : ['id', 'org'];
  Object.keys(newer).forEach((f) => {
    if (!keep.includes(f) && newer[f] !== null && newer[f] !== undefined) next[f] = newer[f];
  });
  // An address and its spot on the map belong together, and so do a flight and its airport.
  if (old.travel && newer.travel) {
    const [a, b] = [old.travel, newer.travel];
    const isSameRide = !a.number || !b.number || a.number === b.number; // or else it's the way back
    if (isSameRide) next.travel = Object.assign({}, b, { number: b.number || a.number, to: b.to || a.to });
    if (isSameRide && !b.to) next.title = old.title;
  }
  if (newer.address || newer.travel) ['place', 'address', 'lat', 'lng', 'area'].forEach((f) => { if (f !== 'place' || newer.travel) next[f] = newer[f] || null; });
  return next;
}

// What can settle what: a receipt settles the payments, a cancelled booking the visits.
const FAMILY = {
  bill: 'payment', debt: 'payment', payment: 'payment', renewal: 'renewal', parcel: 'parcel',
  appointment: 'visit', plan: 'plan', action: 'action',
};

// Closes items that an email in another conversation settles. When it isn't clear which
// one that is, all of them stay. A receipt can come from another address than the bill, such as Stripe's: then
// the store and the amount have to be the same.
const isFrom_ = (c, i) => i.org === c.org || (c.closes.includes('payment') && FAMILY[i.kind] === 'payment'
  && Boolean(c.cost) && c.cost === i.cost && sameStore_(c.store, storeOf_(i)));
function settle_(items, closers) {
  let left = items;
  closers.forEach((c) => {
    const about = left.filter((i) => !i.cleared && i.thread !== c.thread && isFrom_(c, i) && i.at <= c.at
      && c.closes.includes(FAMILY[i.kind]) && (!c.category || c.category === i.category)
      && (!c.date || !i.date || c.date === i.date) && (!c.cost || !i.cost || c.cost === i.cost));
    const first = about[about.length - 1];
    if (about.length && about.every((i) => i === first || isSameMoney_(i, first))) {
      // A bill and its reminder are the same debt, even with a fee on top. The last one stays, as cleared.
      // So is the same failed payment from another sender. `also` keeps their ids, see recordClears_.
      const gone = left.filter((i) => about.includes(i)
        || (!i.cleared && i.at <= c.at && ((i.org === c.org && isSameMoney_(i, first)) || isSameFailure_(i, first))));
      left = left.filter((i) => !gone.includes(i));
      const also = gone.filter((i) => i !== first).reduce((ids, i) => ids.concat(i.id, i.also || []), first.also || []);
      if (c.closes.includes('payment') && FAMILY[first.kind] === 'payment') left.push(Object.assign(clearedBy_(first, c), also.length ? { also } : {}));
    }
  });
  // A booking with a new time replaces the old one.
  left.filter((i) => i.moved).forEach((i) => {
    const old = left.filter((o) => o !== i && o.org === i.org && o.kind === i.kind && o.category === i.category && o.at < i.at);
    if (old.length === 1) left = left.filter((o) => o !== old[0]);
  });
  // Once the repair is booked, "Book a repair" is done.
  return left.filter((i) => i.kind !== 'action' || i.category !== 'bike'
    || !left.some((o) => o.org === i.org && o.kind === 'appointment' && o.category === 'bike' && o.at > i.at));
}

/* ---------- The rules for one email ---------- */

// Subjects worth reading under Promotions and Social.
const PROMO_SUBJECTS = ['inkasso', 'rykker', 'betalingspåmindelse', 'payment failed', 'payment declined', 'payment',
  'betaling', 'betaling afvist', 'update your card', 'faktura', 'invoice', 'final notice', 'overdue', 'trial ends', 'trial is ending',
  'prøveperiode', 'renewal', 'renews', 'will renew', 'fornyes', 'prisstigning', 'price increase', 'price change',
  'klar til afhentning', 'ready for pickup'];

const PARCEL_WORD = /pakke|parcel|package|ordre|order|afhent|forsendelse|shipment/i;
const PARCEL_READY = /(klar til (afhentning|at blive hentet)|kan (nu )?afhentes|(pakke|ordre)[^.\n]{0,40}(kan (nu )?hentes|ligger klar)|hent din (pakke|ordre)|din pakke venter|ready (for|to) (pick ?-?up|collect|be picked)|waiting (for you )?to be (picked up|collected)|pick up your (parcel|package|order)|collect your (parcel|package|order))/i;
const PARCEL_NOT_YET = /(så snart|når) (din |den |pakken |ordren )+.{0,30}(er )?klar|(when|once|as soon as) (it|your (parcel|package|order)) (is|are) ready|(will be|bliver) (ready|klar)/i;
const PARCEL_SOON = /(will be|bliver) (ready|klar)/i;
const PARCEL_DONE = /(er|blev|er blevet) (nu )?(afhentet|udleveret)|(has been|was) (picked up|collected)|you(['’]ve| have)? picked up/i;

const BILL_WORD = /(?<!\p{L})(\p{L}*(?<!be|ud|til)regning(en)?|faktura(en)?|invoice|bill|opkrævning)(?!\p{L})/iu;
const BILL_PAY = /forfald|betalingsfrist|skal betales|betales senest|at betale|betalingsdato|rettidig|betal (nu|senest|inden)|amount due|due date|payment due|please pay|pay (by|now)|\+71 ?<|kontonummer|reg\.? ?nr/i;
// Says it all by itself, also without the word bill: "Your payment of 349 kr is due"
const BILL_DUE = /skal betales|betales senest|husk at betale|(payment|rent|balance)[^.\n]{0,40}(?<!\p{L})(is|are) due(?!\p{L})|(remember|forget) to pay/iu;
const RECEIPT = /kvittering|receipt|tak for (din )?betaling|thank(s| you) for your (payment|purchase)|betaling(en)? (er )?(modtaget|gennemført)|payment (received|successful|confirm)/i;
const PAID = /tak for (din )?betaling|er (allerede |nu )?betalt|(modtaget|registreret) din (betaling|indbetaling)|betaling(en)? (er )?(nu )?(modtaget|gennemført|registreret)|has been paid|(received|processed) your payment|thank(s| you) for your payment|payment (was |has been |is )?(received|successful|completed)|already paid|paid in full|sag(en)? er (nu )?(afsluttet|lukket)/i;
const AUTO_PAID = /trækkes automatisk|betales automatisk|(via|over|tilmeldt) betalingsservice|automatically (charged|paid|withdrawn)|direct debit/i;

const DEBT = /(?<!\p{L})(inkasso\p{L}*|rykker(?:skrivelse|brev)?|betalings(?:påmindelse|erindring)|debt collect\p{L}*|collection (?:agency|notice|letter|case)|(?:sent|passed|transferred|handed)(?: over)? to (?:a )?(?:debt )?collections?)(?!\p{L})/iu;
const DEBT_MAYBE = /sidste (frist|varsel|påmindelse|rykker)|final (notice|reminder|demand|warning)|last (notice|reminder)|past due|overdue|forfalden|payment reminder|ubetalt|unpaid|outstanding (balance|amount|invoice)|skyldigt beløb|restance/i;
const DEBT_MONEY = /betal|faktura|regning|invoice|payment|saldo|balance|gæld|debt|skyld|gebyr/i;
// Small print on ordinary bills: "late payment adds a rykkergebyr".
const SMALL_PRINT = /(?<!\p{L})(hvis|såfremt|ved (?:for sen|forsinket|manglende)|for sen betaling|pålægges|påløber|kan (?:blive|overgå|sendes)|undgå|if|unless|late payment|may be|to avoid|avoid)(?!\p{L})/iu;

const CARD = '(?<!\\p{L})(?<!gift )(?:card|kort(?:et)?)(?!\\p{L})';
const FAILED = new RegExp([
  `(?:payment|charge|transaction|betaling(?:en)?|${CARD})[^.\\n]{0,60}(?:declined|unsuccessful|failed|could ?n(?:o|['’])t be (?:processed|completed|charged)|was not (?:successful|processed|completed)|didn['’]t go through|afvist|mislykke\\p{L}*|fejlede|fejlet|gik ikke igennem|kunne ikke (?:gennemføres|trækkes|betales))`,
  `(?:declined|failed|unsuccessful|afvist|mislykket|fejlet)[^.\\n]{0,20}(?:payment|betaling|${CARD})`,
  `(?:update|opdat[eé]r) (?:your|dit|dine|din) (?:card|payment|billing|(?:betalings)?kort|betaling)`,
  `${CARD}[^.\\n]{0,30}(?:has expired|is expiring|expires|er udløbet|udløber)`,
  "problem with your (?:payment|billing)|problem(?:er)? med (?:din )?betaling",
  "(?:couldn['’]t|could not|unable to) (?:charge|process|collect|take)|kunne ikke (?:trække|gennemføre)",
].join('|'), 'iu');
const ONLY_IF = /(?<!\p{L})(hvis|såfremt|if|in case)(?!\p{L})/iu;

const SUBSCRIPTION = /abonnement|subscription|medlemskab|membership|prøveperiode|prøvemedlem|premium|(?<!\p{L})(trial|plan|licen[cs]e|domain|domæne)(?!\p{L})/iu;
const ENDS = /(trial|prøveperiode\p{L}*|prøvemedlemskab\p{L}*|subscription|membership|abonnement\p{L}*|medlemskab\p{L}*|plan|domæne\p{L}*|domain|licen[cs]e|forsikring\p{L}*|insurance)[^.\n]{0,60}((?<!\p{L})(ends?|ending|expir(?:es?|ing|ation)|slutter|udløber|ophører)(?!\p{L}))/iu;
const RENEWS = /(will|is about to|is set to)( be)?( automatically)? ?(auto-?)?renew|(?<!\p{L})(auto-?)?renews(?!\p{L})|(upcoming|annual|automatic) renewal|renewal (notice|reminder|date)|(?<!\p{L})fornyes(?!\p{L})|bliver (automatisk )?fornyet|fornyelse af/iu;
const PRICE_UP = /prisstigning|prisforhøjelse|prisændring|price (increase|change|adjustment)|(?<!\p{L})pris(en|er|erne)?(?!\p{L})[^.\n]{0,40}(stiger|sættes op|ændres|hæves)|(?<!\p{L})(stiger|hæver|hæve|ændrer)[^.\n]{0,20}(?<!\p{L})pris(en|er|erne)?(?!\p{L})|(raising|increasing|updating|changing)[^.\n]{0,30}prices?|prices?[^.\n]{0,40}((is|are|will be) (going up|increasing|changing)|will (increase|change|go up))/iu;
const SUBSCRIPTION_OVER = /(subscription|membership|trial|plan|abonnement\w*|medlemskab\w*|prøveperiode\w*)[^.\n]{0,40}(has been|is now|was|is|er|er nu|er blevet) (cancell?ed|opsagt|annulleret|stoppet)|du har opsagt|you(['’]ve| have) cancell?ed/i;

const BIKE = /swapfiets|(?<!\p{L})(el)?cyk(el|len)\p{L}*|(?<!\p{L})(e-?)?bikes?(?!\p{L})|bicycle/iu;
const BIKE_NAME = '(?:bike|bicycle|cykel|cyklen|swapfiets)';
const BIKE_IN = new RegExp(`(return|hand ?in|hand over|hand back|bring(?: back| in)?|aflever\\p{L}*|indlever\\p{L}*|returner\\p{L}*)[^.\\n]{0,40}${BIKE_NAME}|${BIKE_NAME}[^.\\n]{0,40}(afleveres|indleveres|returneres|be (?:returned|handed in))`, 'iu');
const BIKE_READY = new RegExp(`${BIKE_NAME}[^.\\n]{0,30}(is|er) (now |nu )?(ready|klar)`, 'iu');
const BIKE_DONE = new RegExp(`${BIKE_NAME}[^.\\n]{0,30}(has been|was|er|er blevet|er nu) (repaired|swapped|returned|fixed|repareret|byttet|ombyttet|afleveret|returneret)|(received|modtaget) (your|din) (returned )?${BIKE_NAME}|(repair|swap|reparation\\p{L}*|ombytning\\p{L}*) (is|er) (complete|completed|done|færdig|afsluttet)`, 'iu');
const BIKE_BOOK = /(?<!\p{L})(book|bestil|schedule|aftal)(?!\p{L})[^.\n]{0,40}(repair|reparation|service|swap|ombytning|tid|appointment|check)/iu;
const NEED = /please|remember|you need|needs? a|time (to|for)|husk|du skal|på tide|trænger/i;

const BOOKING = /bekræft|booking|reservation|reserveret|din tid|tidsbestilling|aftale|påmindelse|appointment|confirm|reminder/i;
const CANCELLED = /(er|er blevet|er nu) (aflyst|annulleret)|(has been|is|was) cancell?ed/i;
const CANCELLED_SUBJECT = /aflyst|aflysning|annuller|cancell?ed|cancellation/i;
const MOVED = /(tid|aftale|booking|appointment)[^.\n]{0,30} (er|er blevet|has been) (flyttet|ændret|moved|changed|rescheduled)|ny tid|ændring af din|rescheduled/i;
// "If your bill is paid..." and "not collected" don't count.
const MAYBE = /(?<!\p{L})(hvis|såfremt|medmindre|når|ikke|if|unless|when|once|not|until)(?!\p{L})/iu;
const IFS = /(?<!\p{L})(hvis|såfremt|medmindre|når|if|unless|when|once)(?!\p{L})/iu;
const INVITE = /^(re:|sv:|fwd?:|vs:|\s)*(invitation|updated invitation|opdateret invitation|accepted|declined|accepteret|afvist)\b.*:/i;
const EMAIL_APPOINTMENTS = ['barber', 'health', 'gym', 'clothes', 'laundry'];

// Other things that need me, judged by the subject only.
const ACTION = /action (required|needed)|handling (påkrævet|kræves)|kræver (din )?handling|svar (venligst|senest|udbedes)|svarfrist|please (reply|respond|confirm|complete|sign)|(?<!\p{L})(reply|respond|sign|return)(?!\p{L})[^.\n]{0,30} (by|before)(?!\p{L})|rsvp|(?<!\p{L})s\.u\.|vi mangler|sidste frist|overdue|husk at|underskriv|awaiting your|venter på (dig|dit|din)|needs your|we need your/iu;
const SECURITY = /kode|(?<!\p{L})code(?!\p{L})|log ?in|sign-?in|password|adgangskode|verify|verif|bekræft din e-?mail|confirm your e-?mail|security alert/iu;

const DEADLINE = /forfald\p{L}*|betalingsfrist|betalingsdato|betales|rettidig\p{L}*|senest|inden|frist|deadline|due( date)?|pay by|before|no later than|(?<!\p{L})by(?!\p{L})/iu;

// { kind, category, title... } for an errand, { closes: [...] } when it settles one, or
// { skipped: "why" }. kind is a key of FAMILY.
function itemFromEmail_(mail, context) {
  const { open, friend, people, job } = Object.assign({ people: [] }, context);
  const subject = clean_(mail.subject, 200);
  const body = readable_(mail.body);
  const text = `${subject}\n${body}`;
  const name = senderName_(mail.from, subject);
  const obvious = BRAIN.category(`${subject} ${mail.from}`);
  const why = []; // why this isn't an errand, for explainEmails

  // Calendar invitations are in the calendar already.
  if (INVITE.test(subject)) return { skipped: 'a calendar invitation, so it should be in the calendar already' };

  if (friend && (mail.mine || people.includes(mail.id))) {
    const plan = planFromEmail_(mail, context, obvious === 'barber' || obvious === 'health');
    if (plan) return plan;
  }
  if (mail.mine) return { skipped: 'your own email' };

  const address = findAddress_(body);
  const where = address ? { place: [name, address].filter(Boolean).join(', '), address } : {};
  const brand = senderName_(mail.from, subject, true); // who wants the money
  const isBike = BIKE.test(`${subject} ${mail.from}`);
  const amount = findBillAmount_(text);
  const paid = () => ({ closes: ['payment'], cost: amount ? amount.text : null, store: brand || null });

  /* Flights, trains and buses, also when the email is the receipt */
  const ride = !says_(FAILED, text, ONLY_IF) && !DEBT.test(subject) && rideFromEmail_(mail, subject, text);
  if (ride) return ride;

  /* Money */
  // "Kvittering for din booking" is an appointment, not a receipt.
  const isReceipt = RECEIPT.test(subject) && !/booking|reserv|tidsbestilling|din tid|aftale/i.test(subject);
  if (isReceipt && !FAILED.test(subject) && !DEBT.test(subject)) return paid();

  // "Vi rykker mødet" only means moving a meeting.
  const debtWords = DEBT_MONEY.test(text)
    && (DEBT.test(subject) || says_(DEBT, body.replace(/(?<!\p{L})(vi|jeg) rykker/giu, ''), SMALL_PRINT));
  const softDebt = () => DEBT_MONEY.test(text) && (amount || !mail.bulk)
    && (DEBT_MAYBE.test(subject) || says_(DEBT_MAYBE, body, SMALL_PRINT));
  const failed = says_(FAILED, text, ONLY_IF);
  const isPaid = !failed && says_(PAID, text);
  if (isPaid && (debtWords || softDebt())) return paid();
  if (debtWords || (!failed && softDebt())) {
    return {
      kind: 'debt',
      category: 'debt',
      title: brand ? `Settle your ${brand} debt` : 'Settle a debt',
      store: brand || null,
      // The new deadline if there is one, or else the date it was due.
      date: findLabelledDay_(text, DEADLINE, mail.day) || dayIn_(text, mail.day)
        || findLabelledDay_(text, DEADLINE, addDays_(mail.day, -120)),
      cost: amount ? amount.text : null,
      value: amount ? amount.value : null,
      tip: TIPS.debt,
    };
  }
  if (failed) {
    return {
      kind: 'payment',
      category: isBike ? 'bike' : 'subscription',
      title: brand ? `Fix your ${brand} payment` : 'Fix a failed payment',
      store: brand || null,
      date: findLabelledDay_(text, /senest|inden|frist|deadline|before|until|(?<!\p{L})by(?!\p{L})/iu, mail.day) || dayIn_(text, mail.day),
      cost: amount ? amount.text : null,
      value: amount ? amount.value : null,
      tip: 'Update your card in the app or on the website, not through a link in the email.',
    };
  }

  /* Trials, renewals and higher prices */
  if (says_(SUBSCRIPTION_OVER, text)) return { closes: ['renewal', 'payment'] };
  const changes = [ENDS, RENEWS, PRICE_UP];
  const inSubject = changes.find((p) => p.test(subject));
  const change = inSubject || (!isPaid && changes.find((p) => p.test(body)));
  if (change && (change !== PRICE_UP || SUBSCRIPTION.test(text))) {
    const date = dayNear_(text, change, mail.day)
      || (inSubject && (findDays_(body, mail.day).find((d) => d.day >= mail.day) || {}).day) || dayIn_(text, mail.day);
    // Half of all newsletters say "renews automatically" at the bottom, so that needs a date.
    if (inSubject || date) {
      const price = change === PRICE_UP ? findNewPrice_(text) : findPrice_(text);
      return {
        kind: 'renewal',
        category: 'subscription',
        title: `Decide on ${brand || 'a subscription'}${date ? ` before ${shortDay_(date)}` : ''}`,
        date,
        cost: price ? price.text : null,
        tip: change === PRICE_UP ? 'The price goes up. Keep it, or cancel before then.' : 'Keep it, or cancel before it renews.',
      };
    }
    why.push('subscription: mentions a renewal or price, but not in the subject and without a date');
  }

  /* Parcels and click-and-collect orders, once they are ready */
  if (PARCEL_WORD.test(text) && !isBike) {
    if (says_(PARCEL_DONE, text)) return { closes: ['parcel'] };
    if ((PARCEL_READY.test(subject) && !PARCEL_SOON.test(text)) || (PARCEL_READY.test(body) && !PARCEL_NOT_YET.test(body))) {
      const code = findCode_(body);
      return Object.assign({
        kind: 'parcel',
        category: 'parcel',
        title: name ? `Grab the ${name} parcel` : 'Grab the parcel',
        date: findLabelledDay_(text, /senest|inden|frem til|sidste (afhentnings)?dag|until|before|no later than|latest/i, mail.day),
        cost: 'Already paid',
        tip: code ? `Pickup code: ${code}` : 'Show the pickup code from the email.',
        code,
      }, where);
    }
    why.push(PARCEL_READY.test(body) ? 'parcel or order: only says it will be ready later' : 'parcel or order: does not say it is ready for pickup');
  }

  /* Bills that still have to be paid */
  if (BILL_WORD.test(text) || (BILL_DUE.test(text) && amount)) {
    if (isPaid) why.push('bill: says it is paid');
    else if (says_(AUTO_PAID, text)) why.push('bill: is paid automatically');
    else if (!BILL_PAY.test(text) && !BILL_DUE.test(text)) why.push('bill: does not say it still has to be paid');
    else if (!amount) why.push('bill: no amount found');
    else {
      return {
        kind: 'bill',
        category: 'bill',
        title: name ? `Pay ${name}` : 'Pay the bill',
        store: brand || name || null,
        date: findLabelledDay_(text, DEADLINE, addDays_(mail.day, -60)),
        cost: amount.text,
        value: amount.value,
        tip: TIPS.bill,
      };
    }
  }

  if (mail.promo && isPaid) return paid();
  if (mail.promo) return { skipped: ['under Promotions or Social, where only payments, subscriptions and parcels count', ...why].join('; ') };

  /* Bikes */
  const isCancelled = CANCELLED_SUBJECT.test(subject) || says_(CANCELLED, text);
  if (isBike) {
    const bike = bikeFromEmail_(mail, { subject, body, text, name: brand, isCancelled });
    if (bike) return Object.assign(bike, bike.closes ? {} : where);
    why.push('bike: nothing to repair, swap, pick up or hand in');
  }

  /* Appointments */
  const booked = BOOKING.test(text);
  // A mailing list about yoga isn't a booking.
  let category = EMAIL_APPOINTMENTS.includes(obvious) && (booked || !mail.bulk) ? obvious : null;
  if (!category && booked) {
    const guess = BRAIN.category(body.slice(0, 1500));
    if (EMAIL_APPOINTMENTS.includes(guess)) category = guess;
    else if (BOOKING.test(subject)) category = 'appointment';
  }
  // A meeting with the pension fund, the bank or anybody else
  const isOutside = OUTSIDE.test(`${subject} ${mail.from}`);
  if (!category && (MEETING.test(subject) || isOutside) && (YOUR_MEETING.test(text) || (MEETING.test(subject) && !mail.bulk))) category = 'appointment';
  if (category === 'appointment' && job && job.test(addressOf_(mail.from))) category = 'work';
  if (category) {
    const when = findAppointment_(text, mail.day, people.includes(mail.id));
    if (isCancelled) return { closes: ['visit'], date: when && when.date };
    if (when) {
      const price = findPrice_(body);
      return Object.assign({
        kind: 'appointment',
        category,
        title: appointmentTitle_(category, name, `${name} ${text}`),
        date: when.date,
        time: when.time,
        cost: /forudbetalt|allerede betalt|prepaid|already paid/i.test(body) ? 'Already paid' : price ? `≈ ${price.text}` : null,
        tip: TIPS[category],
        moved: MOVED.test(text) || undefined,
      }, where);
    }
    const days = findDays_(text, mail.day).map((d) => d.day).slice(0, 5);
    why.push(`appointment (${category}): ${days.length ? `found ${days.join(', ')}, but no coming date with a time next to it` : 'no date found'}`);
  } else if (booked) {
    why.push('appointment: has a booking word, but no known kind of appointment, and the subject has no booking word');
  }

  if (isPaid) return paid();

  /* Anything else that asks me to do something */
  if (ACTION.test(subject)) {
    if (mail.bulk) why.push('asks for something, but is a mailing list');
    else if (SECURITY.test(subject)) why.push('asks for something, but is about logging in');
    else {
      return {
        kind: 'action',
        category: 'other',
        title: subject.replace(/^((re|sv|fwd?|vs):\s*)+/i, '').slice(0, 70).trim(),
        date: findLabelledDay_(text, DEADLINE, mail.day),
        tip: brand ? `From ${brand}. The details are in the email.` : 'The details are in the email.',
      };
    }
  }
  if (open && isCancelled) return { closes: [FAMILY[open.kind]] };
  return { skipped: why.join('; ') || 'nothing asks you to do something' };
}

const BOOKED_TABLE = /(?<!\p{L})(bord|table|reservation\p{L}*|reserveret)(?!\p{L})/iu;
function appointmentTitle_(category, name, text) {
  const what = {
    barber: 'Haircut',
    health: /tand|dent/i.test(text) ? 'Dentist' : /fysio|physio/i.test(text) ? 'Physio' : 'Doctor',
    gym: 'Training',
    clothes: 'Fitting',
    laundry: 'Laundry run',
  }[category] || (MEETING.test(text) && !BOOKED_TABLE.test(text) ? 'Meeting' : 'Show up');
  return name ? `${what} ${what === 'Meeting' ? 'with' : 'at'} ${name}` : what === 'Show up' ? 'Show up on time' : what;
}

function bikeFromEmail_(mail, { subject, body, text, name, isCancelled }) {
  const at = (what) => ({ category: 'bike', title: name ? `${what} at ${name}` : what, tip: TIPS.bike });
  const when = findAppointment_(text, mail.day, true);
  if (isCancelled) return { closes: ['visit', 'action'], category: 'bike', date: when && when.date };
  if (says_(BIKE_DONE, text)) return { closes: ['visit', 'action'], category: 'bike' };
  const handIn = says_(BIKE_IN, text, IFS);
  const ready = says_(BIKE_READY, text);
  const isReturn = /return|hand|aflever|indlever/i.test(text);
  const job = `${subject} ${body.slice(0, 800)}`;
  const isSwap = /swap(?!fiets)|ombyt|bytte/i.test(job);
  const isRepair = /repair|repar|service|mechanic|mekaniker/i.test(job);
  if (when && (handIn || ready || isSwap || isRepair || BOOKING.test(text))) {
    const what = handIn ? 'Hand in your bike' : ready ? 'Pick up your bike' : isSwap ? 'Bike swap' : isRepair ? 'Bike repair' : 'Bike appointment';
    return Object.assign({ kind: 'appointment', date: when.date, time: when.time, moved: MOVED.test(text) || undefined }, at(what));
  }
  if (handIn) {
    const date = dayNear_(text, BIKE_IN, mail.day) || findLabelledDay_(text, DEADLINE, mail.day);
    return Object.assign({ kind: 'action', date }, at(!isReturn && isSwap ? 'Bike swap' : !isReturn && isRepair ? 'Bike repair' : 'Hand in your bike'));
  }
  if (ready) return Object.assign({ kind: 'action', date: findLabelledDay_(text, DEADLINE, mail.day) }, at('Pick up your bike'));
  if (BIKE_BOOK.test(subject) || text.split(/[.!?\n]+/).some((s) => BIKE_BOOK.test(s) && NEED.test(s) && !IFS.test(s))) {
    return Object.assign({ kind: 'action', date: findLabelledDay_(text, DEADLINE, mail.day) }, at(isSwap ? 'Book a bike swap' : 'Book a bike repair'));
  }
  return null;
}

/* ---------- Plans with friends ---------- */

// What to call it, and how to recognise it.
const PLANS = [
  ['Julefrokost', /julefrokost\p{L}*/],
  ['Christmas lunch', /christmas (?:lunch|party|dinner)/],
  ['Birthday', /fødselsdag\p{L}*|birthday/],
  ['Brunch', /brunch/],
  ['Dinner', /middag|aftensmad|dinner/],
  ['Lunch', /frokost|lunch/],
  ['Drinks', /drinks|fredagsbar|en øl|øl|beers?/],
  ['Coffee', /kaffe|coffee/],
  ['Party', /fest|festen|\p{L}*årsfest|julefest|party|housewarming|bryllup|wedding/],
].map(([label, words]) => [label, new RegExp(`(?<!\\p{L})(?:${words.source})(?!\\p{L})`, 'iu')]);
const MEET = /(?<!\p{L})(ses|mødes|skal vi|meet(?: up)?|see you|hang out|catch up|shall we)(?!\p{L})/iu;
const ASKS = /\?|(?<!\p{L})(skal vi|vil du|vil i|kan du|kan i|har du lyst|want to|would you|are you free|can you|join|invit\p{L}*)(?!\p{L})/iu;
const PLAN_BEFORE = /tak for (sidst|i går|i lørdags|i fredags|en (dejlig|hyggelig|god|skøn))|thanks? (you )?for (last|yesterday|a (great|lovely|nice))/i;
// A reply that gives the plan another day: "Can we say Saturday instead?"
const MOVES_PLAN = /(?<!\p{L})(i stedet|instead|flyt\p{L}*|rykke?r?|move|hellere|rather|bedre|better|hvad med|what about|how about|passer|kan vi|kunne vi|skal vi|can we|could we|shall we|siger vi|lad os|let['’]?s|vi ses|mødes|see you|meet)(?!\p{L})/iu;
const JUST_TALK = /(?<!\p{L})([Jj]eg|I|I['’](?:m|ll|ve)|[Ss]nakkes|[Tt]ales|[Rr]inges|[Ss]krives|talk|call|text)(?!\p{L})/u;
const PLAN_OFF = /(?<!\p{L})(aflys(?:t|er|es)|cancel(?:l?ed|ling)?|bliver ikke til noget|call(?:ing)? it off|called off)(?!\p{L})/iu;
const I_CANT = /melde(r)? afbud|kan (desværre |alligevel )?ikke (komme|alligevel)|(can['’]t|cannot|won['’]t be able to) (make it|come)/i;
const NO = /(?<!\p{L})(ikke|not|can['’]t|cannot|don['’]t|won['’]t|desværre|unfortunately)(?!\p{L})/iu;
const EVENING = /middag|aftensmad|dinner|aften|evening|tonight|fest|party|drinks|fredagsbar|(?<!\p{L})øl(?!\p{L})/iu;
const MORNING = /brunch|morgenmad|breakfast|formiddag|morning/i;

// Reads one email of a conversation with a friend, mine included. Later emails can fill
// in or change the day, the time and the place.
function planFromEmail_(mail, { open, friend, isGroup }, isAppointment) {
  const plan = open && open.kind === 'plan' ? open : null;
  const body = readable_(mail.body);
  const text = plan ? body : `${clean_(mail.subject, 200)}\n${body}`; // replies repeat the subject
  if (PLAN_OFF.test(text) && !/cancel(l?ed)? (if|hvis)/i.test(text)) return plan ? { closes: ['plan'] } : null;
  if (plan && I_CANT.test(text) && (mail.mine || !isGroup)) return { closes: ['plan'] };

  // "I can't on the 24th, what about the 26th?"
  const yes = (plan && plan.date ? withoutOtherDays_(text, mail.day, plan) : text).split(/[!?\n]+|(?<!\d)\.(?=\s+\p{Lu})|,/u).filter((s) => !NO.test(s)).join('\n');
  const day = (findDays_(yes, mail.day, true).find((d) => d.day >= mail.day) || {}).day || null;
  const known = PLANS.find(([, words]) => words.test(text));
  const time = planTime_(yes, `${plan ? plan.title : ''} ${text}`);
  const holiday = (HOLIDAYS.map(([, names]) => yes.match(new RegExp(names.source, 'iu'))).find(Boolean) || [])[0];
  if (!plan) {
    if (PLAN_BEFORE.test(text) || (isAppointment && !known)) return null;
    const isTopic = known && known[1].test(mail.subject) && mail.subject.trim().split(/\s+/).length <= 4;
    const isPlan = known ? day || isTopic || ASKS.test(text) : day && (MEET.test(text) || (ASKS.test(text) && (time || holiday)));
    if (!isPlan) return null;
  }
  const spot = planPlace_(body, mail.mine, friend);
  // "Great, see you!" still belongs to the plan, but changes nothing about it.
  if (plan && !day && !time && !spot.place && mail.mine) return null;
  return Object.assign({
    kind: 'plan',
    category: 'plans',
    title: plan ? plan.title : known || holiday ? `${known ? known[0] : sentence_(holiday)} with ${friend}` : `Meet ${friend}`,
    date: day,
    time,
    tip: day || (plan && plan.date) ? TIPS.plans : 'No date yet. Reply and settle on one.',
  }, spot);
}

// A plan that has a day keeps it, unless a reply really moves it. "I'll do the shopping
// tomorrow" names a day too, but says nothing about when the dinner is.
function withoutOtherDays_(text, mailDay, plan) {
  return text.split(/(?<=[!?\n])|(?<!\d)\.(?=\s+\p{Lu})/u).filter((sentence) => {
    const other = findDays_(sentence, mailDay, true).some((d) => d.day !== plan.date);
    const isShort = sentence.trim().split(/\s+/).length <= 6 && !JUST_TALK.test(sentence); // "Saturday at 7?"
    return !other || isShort || MOVES_PLAN.test(sentence) || PLANS.some(([, words]) => words.test(sentence));
  }).join('\n');
}

// "at 7" for dinner is 19:00, "kl. 1" for lunch is 13:00.
function planTime_(text, about) {
  const loose = text.match(/(?<!\p{L})(?:at|from|around|fra|omkring|ved)\s+(\d{1,2})(?:[:.](\d{2}))?(?![\d/]|\s*(?:%|kr|st|nd|rd|th|am|pm|people|personer|min)|\.?\s*(?:jan|feb|mar|apr|ma[jy]|jun|jul|aug|sep|o[kc]t|nov|dec))/iu);
  const time = findTime_(text) || (loose && Number(loose[1]) < 24 ? `${pad_(loose[1])}:${loose[2] || '00'}` : null);
  if (!time || /\d\s*[ap]\.?m\b/i.test(text)) return time;
  const hour = Number(time.slice(0, 2));
  const isLate = hour > 0 && !MORNING.test(about) && (hour < 6 || (hour < 12 && EVENING.test(about)));
  return isLate ? `${hour + 12}${time.slice(2)}` : time;
}

// A friend's home is never looked up by name; only an address or a public place is.
function planPlace_(body, isMine, friend) {
  const address = findAddress_(body);
  const home = /(?<!\p{L})(hos mig|hjemme hos (?:mig|os)|hos os|my place|at mine|our place)(?!\p{L})/iu.test(body);
  const whose = isMine ? 'Your place' : `${friend}’s place`;
  if (address) return { place: home ? `${whose}, ${address}` : address, address };
  if (home) return { place: whose };
  const word = "\\p{Lu}[\\p{L}\\d&'’-]*";
  const venue = body.match(new RegExp(`(?<!\\p{L})(?:på|at|ved|i)\\s+(${word}(?:\\s(?:&|og|${word})){0,3})`, 'u'));
  if (!venue || findDays_(venue[1], '2026-01-01', true).length) return {};
  if (/^(messenger|facebook|instagram|zoom|teams|facetime|skype|whatsapp|danmark|denmark|københavn|copenhagen|jul|julen|christmas)$/i.test(venue[1])) return {};
  const isArea = /^(nørrebro|vesterbro|østerbro|amager|frederiksberg|valby|indre by|christianshavn|nordvest|sydhavnen|vanløse|brønshøj|nordhavn)$/i.test(venue[1]);
  return isArea ? { place: venue[1] } : { place: venue[1], address: venue[1] };
}

/* ---------- Who it's from ---------- */

const FREEMAIL = /^(gmail|googlemail|hotmail|outlook|live|msn|icloud|me|mac|yahoo|proton|protonmail|pm|jubii|ofir|mail)\./;
// Companies that send mail for many others, so the name matters too.
const PLATFORM = /^(stripe|paypal|paddle|apple|google|mailchimp|shopify|klarna|chargebee|recurly)\./;
const ROLE = /no-?reply|do-?not-?reply|^(info|hello|hej|hi|support|kontakt|contact|mail|kundeservice|service|booking|news|newsletter|nyhedsbrev|notifications?|billing|faktura|invoice|team|admin|sales|salg|post|reception|orders?|ordre|marketing|events?|payments?|account)([.+_-]|$)/i;
// Departments, which don't belong in a title: "Musik Transactions" is just Musik.
const DEPARTMENT = '(?:team|billing|payments?|transactions?|transaktioner|betalinger|notifications?|notifikationer|alerts?|receipts?|invoices?|faktura|accounts?|subscriptions?|support|(?:customer|kunde) ?(?:service|support|care)|(?:no|do ?-?not)[ -]?reply|info)';
const DEPARTMENT_LAST = new RegExp(`(?<=\\S)(?:[\\s_:·–-]+${DEPARTMENT})+$`, 'i');
const NO_NAME = new RegExp(`no-?reply|^(${DEPARTMENT}|booking|kontakt|contact|mail|service|bestilling)$`, 'i');

const addressOf_ = (from) => (String(from).match(/[^\s<>"]+@[^\s<>"]+/) || [''])[0].toLowerCase();

// "mail.swapfiets.dk" is "swapfiets.dk"
function domainOf_(from) {
  const parts = (addressOf_(from).split('@')[1] || '').split('.');
  return parts.slice(/^(co|com|org|net)$/.test(parts[parts.length - 2]) ? -3 : -2).join('.');
}

// Which emails come from the same sender, as a fingerprint.
function org_(from) {
  const domain = domainOf_(from);
  if (FREEMAIL.test(domain)) return hash_(addressOf_(from));
  return hash_(PLATFORM.test(domain) ? `${domain} ${shownName_(from).toLowerCase()}` : domain);
}

function isPerson_(mail, isReplied) {
  const [local, host] = addressOf_(mail.from).split('@');
  if (!host || mail.bulk || ROLE.test(local)) return false;
  if (/unsubscribe|afmeld|frameld/i.test(mail.body)) return false;
  const shown = shownName_(mail.from);
  if (/(?<!\p{L})(a\/s|aps|team|support|kundeservice|klinik|shop|butik)(?!\p{L})/iu.test(mail.from)) return false;
  if (isReplied || FREEMAIL.test(domainOf_(mail.from))) return true;
  const names = shown.toLowerCase().split(/[^\p{L}]+/u).filter((n) => n.length > 1);
  return names.some((n) => local.includes(n) && !host.includes(n)); // alex@example.com, not shop@shop.dk
}

function firstName_(from) {
  const shown = shownName_(from);
  const raw = (shown.includes('@') ? '' : shown.split(/\s+/)[0]) || addressOf_(from).split(/[@.+_\d-]/)[0];
  return sentence_(raw);
}

const shownName_ = (from) => clean_(String(from).replace(/<.*$/, ''), 80)
  .replace(/^["']+|["']+$/g, '')
  .replace(/\s+(via|from|fra)\s.*$/i, '')
  .replace(/\s*[|(–,].*$/, '')
  .replace(/^the (?=.* team$)/i, '')
  .replace(/^no-?reply[\s:-]+(?=\S)/i, '')
  .replace(DEPARTMENT_LAST, '')
  .replace(/\s+(a\/s|aps|i\/s|ivs)\.?$/i, '')
  .replace(/[.\s-]+$/, '')
  .slice(0, 32).trim();

// "Haircut at X": from "hos X" in the subject, the sender's name, or the domain. For
// money the sender comes first, because subjects say things like "with Visa".
function senderName_(from, subject, senderFirst) {
  const word = "[\\p{Lu}\\d][\\p{L}\\d&'’.-]*";
  const hit = subject.match(new RegExp(`(?<!\\p{L})(?:hos|fra|from|at|with)\\s+(${word}(?:\\s(?:&|og|and|${word})){0,3})`, 'u'));
  const isDate = hit && (/^\d+([:.]\d+)?$/.test(hit[1]) || new RegExp(`^${MONTH}|^(man|tirs|ons|tors|fre|lør|søn|mon|tue|wed|thu|fri|sat|sun)\\p{L}*day?|^\\d{1,2}[.:/]`, 'iu').test(hit[1]));
  const inSubject = hit && !isDate ? shownName_(hit[1]) : '';
  const shown = shownName_(from);
  const sender = shown && !shown.includes('@') && !NO_NAME.test(shown) ? shown : '';
  const isPlatform = PLATFORM.test(domainOf_(from)) || FREEMAIL.test(domainOf_(from));
  const named = senderFirst && !isPlatform ? sender || inSubject : inSubject || sender;
  if (named) return named;
  const label = domainOf_(from).split('.')[0];
  return !label || FREEMAIL.test(`${label}.`) ? '' : sentence_(label);
}

/* ========== Reading text ========== */

// Whether one sentence states this, without an "if" or a "not".
function says_(pattern, text, doubt) {
  return text.split(/[.!?\n]+/).some((sentence) => pattern.test(sentence) && !(doubt || MAYBE).test(sentence));
}

function categoryFromRules_(text, rules) {
  const rule = (rules || CATEGORY_RULES).find(([, words]) => words.some((word) => {
    const whole = word.endsWith('$');
    const plain = (whole ? word.slice(0, -1) : word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?<![\\p{L}\\d])${plain}${whole ? '(?![\\p{L}\\d])' : ''}`, 'iu').test(text);
  }));
  return rule ? rule[0] : 'other';
}

const sentence_ = (text) => text.charAt(0).toUpperCase() + text.slice(1);

function clean_(value, max) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/[\u0000-\u001f\u007f\u00a0\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]+/g, ' ')
    .replace(/ {2,}/g, ' ').trim().slice(0, max || 300).trim();
}

// The email's own text: no links, quoted replies or invisible characters.
function readable_(body) {
  const text = String(body || '')
    .slice(0, 20000)
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[\u00a0\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\t]/g, ' ')
    .split(/\r?\n/)
    .filter((line) => !/^\s*>/.test(line))
    .map((line) => line.replace(/\*/g, '').replace(/ {2,}/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
  return withoutQuote_(text)
    .replace(/^(sent|sendt): .*$/gim, '')
    .slice(0, 6000);
}

// Cuts off the older emails under a reply. Their dates would count as new ones.
function withoutQuote_(text) {
  const lines = text.split('\n');
  const at = lines.findIndex((line, i) => {
    // "On Tue, Dec 8, 2026 at 2:03 PM Alex <alex@example.com> wrote:", "Den tirs. 8. dec. 2026
    // kl. 14.03 skrev Alex <alex@example.com>:" or "Alex skrev den 8. dec. 2026 kl. 14.03:".
    // Gmail wraps long lines, often in the middle of the address.
    for (let n = 1; n <= 3 && i + n <= lines.length; n++) {
      if (!/:$/.test(lines[i + n - 1])) continue;
      const header = lines.slice(i, i + n).join(' ');
      if (header.length > 400 || !/\d/.test(header)) continue;
      const isDateFirst = /^(on|den|d\.) .*\d/i.test(line) && /(?<!\p{L})(wrote|skrev)(?!\p{L})/iu.test(header);
      const isNameFirst = /[<@]|wrote|skrev/i.test(line) && /(?<!\p{L})(wrote|skrev) (on|den|d\.) /iu.test(header);
      // "Den 25. passer fint!" right above the header is still part of the reply.
      const startsLater = lines.slice(i + 1, i + n).some((l) => /^(on|den|d\.) .*\d/i.test(l));
      if ((isDateFirst || isNameFirst) && !startsLater) return true;
    }
    return false;
  });
  const own = at >= 0 ? lines.slice(0, at).join('\n') : text;
  // Outlook: "Fra: ... Sendt: ..." A forwarded email starts with that, and keeps its text.
  const outlook = own.search(/^(fra|from): [^\n]+\n([^\n]+\n)?(sendt|sent|dato|date): /im);
  return outlook > 0 ? own.slice(0, outlook) : own;
}

/* ---------- Dates and times ---------- */

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, maj: 5, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, dec: 12 };
const MONTH = '(jan(?:uar|uary)?|feb(?:ruar|ruary)?|mar(?:ts|ch)?|apr(?:il)?|maj|may|jun[ei]?|jul[iy]?|aug(?:ust)?|sep(?:t|tember)?|okt(?:ober)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?!\\p{L})\\.?';
const DATE_PATTERNS = [
  // 2026-12-14
  [/(?<!\d)(20\d\d)-(\d\d)-(\d\d)(?!\d)/g, (m) => [m[3], m[2], m[1]]],
  // 14. december 2026, 14th of December
  [new RegExp(`(?<![\\d.,:])(\\d{1,2})(?:\\.|st|nd|rd|th)?\\s*(?:of\\s+)?${MONTH}(?:,?\\s+(20\\d\\d)(?!\\d))?`, 'giu'), (m) => [m[1], monthNumber_(m[2]), m[3]]],
  // December 14, 2026
  [new RegExp(`(?<!\\p{L})${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d|[:.]\\d)(?:,?\\s+(20\\d\\d)(?!\\d))?`, 'giu'), (m) => [m[2], monthNumber_(m[1]), m[3]]],
  // 14/12/2026, 14.12.26
  [/(?<![\d.,/-])(\d{1,2})([/.-])(\d{1,2})\2(20\d\d|\d\d)(?![\d/-])/g, (m) => [m[1], m[3], m[4].length === 2 ? `20${m[4]}` : m[4]]],
  // 14/12, but not 24/7
  [/(?<![\d.,/-])(?!24\/7)(\d{1,2})\/(\d{1,2})(?![\d/])/g, (m) => [m[1], m[2], null]],
];

const monthNumber_ = (name) => MONTHS[name.slice(0, 3).toLowerCase()];

const WEEKDAYS = ['søndag|sunday', 'mandag|monday', 'tirsdag|tuesday', 'onsdag|wednesday', 'torsdag|thursday', 'fredag|friday', 'lørdag|saturday'];
const HOLIDAYS = [
  ['12-23', 'lillejuleaften'], ['12-24', 'juleaften(?:sdag)?|christmas eve'],
  ['12-26', '(?:2\\.?|anden) ?juledag|boxing day'], ['12-25', '(?:1\\.?|første) ?juledag|(?<!\\d\\.? ?)juledag|christmas day'],
  ['12-31', "nytårsaften(?:sdag)?|new year['’]?s eve"], ['01-01', "nytårsdag|new year['’]?s day"],
  ['02-14', "valentins?dag|valentine['’]?s day"], ['06-05', 'grundlovsdag'], ['06-23', 'sankt ?hans(?:aften)?|skt\\.? hans'],
  ['10-31', 'halloween'], ['11-10', 'mortensaften'],
].map(([date, names]) => [date, new RegExp(`(?<![\\p{L}\\d])(?:${names})(?!\\p{L})`, 'giu')]);

// Every date in the text as { day: "YYYY-MM-DD", start, end }, in reading order.
// Without a year, it's the one that puts the date closest after the email. Informal
// also finds weekdays and holidays, which mean too little in emails from companies.
function findDays_(text, mailDay, informal) {
  const found = [];
  const add = (day, m, margin) => {
    const start = m.index;
    const end = start + m[0].length;
    if (day && !found.some((f) => start - (margin || 0) < f.end && end + (margin || 0) > f.start)) found.push({ day, start, end });
  };
  const next = (month, d) => {
    const day = isoDay_(mailDay.slice(0, 4), month, d);
    return day && day < addDays_(mailDay, -60) ? isoDay_(Number(mailDay.slice(0, 4)) + 1, month, d) : day;
  };
  if (informal) {
    HOLIDAYS.forEach(([date, names]) => {
      for (const m of text.matchAll(names)) {
        const isPast = /(tak for|thanks? (you )?for|sidste|last|siden|since)\s+$/i.test(text.slice(0, m.index))
          || /^\s+(var|was)(?!\p{L})/iu.test(text.slice(m.index + m[0].length));
        if (isPast) continue;
        // A holiday is always the coming one: "nytårsdag", said in December, is next year.
        const day = `${mailDay.slice(0, 4)}-${date}`;
        add(day < mailDay ? `${Number(mailDay.slice(0, 4)) + 1}-${date}` : day, m);
      }
    });
  }
  DATE_PATTERNS.forEach(([pattern, parts]) => {
    for (const m of text.matchAll(pattern)) {
      const [d, month, year] = parts(m);
      add(year ? isoDay_(year, month, d) : next(month, d), m);
    }
  });
  for (const m of text.matchAll(/(?<!\p{L})(i morgen|tomorrow)(?!\p{L})/giu)) add(addDays_(mailDay, 1), m);
  if (informal) {
    for (const m of text.matchAll(/(?<!\p{L})(i dag|i aften|today|tonight)(?!\p{L})/giu)) add(mailDay, m);
    for (const m of text.matchAll(/(?<!\p{L})i overmorgen(?!\p{L})/giu)) add(addDays_(mailDay, 2), m);
    const today = new Date(`${mailDay}T12:00:00Z`).getUTCDay();
    WEEKDAYS.forEach((names, weekday) => {
      for (const m of text.matchAll(new RegExp(`(?<!\\p{L})(?:(sidste|forrige|last|næste|next)\\s+)?(?:${names})(?!\\p{L})`, 'giu'))) {
        if (/^(sidste|forrige|last)$/i.test(m[1] || '')) continue;
        const ahead = (weekday - today + 7) % 7 || 7;
        // "Næste lørdag", said on a Monday, is the one in next week.
        const isThisWeek = weekday !== today && (weekday || 7) > (today || 7);
        // In "lørdag d. 19. december", the date counts.
        add(addDays_(mailDay, ahead + (m[1] && isThisWeek ? 7 : 0)), m, 15);
      }
    });
  }
  return found.sort((a, b) => a.start - b.start);
}

// "Within 10 days", counted from the email
function dayIn_(text, mailDay) {
  const m = text.match(/(?<!\p{L})(?:inden for|inden|within|in|om) (\d{1,2}) (?:hverdage|dage|business days|days)(?!\p{L})/iu);
  return m ? addDays_(mailDay, Number(m[1])) : null;
}

// The coming date closest to where the pattern is, after it if possible: "renews on 20 December"
function dayNear_(text, pattern, mailDay) {
  const days = findDays_(text, mailDay).filter((d) => d.day >= mailDay);
  for (const m of text.matchAll(new RegExp(pattern.source, `${pattern.flags}g`))) {
    const end = m.index + m[0].length;
    const hit = days.find((d) => d.end > m.index && d.start <= end + 80) || days.find((d) => d.end <= m.index && d.end >= m.index - 60);
    if (hit) return hit.day;
  }
  return null;
}

// "20 Dec"
function shortDay_(day) {
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${Number(day.slice(8))} ${names[Number(day.slice(5, 7)) - 1]}`;
}

function findTime_(text) {
  const patterns = [
    /(?<!\p{L})(?:kl\.?|klokken)\s*(\d{1,2})(?:[:.](\d{2}))?(?!\d)()/iu,
    /(?<![\d:.,])(\d{1,2}):(\d{2})(?!\d)\s*([ap]\.?m\b)?/i,
    /(?<![\d:.,])(\d{1,2})()\s*([ap]\.?m\b)/i,
  ];
  const hits = patterns.map((p) => text.match(p)).filter(Boolean).sort((a, b) => a.index - b.index);
  for (const [, h, min, half] of hits) {
    let hour = Number(h);
    if (half) hour = (hour % 12) + (/^p/i.test(half) ? 12 : 0);
    if (hour < 24 && Number(min || 0) < 60) return `${pad_(hour)}:${pad_(min || 0)}`;
  }
  return null;
}

// The first date with a time next to it, skipping "cancel before..." dates.
function findAppointment_(text, mailDay, informal) {
  const days = findDays_(text, mailDay, informal);
  for (let i = 0; i < days.length; i++) {
    const { day, start, end } = days[i];
    const before = text.slice(Math.max(0, start - 45, i ? days[i - 1].end : 0), start)
      .split(/\n|[.!?] (?=\p{Lu})/u).pop(); // only this sentence
    if (day < mailDay || /afbud|afbestil|aflys|afmeld|cancel|senest|before|no later/i.test(before)) continue;
    const next = i + 1 < days.length ? days[i + 1].start : text.length;
    const time = findTime_(text.slice(end, Math.min(next, end + 60))) || findTime_(before);
    if (time) return { date: day, time };
  }
  return null;
}

// The first date shortly after a label such as "due date" or "senest".
function findLabelledDay_(text, label, earliest) {
  const days = findDays_(text, earliest);
  const every = new RegExp(label.source, `${label.flags}g`);
  for (const m of text.matchAll(every)) {
    const end = m.index + m[0].length;
    const hit = days.find((d) => d.start >= end && d.start - end <= 40 && d.day >= earliest);
    if (hit) return hit.day;
  }
  return null;
}

// "2026-12-14T13:30:00+01:00" to Copenhagen's { date, time }
function parseWhen_(value) {
  const text = String(value || '').trim();
  const local = text.match(/^(\d{4}-\d\d-\d\d)(?:[T ](\d\d:\d\d)(?::\d\d(?:\.\d+)?)?)?$/);
  if (local) return { date: local[1], time: local[2] || null };
  const moment = text && new Date(text.replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));
  if (!moment || isNaN(moment)) return { date: null, time: null };
  return { date: day_(moment), time: Utilities.formatDate(moment, TZ, 'HH:mm') };
}

const pad_ = (n) => String(n).padStart(2, '0');
const day_ = (date) => Utilities.formatDate(date, TZ, 'yyyy-MM-dd');
const today_ = () => day_(new Date());
const minutes_ = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
function addDays_(day, n) {
  return new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
}
function isoDay_(y, m, d) {
  const day = `${y}-${pad_(m)}-${pad_(d)}`;
  const date = new Date(`${day}T12:00:00Z`);
  return !isNaN(date) && date.toISOString().slice(0, 10) === day ? day : null; // no 31 February
}

/* ---------- Money and codes ---------- */

const NUMBER = '(\\d{1,3}(?:[.,]\\d{3})+(?:[.,]\\d{2})?|\\d+(?:[.,]\\d{2})?)(?!\\d)';
const CURRENCY = '(?:kr(?:oner)?(?!\\p{L})\\.?|dkk|,-|(?:us)?\\$|usd|€|eur(?:o)?(?!\\p{L})|£|gbp)';
const AMOUNT = new RegExp(`(?<![\\p{L}])(${CURRENCY})\\s*${NUMBER}|(?<![\\d.,])${NUMBER}\\s*(${CURRENCY})`, 'giu');

// Every amount in the text as { value, text: "1.249 kr" or "€9.99", before, after }
function findAmounts_(text) {
  return [...text.matchAll(AMOUNT)].map((m) => {
    const value = Number((m[2] || m[3]).replace(/[.,](?=\d{3})/g, '').replace(',', '.'));
    return {
      value,
      text: money_(value, (m[1] || m[4]).toLowerCase()),
      before: text.slice(Math.max(0, m.index - 50), m.index),
      after: text.slice(m.index + m[0].length, m.index + m[0].length + 30),
    };
  }).filter((a) => a.value > 0);
}

function money_(value, currency) {
  const sign = /\$|usd/.test(currency) ? '$' : /€|eur/.test(currency) ? '€' : /£|gbp/.test(currency) ? '£' : null;
  if (sign) return `${sign}${Number.isInteger(value) ? value : value.toFixed(2)}`;
  return `${String(Math.round(value)).replace(/\B(?=(\d{3})+$)/g, '.')} kr`;
}

// What something costs: the amount called a price, or else the first that isn't a fee.
function findPrice_(text) {
  const amounts = findAmounts_(text).filter((a) => !/gebyr|udebliv|no-?show|\bfee|depositum|deposit|rabat|discount/i.test(a.before + a.after));
  return amounts.find((a) => /pris|price|total|i alt|beløb/i.test(a.before)) || amounts[0] || null;
}

// "From 79 kr to 99 kr"
function findNewPrice_(text) {
  const amounts = findAmounts_(text);
  return amounts.find((a) => /(?<!\p{L})(til|to|new price[^\d]{0,15}|nye? pris[^\d]{0,15})\s*$/iu.test(a.before)) || findPrice_(text);
}

function findBillAmount_(text) {
  const amounts = findAmounts_(text);
  const named = amounts.find((a) => /(at betale|skal betales|til betaling|beløb|skyld\p{L}*|amount due|total|i alt|to pay|balance|saldo|outstanding)[^\d\n]{0,30}$/iu.test(a.before));
  return named || amounts.sort((a, b) => b.value - a.value)[0] || null;
}

function findCode_(text) {
  const m = text.match(/(?:afhentnings?kode|hentekode|udleveringskode|pinkode|pin|kode|(?:pick-?\s?up|collection)\s+code|code)(?!\p{L})(?:\s+(?:er|is))?\s*[:#-]?\s*((?=[A-Z-]*\d)[A-Z\d][A-Z\d-]{2,11})(?![\p{L}\d])/iu);
  return m ? m[1].toUpperCase() : null;
}

/* ---------- Addresses ---------- */

const STREET_END = '(?:gade|vej|allé|plads|pladsen|stræde|torv|torvet|boulevard|brygge|vænge|kaj|gården|parken|bakke|havn|vold|voldgade)';
const ADDRESS = new RegExp(
  "(?<![\\p{L}\\d])(\\p{Lu}[\\p{L}.'’-]*(?: \\p{L}[\\p{L}.'’-]*){0,3}) (\\d{1,3} ?[A-Z]?)(?!\\d|\\p{L}|[:.]\\d)"
  + '(?:,? *(?:st|kld?|\\d{1,2})\\.? *(?:sal)?\\.?,? *(?:tv|th|mf)?\\.?(?![\\p{L}\\d]))?' // floor and door
  + '(?:[\\s,]*(?:DK-?)?((?!20(?!00))[1-9]\\d{3}) (\\p{Lu}\\p{L}+(?: (?:NV|SV|NØ|[NSVØKC])(?!\\p{L}))?))?', 'gu');

// The first Danish street address, like "Jægersborggade 20, 2200 København N"
function findAddress_(text) {
  for (const m of String(text || '').matchAll(ADDRESS)) {
    const [, words, number, postcode, city] = m;
    const street = streetName_(words);
    // Without a postcode, it has to look like a street name.
    if (!postcode && !new RegExp(`${STREET_END}$`, 'iu').test(street)) continue;
    const house = `${street} ${number.trim()}`;
    return postcode ? `${house}, ${postcode} ${city}` : house;
  }
  return null;
}

// "Salon Saks Jægersborggade" to "Jægersborggade", but keep "Gammel Kongevej"
// and "H.C. Andersens Boulevard".
function streetName_(words) {
  const list = words.split(' ');
  const last = list[list.length - 1];
  if (new RegExp(`^${STREET_END}$`, 'iu').test(last)) return list.slice(/\./.test(list[list.length - 3] || '') ? -3 : -2).join(' ');
  if (!new RegExp(`${STREET_END}$`, 'iu').test(last)) return words;
  const keep = /^(gammel|gl\.?|ny|nye|store|st\.?|lille|ll\.?|nørre|sønder|øster|vester|sankt|skt\.?|kongens|dronning|bag)$/i;
  return list.slice(keep.test(list[list.length - 2] || '') ? -2 : -1).join(' ');
}

/* ========== Small helpers ========== */

// A short, stable fingerprint (cyrb53).
function hash_(text) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const ch of String(text)) {
    const c = ch.codePointAt(0);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
