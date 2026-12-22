# Setup

## 1. Turn on GitHub Pages

1. Open the repo on github.com and go to **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Set **Branch** to `main` and the folder to `/ (root)`, then press **Save**.
4. Wait a minute or two and reload the page. The app's address appears at the top:
   `https://<your-username>.github.io/<repo-name>/`
5. Open that address in Safari on the iPhone. The app first says what it wants your location for; press
   **Use my location**, and then allow it.

After a new push, the site can take up to 10 minutes to show the change. The app downloads it in
the background when you open it or come back to it. Then it reloads by itself, or shows **New
version · Tap to update** while you have a card open.

### If location doesn't work

- **Settings → Privacy & Security → Location Services**: on, with **Safari Websites**
  set to **While Using the App** and **Precise Location** on.
- In Safari, open the page menu in the address bar → **Website Settings → Location → Allow**.

### Missions that finish by themselves

While the app is open, a mission of today completes by itself once you're within 100 m of it. The card that
shows has **Undo** for 10 seconds, and after that you can still undo it in the list. One that you undid
doesn't complete by itself again that day.

- Within 300 m, the map says how far it is ("240 m away"), with a dashed circle of 100 m around it.
- "GPS not precise" means that **Precise Location** is off for the app. Then nothing completes by itself.
- It can't work while the app is closed. Open it when you're there.
- Your position never goes to the script. The map downloads the streets around you from OpenFreeMap, like any map. The
  search gets it to about a kilometre, and openrouteservice gets where a route begins (section 6).

## 2. Connect Gmail with Google Apps Script

A small script in your own Google account reads your errand emails every 30 minutes and
hands the app its missions. It's free and takes about 10 minutes, easiest on a computer.

### Create the script

1. Open `apps-script/Code.gs` in this repo on github.com and press **Copy raw file**.
2. Go to [script.google.com](https://script.google.com) and press **New project**. Click
   the name at the top and call it `Missions`.
3. Delete what's in the editor, paste the file, and press **Save**.

### Run the setup

1. In the menu next to **Debug**, choose `setup`, then press **Run**.
2. Google asks for permission. Press **Review permissions** and pick your account.
3. You'll see "Google hasn't verified this app". That's normal for a script you made
   yourself: press **Advanced → Go to Missions (unsafe)**. If there are checkboxes, tick
   them all, then continue.
4. Wait for **Setup is done** in the log below the code. This can take a few minutes.
5. Copy your secret key from **Project Settings** (the gear) **→ Script Properties → KEY**. The log
   never shows it, because Google keeps logs for a while.

Gmail only has one permission for scripts like this one, so Google's screen says it can
read, send and delete email. The script only searches and reads. It also asks to see your
email address, to tell your own replies from your friends'.

Google Drive is the same: there is no permission for one folder, so the screen says it can see, change
and delete all your files. The script only uses the folder it makes itself, **Missions images**, for the
images of your character and the skyline. Without this permission, everything but the images works.

`setup` creates the key and the 30-minute trigger. To change the key later, see "Change the key"
below.

### Put it online

1. Press **Deploy → New deployment**. Next to **Select type**, press the gear and choose
   **Web app**.
2. Set **Execute as** to **Me** and **Who has access** to **Anyone**. Not "Anyone with a
   Google account": the app couldn't get in. The key is what protects your data.
3. Press **Deploy** and copy the **Web app URL**. It ends in `/exec`.

### Test it

Open these in a private browser window:

- The URL on its own: `{"ok":false,"error":"unauthorized"}`
- The URL with `?key=` and your key after it: `{"ok":true,...}` and your missions

That second address holds everything needed to read your missions. Don't share it, and
never put it in this repo.

### Connect the app

1. Get the second address onto your phone, for example with a note to yourself.
2. Open the app. The first time, it asks for the address. After that, it's under
   **Missions → Settings** (at the bottom of the list) **→ Connection**.
3. Paste the whole address in the first field and leave the key empty. The app takes the
   key out of it. Press **Connect**.
4. Delete the note, also from **Recently Deleted**.

Fill in your **Home address** too, with the postcode. It puts your safehouse on the map, where
bills and everything else without a place wait for you. You can do this later under
**Settings → Me**, which also tells you if the address was found.

The settings are a pause menu with a page per subject: Me, Cash, Heists, Map, Radio, Safehouse, Looks and Connection. An orange
dot means that a page needs attention. A page with a **Save** button shows it as soon as you change something; the others save at
once. Go back with the round button, or swipe from the left edge. **Switch to the demo** is at the bottom of the menu; **Connect my
own game** is there in the demo.

**Settings → Me** also has your **Office address**, **My job** and your **Character name**, and **Settings → Looks** the images, see
"Your character" below.

Your real game starts fresh. The demo keeps its own.

Use the app from your home screen, where it opens full screen: open its address in Safari, press
**Share → Add to Home Screen**, and leave **Open as Web App** on if you see it. The icon is called **CPH Vice** under it, and the app's own name in the browser is CPH Vice too.

Safari and the home screen app each need to be connected once. After that they show the same
game, because your cash and finished missions are saved in the script.

When there is news, it shows one screen at a time as you open the app: your payday, payments that cleared, BUSTED, the
weekly recap, a hit on a loan shark, a heist, and job offers. With three or more you can tap **Skip all**; they come back the next time you open it.

### See some missions right away

Your calendar and reminders come with the iOS Shortcut in section 3. Before you make it, run
`addTestMissions` in the script editor for a few made-up reminders and events. Reload the page, or close and reopen the app, to see them. Run `removeTestMissions` when you're done.

### If something doesn't work

Run `checkSetup` in the script editor. It tests each part and lists the errands it found
in your email.

| Problem | Fix |
| --- | --- |
| The app says "No answer" | Check that access is set to **Anyone**, and that the address ends in `/exec`, not `/dev` |
| "Wrong key" | Copy `KEY` again from Script Properties, without spaces |
| An email is missing, or isn't an errand | Run `explainEmails`. It logs every email from the last 14 days: what it became, or why it was skipped, and which missions are left in the end. Then adjust the rules at the top of the script, and raise `RULES_VERSION` by one |
| A reminder or calendar event is missing | Run `explainSync`. It logs everything from the last Missions Sync and every email from today: shown, upcoming, hidden, merged or skipped, and why. The log shows your titles and senders, so don't share it |
| "Not all images are in your Google Drive yet" | Run `checkSetup` in the script editor and allow Google Drive. Then deploy a new version, and open the app again |
| A mission has no blip | The app looks new addresses up about one a second. "Not on the map" means it couldn't find the place, or the mission's address is incomplete. On a trip, it only looks in and around the city in the trip's title ("In Lisbon"), and a street or a full name helps. Or tap **Find the place** on its card and choose it yourself |
| "Too many requests" | The script takes 60 a minute. Wait a minute. If it stays, look for a shortcut that keeps running |
| The key leaked | Run `newKey`, and then `removeOldKey`. The old key stops at once, so put the new one everywhere. See "Change the key" |

### Change the key

Do this once in a while, or when somebody may have seen the key.

1. In the script editor, choose `newKey` in the menu next to **Debug** and press **Run**. The old key
   keeps working for **7 days**, so nothing stops.
2. Copy the new one from **Project Settings → Script Properties → KEY**, and get it onto your phone.
3. Put it in all of these:
   - **The app**, in each browser you use: **Missions → Settings → Connection → Secret key**, then **Save**. You can
     also paste the whole address with `?key=` in the first field.
   - **Missions Sync**, **Missions Sleep**, **Missions Purchase**, **Missions Revolut**, **Missions MobilePay** and **Missions Messages** (each
     app's automation): tap the URL and replace what comes after `?key=`. Do this
     by hand, not with **Describe a change**.
   - **Missions Morning**, only if you put the address in there yourself.
4. Run Missions Sync and Missions Sleep once, and open the app. Missions Purchase shows up after your next
   purchase, Missions Revolut and Missions MobilePay after their next notification, and Missions Messages after the next message.
5. Run `checkSetup`. Under **Old key** it says what used the old one, and when. If something used it after
   step 3, it still needs the new one.
6. Run `removeOldKey`, or wait: the old one stops by itself.

Until then, an app with the old key says "Your old key stops Mon 21 Dec".

**If the key leaked,** run `newKey` and right after that `removeOldKey`. The app and the shortcuts then
stop until they have the new key.

`checkSetup` also counts requests with a wrong key. A few are normal. Many means that somebody knows the
address of your script and is guessing. They can't guess a key of 40 characters, and you can't be locked
out by it. To stop them, make a new deployment and archive the old one; that gives a new address.

### Update the script later

Paste the new file over the old one and save. Run `checkSetup` once: if the new version needs another
permission, Google asks for it here. Press **Review permissions**, pick your account, **Advanced → Go to
Missions (unsafe)**, tick everything, and continue. Then press **Deploy → Manage deployments →
pencil → Version: New version → Deploy**. Don't make a new deployment, because that gets
a new address.

Is there more than one deployment in that list? Archive the ones you don't use. Each keeps running the
old version of the script at its own address.

### What goes where

- Your emails stay in Google. The script keeps only the errands it found, in its own
  Script Properties. A friend's first name can be part of one, as in "Dinner with Alex".
- Your home address is in your phone's browser and in the script (Script Properties →
  `HOME`), never in this repo. To delete it, empty the field in **Settings → Me** and save.
- To find a place on the map, also your home, your phone sends its address to
  [Photon](https://photon.komoot.io), or to [Nominatim](https://nominatim.org) if Photon
  can't help. Both are free and use OpenStreetMap data. Nothing else about the errand is
  sent, and for your home not the floor or the door. For a mission on a day of a trip they also get the trip's city.
- The script also keeps your game: which missions you finished, by id, when, and for how
  much. That makes it the same in every browser, and the 7:00 notification leaves them out.
- Your office address (`OFFICE`), your character's name (`NAME`) and your hours of sleep
  (`sleep:` and the date) are in Script Properties too. Your office is looked up on the map like
  your home.
- Your job (`JOB`) is in Script Properties too, and never in this repo. With it, the script also keeps
  which subjects your work email sent you, as codes that can't be read back.
- Your character, skyline and name images are in your Google Drive, in the folder **Missions images**, exactly
  as you picked them. Nobody else can see that folder. An image you replace or remove goes to the bin.
- Your cash is in Script Properties too, and never in this repo: your monthly payments (`COSTS`), and one
  `money:` entry for each purchase, salary and change of your savings. They are forgotten after about 70
  days, when they no longer count. Your heists are there as `heist:`, and what you put in one is kept until it's over. Your loan sharks are there as `shark:`, with their names and what you owe. `checkSetup` never shows an amount.
- Your phone's browser keeps the script's address, the key, your addresses, your cash, your character's name
  and images, the last list and the places it found. **Settings → Connection → Forget this connection** (tap it twice) removes them.

### Flights, trips and places

- Fill in your home address in the app. Without it, a flight says when to be at the airport
  instead of when to leave home.
- Put a trip in your calendar as an all-day event called "In Lisbon" or "Trip to Lisbon". Give it
  the right last day, because that is when the "After your trip" notes stop.
- To add a station or another place, copy a line in `KNOWN_PLACES`, at the top of the script.

### Your character

Everything here is optional, under **Missions → Settings**: the first three on the page **Me**, the images on **Looks**.

- **Office address**, with the postcode. It puts your office on the map, in a muted colour. Tap it to see
  when your next shift is. If the address can't be found, the menu says so in orange, and the page in red. Every working day has a "Clock in" mission that pays after
  17:00. It's at home, until you open the app near the office between 7:00 and 18:00. Then it's at the
  office for the rest of the day. The app can't see where you are while it's closed.
- **Character name**, shown under the portrait.
- **My job**: your employer and the part after the @ in your work email, like `Company, company.com`.
  Only meetings that have to do with it are work. The ones with a bank, a pension fund and so on are
  appointments. Work without a place of its own is at your office on the map.
- **Skyline images**, for sunrise, day, sunset and night. The app follows the real sun in Copenhagen.
  Until you add them, it draws a skyline itself.
- **Character images**, one for each body. Press a tile and pick a photo. Upright images of 2:3
  fit best, with the head near the top but not against it. A PNG without a background is best: the
  skyline shows behind it. The app cuts a plain, nearly black background (`#0d0a14`) away by itself.
  Anything else stays as it is, and covers the skyline.
  A body without an image keeps its silhouette.
- **Name image**: your name as lettering, shown on the Character tab instead of the text. A see-through PNG is
  best, at least 261 pixels wide. It's shown exactly as wide as the stars. An empty edge around the letters is cut off on the phone. You can also put it in the **Missions images** folder of your Google Drive yourself, as `name.png`
  (or `.jpg` or `.webp`): the script finds it when `checkSetup` runs, and otherwise within 30 minutes. It has
  to be the folder the script made, the one with your other images. To change it, replace the file there.
  Without it, the Character tab shows your character name.

Images are saved on your phone right away, at full quality (at most 15 MB each). They go to your Google
Drive when the settings close, so keep the app open for a moment. You only do this once.

There is no "Clock in" during a trip, on Danish public holidays, on 5 June, 24 and 31 December, or on
a day with an all-day event called "Ferie", "Day off", "Fri" or "Syg". To change the hours, the
weekdays or the extra days off, edit `WORK` and `EXTRA_DAYS_OFF` at the top of the script.

For your sleep, make the **Missions Sleep** shortcut in section 3. Without it, the app asks.

### Your cash

The **Character** tab shows your real money in kroner: what you can spend until payday, and your savings (the
vault). The Map and Missions tabs show what you can spend at the top right. Tap the number for the Cash screen.
There is no fake money any more: missions raise your stats, and your cash only changes with real money.

1. Update the script first, see "Update the script later". Until then, the Cash screen says that your cash
   is only on this phone.
2. Press **Set your cash** and type what is on your Revolut and Danske accounts together now. Spendable is
   always both balances combined. Later, **Correct it** does the same, for example after a bank transfer,
   or when the rate of a purchase abroad was a bit off. When Missions Revolut has sent a balance, there is a button
   that fills in what is on Revolut, kroner and other currencies together. Add what's on Danske to it.
3. Press **Update** next to the vault and type your savings.
4. Press **Add your monthly payments**, or go to **Missions → Settings → Cash**. Each has a name,
   an amount, and when:
   - **I pay it**: a mission every month, due the day before payday. It's in the list from 3 days before, and
     always on the Cash screen. **Done** takes the amount off your cash.
   - **Day 1** to **Day 31**: it comes off your cash by itself on that day. In a shorter month, that's the
     last day. A receipt for it only clears its mission, and never takes it off again. When you pay it with Apple Pay or
     Revolut, that purchase counts and the payment doesn't. If the store has another name, the app asks once:
     **Was this your … payment?** After a **Yes**, it knows that store. **Undo** is under **This month's missions**.

**Payday** is the 25th, or the last business day before it when banks are closed on the 25th: a weekend, or a
Danish bank closing day (1 January, Maundy Thursday, Good Friday, Easter Monday, Ascension Day and the Friday
after it, Whit Monday, 5 June, and 24, 25, 26 and 31 December). In December that is usually the 23rd. Change
`PAYDAY` at the top of the script, and `payday` in `js/config.js`. On payday, the app asks for your salary once. Your cash
starts again from there, minus what you spent since the start of that day. Did it come early? From 5 days
before, the Cash screen has **Enter salary**.

**Undo** on the Cash screen takes back the last change, and then the one before it.

**Payments clear themselves.** A mission from an email about a bill, a debt, a subscription or a failed payment
("Fix your … payment", "Settle your … debt") finishes by itself:

- **By Apple Pay:** a purchase at the same store, within 2 kr of the mission's amount (or any amount, when the
  mission has none). "SOUNDCLOUD.COM" is the same as "SoundCloud", and ApS, A/S, AB and the like don't matter. The
  purchase took the money already, so nothing comes off twice. When two missions could fit, neither clears.
- **By a receipt in your email:** a payment confirmation or receipt from the same sender, from after you updated
  the script. It takes the amount in the email off your cash once. When the same payment also comes through Apple
  Pay within 3 days, it counts once. A receipt from another address (such as Stripe's) counts when the store and the
  amount are the same.
- **Your bank calls the company something else?** A failed payment also clears when the purchase is exactly its amount,
  in the same currency, within 3 days after the email. When two failed payments fit, the app asks which one it was.
  Two emails about one failed payment within a day, such as one from the company and one from Stripe, are one mission.
- **Paid before the script saw the email?** It reads your email every 30 minutes. When you paid "Fix your … payment"
  in the meantime, the mission clears at that scan.

A payment that clears gives **+3 Respect**, or **+5** when it was overdue; then it stops giving a wanted star. The
next time you open the app, a **Payments cleared** card shows what cleared while you were away. Each one has
**Undo** on the Cash screen, under "This month's missions": the mission is open again, any money comes back, and it
won't clear by itself again. A payment you make yourself, such as a bank transfer, stays a mission with **Done**.
The script only keeps the store, the amount, the time and which mission, never the email.

The number turns orange at 7,500 kr or less. Change `low` in `js/config.js`.

**Money to and from friends.** What you get with MobilePay goes onto your cash by itself, once you have made **Missions
MobilePay** (section 3). It's in the list of purchases, "+345 kr · from Robin", with **Undo**.

- **A request** in MobilePay becomes a mission for today, "Pay Robin 140 kr".
- **Finishing a mission about paying a person** ("Pay Robin 140 kr", "Pay back the loan 900 kr", also a reminder) asks **Take
  140 kr off your cash?** Press **Already done** when the money is off already, for example after **Correct it** or when Revolut
  told about it. There has to be one amount in kroner in the title. It doesn't ask for monthly payments, bills and other payments from
  your email, or a store you paid before. Undoing the mission gives the money back.
- **A reminder about money you're waiting for** ("Check that 345 kr arrived", "Get 345 kr from Robin") finishes by itself when
  exactly that amount comes in. When two reminders have the same amount, the one with the friend's name does.
- **By hand:** press **Friends** on the Cash screen, then **Got money** or **Sent money**. Use it for what you send with MobilePay,
  because that never comes off by itself.

For your purchases, make **Missions Purchase** and **Missions Revolut** in section 3.

### Your heists

A heist is something big you save for. Update the script first, then go to **Missions → Settings → Heists → Plan a heist**:

1. Give it a name, a target in kroner and a deadline. The app suggests a cut per payday; **Use it**, or type your own.
2. Turn on **Payday cut is automatic** if you have a recurring transfer to your savings. The cut then goes in the take on
   every payday and off your spendable cash, by itself. Without it, the PAYDAY banner asks you to **Fund the heist**.
3. Add the prep steps, with a day and an estimate if you know them. Put the store in the title ("Book Hotel Bellavista"):
   a payment there of about that amount then finishes the step by itself, and what you paid counts for the take.
   **Paid from the savings pocket** is for what you pay with money that is already in the take.

The heist is on the Character tab under the radio, and on the Cash screen under the vault. Tap it for the board, where you
can add to the take or correct it (it then asks if the difference goes back in your spendable cash). A second heist waits until the first is over. To stop one, remove it in **Settings → Heists** (tap twice, then **Save**);
what you put in stays off your spendable cash, so press **Correct it** on the Cash screen if you move it back.

### Your loan sharks

A loan shark is a debt that you beat like a boss: every payment is a hit, and his health is what you still owe. Update the script first
(see "Update the script later"), then go to **Missions → Settings → Heists → Add a loan shark**:

1. **Name:** the lender, as the name is on your bank account or card. A purchase with that name is then a hit by itself.
2. **What I owe now,** in kroner, and the **Monthly fee in %** (0 if there is none).
3. **Monthly instalment** without the fee, and its day. Leave **The instalment goes out by itself** on for a direct debit. Turn it off if you
   transfer it yourself: then it's a mission. If the instalment is also under Settings → Cash, you can leave it there: it counts once.
4. **Extra hit each payday:** what you want to pay on top. On payday the app asks if you'll do it.

The first instalment that counts is the one after today. Press **Save**.

His card is on the Character tab, in the place of your heist, and on the Cash screen. Tap it for his board:

- **Hit him:** what you paid today. It comes off your spendable cash. You transfer the money yourself, the app never does.
- **Correct it:** what you owe now, for when the fee or a payment was a bit different. Your cash stays the same.
- **It failed,** next to an instalment that went out by itself: you get the money and the debt back, and it's a mission until you pay it.
- **Undo** gives back both the money and his health.

On payday you get "Hit him with ...?". **Yes** only plans it: pay him within 3 days and tap **Hit him**, or tick off the mission. **Not this month**
moves the date he goes down, and shows how much. A missed instalment gives 2 stars from the day after, and a third after 7 days. A hit that you said yes to
and didn't make gives one.

Your heist is paused until he's at 0: no cuts, and it doesn't fall behind. Its prep steps stay on your list. The fee and the dates are estimates.

## 3. Reminders, calendar, sleep, purchases, Revolut, MobilePay, messages and the 7:00 notification

You make eight shortcuts in the **Shortcuts** app on your iPhone.

| Shortcut | What it does | Runs |
| --- | --- | --- |
| **Missions Sync** | Sends your reminders and the coming week of your calendar to the script, and completes the reminders you finished in the app | When another shortcut runs it, or by hand |
| **Missions Sync Automation** | Runs Missions Sync, without showing anything | Every 15 minutes from 7:00 to 23:00, and when you close Reminders, Calendar or the Claude app |
| **Missions Morning** | Runs Missions Sync and shows "4 missions today · 2 wanted stars" | At 7:00 |
| **Missions Sleep** | Sends last night's sleep from Apple Health to the script | When you close Reminders, Calendar or the Claude app |
| **Missions Purchase** | Sends a purchase to the script, which takes it off your cash and clears a payment mission for the same store | When you pay with Apple Pay, with a Revolut or Danske card |
| **Missions Revolut** | Sends a Revolut notification to the script. A payment comes off your cash like a purchase, the rest is ignored | When a Revolut notification comes in |
| **Missions MobilePay** | Sends a MobilePay notification to the script. Money from a friend goes onto your cash, a request becomes a mission, the rest is ignored | When a MobilePay notification comes in |
| **Missions Messages** | Lets Apple's model read a message on your iPhone, and sends only its one-line verdict, the sender and the app to the script | When a notification of WhatsApp, Messages, Instagram or Messenger comes in |

You open the app itself from its home screen icon (see "Connect the app" above). It gets the
newest missions from the script every time you open it. So a new reminder is in the app after
the next sync, and a reminder you finish in the app is completed on the phone after the next one.

First paste the newest `Code.gs` and deploy it as a new version (see "Update the script
later" above).

### The quick way: "Describe a shortcut" (iOS 27)

On an iPhone with Apple Intelligence, press **+** in the Shortcuts app, describe what you want,
and check what it made. The texts below are examples; use your own words if they don't work. It
does better with small steps, and it can leave one out without telling you, mostly steps with
dates. To add or fix something, open the shortcut and use **Describe a change**.

Can't use this, or is something wrong? Every step is also written out under "The manual way".

#### Missions Sync

Create it:

> Create a shortcut called Missions Sync. Find all reminders that are not completed. For each one,
> make a dictionary with the keys title, due, created, notes, location and completed, from its
> title, due date, creation date, notes, location and whether it is completed. Write both dates in
> ISO 8601 format with the time included.

Then describe these changes, one at a time:

> Below that, find all calendar events that start between the start of today and 8 days after it.
> For each one, make a dictionary with the keys title, start, end, allDay, notes and location. Write
> the start and end dates in ISO 8601 format with the time included.

> Below that, use Get Contents of URL with the method POST and a JSON request body with two text
> fields: reminders, with the results of the first repeat, and events, with the results of the
> second repeat. As the very last action, add Stop and Output with Contents of URL.

Leave the URL empty for now. Your key goes in at the very end: a description can be handled on Apple's
servers, maybe together with the shortcut as it is then. Add the last part, which completes your
reminders:

> Keep all existing actions exactly as they are. Just above the last action, Stop and Output, add
> Get Dictionary Value to get the value for the key completeReminders from Contents of URL. Below
> it, add a Repeat with Each that goes through that value. Inside the repeat, get the value for the
> key title from Repeat Item and save it in a variable called Done Title. Then get the value for the
> key created from Repeat Item and save it in a variable called Done Created.

> Inside the repeat you just added, after Done Created is saved, add Find Reminders with two filters
> that must both match: Title is Done Title, and Is Completed is No. Below it, still inside that
> repeat, add a second Repeat with Each that goes through the reminders it found.

> Inside the second repeat, add a Text action that contains only the Creation Date of Repeat Item 2,
> in ISO 8601 format with the time included. Below it, add an If action: if that text is exactly
> Done Created, use Edit Reminder to set Is Completed to Yes for Repeat Item 2. Otherwise do
> nothing. Keep Stop and Output with Contents of URL as the very last action, outside all repeats.

Now tap the URL in **Get Contents of URL**, and paste your web app address with `?key=` and your key
after it, by hand. To describe another change later, take the key out first and put it back after.

Before you press play, compare the result with steps 1 to 18 of the manual way, and check these
above all:

- All dates are **ISO 8601** with **Include ISO 8601 Time** on.
- `reminders` and `events` each have the results of the right repeat.
- **Find Reminders** near the end has both filters, with `Done Title` in the first.
- The **If** is there, and **Edit Reminder** is inside it. Without it, the wrong reminder could be
  completed.

Then test it as described in "Test Missions Sync" below.

#### Missions Sync Automation

> Create a shortcut called Missions Sync Automation that runs the shortcut Missions Sync and shows
> nothing. Run it automatically every 15 minutes between 7:00 and 23:00, and every time I close
> Reminders, Calendar or Claude.

Leave out the Claude app if you don't use it to make reminders or events. Check that the
automations are turned on, that they run without asking first, and that Missions Sync Automation
has no **Show Notification** or **Show Result**.

#### Missions Morning

> Create a shortcut called Missions Morning that runs the shortcut Missions Sync, gets the value for
> the key text from its result, and shows that as a notification with the title Missions. Run it
> automatically every day at 7:00.

#### Missions Sleep

This is a separate shortcut, because iOS doesn't let a shortcut read Health while the iPhone is
locked. In Missions Sync, that could stop your reminders and the 7:00 notification too.

Create it:

> Create a shortcut called Missions Sleep. Find all health samples where the type is Sleep and the
> start date is in the last 2 days. Don't limit how many. For each one, make a dictionary with the
> keys start, end and value, from its start date, its end date and its value. Write both dates in ISO
> 8601 format with the time included.

Then describe this change:

> Keep all existing actions exactly as they are. Below the repeat, use Get Contents of URL with the
> method POST and a JSON request body with one text field: sleep, with the results of the repeat. As
> the very last action, add Stop and Output with Contents of URL.

Leave the URL empty, and describe the last change:

> Keep all existing actions exactly as they are. Run this shortcut automatically, without asking and
> without a notification, every time I close Reminders, Calendar or Claude.

Now tap the URL and paste the same address as in Missions Sync, with `?key=` and your key, by hand.
Compare it with the manual steps below, then see "Test Missions Sleep".

It asks for 2 days and not for 24 hours, because in the evening the last 24 hours no longer include
the moment you fell asleep. The script only counts last night.

Press play once in each of these four, and allow everything it asks for. Missions Purchase, Missions Revolut, Missions MobilePay and Missions Messages have their own steps below.

### The manual way

Use this if you can't describe a shortcut, or to check one. Names in the Shortcuts app can differ a
little between iOS versions.

#### Missions Sync, step by step

Open **Shortcuts**, press **+**, and name it `Missions Sync`. Add these actions in order,
using the search field at the bottom.

**Your reminders**

1. Add **Find Reminders**. Press **Add Filter** and make it say **Is Completed** is **No**
   (on some versions: **Is Not Completed**). Leave **Limit** off.
2. Add **Repeat with Each**. It should say "Repeat with each item in **Reminders**".
3. Inside the repeat, add **Dictionary**. Press **Add new item → Text** for each line below.
   For the value, press **Select Variable** or pick **Repeat Item** above the keyboard, then
   tap the blue **Repeat Item** and choose the detail.

   | Key | Value: Repeat Item → |
   | --- | --- |
   | `title` | Title (or Name) |
   | `due` | Due Date |
   | `created` | Creation Date |
   | `notes` | Notes |
   | `location` | Location, if it's in the list. Otherwise skip this line |
   | `completed` | Is Completed |

4. Tap the blue **Due Date**, set **Date Format** to **ISO 8601**, and turn on **Include ISO
   8601 Time**. Do the same for **Creation Date**.

**Your calendar**

5. Below **End Repeat**, add these three actions. They get today and the 7 days after it, so
   that upcoming appointments show up greyed out on the map:
   - **Adjust Date**: **Get Start of Day** of **Current Date**
   - **Adjust Date** again: **Add 8 days** to the first **Adjusted Date**
   - **Find Calendar Events** with the filter **Start Date** **is between** the first and the
     second **Adjusted Date**. To leave out a calendar, such as birthdays, add a filter on
     **Calendar**.

   If you can't get that to work, use the filter **Start Date** **is today**. Then only
   upcoming plans from your email show up, not the ones from your calendar.
6. Add another **Repeat with Each**, for **Calendar Events**.
7. Inside it, add a **Dictionary** with these Text items:

   | Key | Value: Repeat Item → |
   | --- | --- |
   | `title` | Title |
   | `start` | Start Date, as ISO 8601 with time |
   | `end` | End Date, as ISO 8601 with time |
   | `allDay` | Is All Day |
   | `notes` | Notes |
   | `location` | Location |

   Two more are optional. They help to tell your own job from other meetings, if your version of
   Shortcuts has them: `organizer` (Organizer) and `calendar` (Calendar). Nobody has tried these yet.

**Send them**

8. Below the second **End Repeat**, add **Get Contents of URL**. As the URL, paste your web
   app address with `?key=` and your key after it: the same address you pasted into the app.
9. Press the arrow next to it. Set **Method** to **POST** and **Request Body** to **JSON**.
10. Add two fields of type **Text**:
    - `reminders`, with the **Repeat Results** of the first repeat
    - `events`, with the **Repeat Results** of the second repeat

    Both variables look the same. Use **Select Variable** and tap the one under the right
    **End Repeat**.

**Complete what you finished in the app**

The answer has a list called `completeReminders`, with the title and creation date of every
reminder you finished or dropped in the app. These steps look each one up and complete it. If
you already have a working Missions Sync, put them above its last action, **Stop and Output**.

11. Add **Get Dictionary Value**: get **Value** for `completeReminders` in **Contents of URL**.
12. Add **Repeat with Each**, for that **Dictionary Value**.
13. Inside the repeat, add these four actions:
    - **Get Dictionary Value**: **Value** for `title` in **Repeat Item**
    - **Set Variable**: name it `Done Title`
    - **Get Dictionary Value**: **Value** for `created` in **Repeat Item**
    - **Set Variable**: name it `Done Created`
14. Still inside, add **Find Reminders** with two filters: **Title** **is** `Done Title`, and
    **Is Completed** is **No**. Set it to match **All** of them.
15. Still inside, add a second **Repeat with Each**, for those **Reminders**. Its item is called
    **Repeat Item 2**.
16. Inside the second repeat, add **Text** with only **Repeat Item 2 → Creation Date**, as ISO
    8601 with time, exactly like in step 4.
17. Below it, add **If**: **Text** **is** `Done Created`. Inside the If, add **Edit Reminder**: set
    **Is Completed** of **Repeat Item 2** to **Yes**. Leave **Otherwise** empty.
18. At the very bottom, below all repeats, add **Stop and Output**, with **Contents of URL**.

Don't skip the **If**. It makes sure that only the right one is completed when two reminders
have the same title.

#### Missions Sync Automation, step by step

1. Make a new shortcut called `Missions Sync Automation`, with one action: **Run Shortcut**, set to
   **Missions Sync**.
2. On iOS 27, find **Automation** in the list of actions and add these to the same shortcut. They
   go to the top:
   - The time of day, every 15 minutes from 7:00 to 23:00
   - The app trigger, for when **Reminders**, **Calendar** and **Claude** are closed
3. On iOS 26 or older, automations are separate. Go to the **Automation** tab, press **+**, and
   choose **App**. Pick the three apps, choose **Is Closed** and **Run Immediately**, and turn
   **Notify When Run** off. Press **Next** and choose **Missions Sync Automation**. **Time of Day**
   can't repeat every 15 minutes there, so add it for a few fixed times instead.

#### Missions Morning, step by step

Make a new shortcut called `Missions Morning`:

1. Add **Run Shortcut** and choose **Missions Sync**.
2. Add **Get Dictionary Value**: get **Value** for `text` in **Shortcut Result**.
3. Add **Show Notification**, with **Dictionary Value** as its text. Title: `Missions`.
4. Press play once, and allow everything it asks for.

Then let it run every morning.

**On iOS 26 or older**

1. Go to the **Automation** tab, press **+**, and choose **Time of Day**.
2. Set it to **07:00** and **Daily**. Choose **Run Immediately** and turn **Notify When Run**
   off, then press **Next**.
3. Choose **Missions Morning** under your shortcuts.

**On iOS 27**

1. Open **Missions Morning**, press **Edit → Automation**, choose **Time of Day**, and set it
   to 07:00, daily.
2. Press the info button, then **Privacy**, and turn on **Allow Running When Locked**.

To test it, set the time to two minutes from now, lock the phone, and wait. Then set it back
to 07:00.

The number leaves out missions you finished in the app, also yesterday's. Tapping the
notification opens Shortcuts, not the app; Apple doesn't let us change that.

#### Missions Sleep, step by step

Make a new shortcut called `Missions Sleep`:

1. Add **Find Health Samples**. Set the type to **Sleep** (it can be called **Sleep Analysis**). Add
   the filter **Start Date** **is in the last** **2 days**. Leave **Limit** off.
2. Add **Repeat with Each**, for those **Health Samples**.
3. Inside it, add a **Dictionary** with these Text items:

   | Key | Value: Repeat Item → |
   | --- | --- |
   | `start` | Start Date, as ISO 8601 with time |
   | `end` | End Date, as ISO 8601 with time |
   | `value` | Value, such as Core, Deep, REM, Awake or In Bed |

4. Below **End Repeat**, add **Get Contents of URL** with the same address as in Missions Sync. Set
   **Method** to **POST** and **Request Body** to **JSON**, and add one **Text** field: `sleep`, with the
   **Repeat Results**.
5. Add **Stop and Output**, with **Contents of URL**.
6. Let it run when **Reminders**, **Calendar** and **Claude** are closed, like in Missions Sync
   Automation. Don't add a time of day, because the phone can be locked then.

#### Missions Purchase, step by step

Every purchase you make with Apple Pay, with your Revolut or your Danske card, comes off your spendable cash.
Nobody has tried this one on a real iPhone yet.

1. In Shortcuts, go to **Automation**, press **+**, and choose **Transaction** (it can also be under **Wallet**).
2. At **Cards**, select your Revolut card and your Danske card(s). **Don't select a credit card:** what you pay
   with it isn't spent from those accounts yet, so it would come off your cash twice. Leave **Categories** and
   **Merchants** on any.
3. Choose **Run Immediately**, and turn **Notify When Run** off, if you see them.
4. Add **Get Contents of URL** with the same address as in Missions Sync, with `?key=` and your key after it.
   Paste it by hand. Set **Method** to **POST** and **Request Body** to **JSON**, and add three **Text** fields:

   | Key | Value |
   | --- | --- |
   | `store` | **Shortcut Input → Merchant** |
   | `amount` | **Shortcut Input → Amount**. "86,00 kr.", "DKK 86.00" and "86" all work |
   | `time` | **Current Date**, with **Date Format** on **ISO 8601** and **Include ISO 8601 Time** on |

5. If there is a **Privacy** setting with **Allow Running When Locked**, turn it on.

To test it, make a normal shortcut with only step 4, with `Test` as `store` and `1 kr` as `amount`, and add
**Show Result** below it. The answer should look like this:

```
{"ok":true,"store":"Test","amount":1,"isNew":true}
```

After a purchase that cleared a payment mission, the answer also has `"cleared"` with its store.

Open the app: the Cash screen has the purchase under "Purchases · live". Press **Undo** there, and delete the
test shortcut, because it has your key in it.

Good to know:

- **Only Apple Pay counts here.** The automation doesn't see **MobilePay**, a card typed in online, the plastic card,
  transfers or direct debits. Missions Revolut (below) sees every payment with the Revolut card, also those. After
  money you send with MobilePay, press **Friends** on the Cash screen. After
  the rest, press **Correct it** and type both balances together again.
- **A Revolut purchase comes twice,** from Wallet and from Revolut's notification, often with another name ("Shop Eu"
  and "Shop"). The script makes them one: the same amount, within 15 minutes and with a name that fits, or within
  3 minutes with any name. It keeps Revolut's name. Undo on the Cash screen undoes it once.
- **Abroad,** a purchase in euros, dollars, pounds, Swedish kronor and the like comes off in kroner, at the day's rate
  of the European Central Bank (from frankfurter.app, once a day per currency). The Cash screen shows "−93 kr · €12.50".
  Without an answer from there it uses the last rate it had, or 7.46 for a euro. A currency it has no rate for at all
  waits ("−? kr") and gets one at the next sync. Your bank's rate is a little different: **Correct it** fixes that.
- The same store, amount and minute counts once, so it doesn't matter if iOS sends it twice.
- A purchase you don't see in the app wasn't sent. The phone has to be online at that moment.

#### Missions Revolut, step by step

Every notification of the Revolut app goes to the script. These count:

| The notification | What happens |
| --- | --- |
| "Paid 12,50 kr. at Shop", or "You spent 18,40 €" with the store as its title | A purchase: it comes off your spendable cash and can clear a payment mission, like one from Wallet |
| "Payment updated from 2 € to 5,20 €" | The purchase of 2 € at that store, from the last 3 days, becomes 5,20 €. Only the difference comes off, or goes back when it's lower. Without that purchase, it's a new one of 5,20 € |

Everything else (money in, top-ups, exchanges, transfers, declined payments, offers) is answered with
`{"ok":true,"ignored":true}` and only counted. The script never keeps the text, only the store, the amount, the time, and
the latest balance of each currency with its time.

1. In Revolut, turn on notifications for payments, if they're off.
2. In Shortcuts, go to **Automation**, press **+**, and choose **Notification**. At **App**, choose **Revolut**.
3. Choose **Run Immediately**, and turn **Notify When Run** off, if you see them.
4. Add **Get Contents of URL** with the same address as in Missions Sync, with `?key=` and your key after it.
   Paste it by hand. Set **Method** to **POST** and **Request Body** to **JSON**, and add three **Text** fields:

   | Key | Value |
   | --- | --- |
   | `title` | **Shortcut Input → Title** |
   | `body` | **Shortcut Input → Body**, or what your iPhone calls the notification's text |
   | `time` | **Current Date**, with **Date Format** on **ISO 8601** and **Include ISO 8601 Time** on |

5. If there is a **Privacy** setting with **Allow Running When Locked**, turn it on.

To test it, make a normal shortcut with only step 4, with `Test` as `title` and `Paid 1,00 kr. at Test` as `body`,
and add **Show Result** below it. The answer should look like this:

```
{"ok":true,"store":"Test","amount":1,"isNew":true}
```

Open the app: the Cash screen has the purchase under "Purchases · live". Press **Undo** there, and delete the test
shortcut, because it has your key in it. With `Hello` as `body`, the answer is `{"ok":true,"ignored":true}`.

Good to know:

- **The Revolut balances** from the last notifications are under the spendable card on the Cash screen, a line for each
  currency: "Revolut says 346 kr · 19:40" and "Revolut says 96 € (≈ 718 kr) · 20:15". They're only there to compare:
  spendable is Revolut and Danske together, so nothing is corrected by it. **Correct it** can fill them in for you.
- **Another currency** ("Paid €12.50 at …") counts in kroner, like in Missions Purchase.
- The answer has `"merged":true` when Wallet sent the same purchase already, and `"cleared"` with the store when it
  finished a payment mission.
- In `checkSetup`: "Revolut: 2 payments this week (1 also from Wallet), 3 notifications ignored (1 with an amount), last at
  19:40". Money in and top-ups have an amount too, so a few are normal. When purchases are missing and that number
  grows, Revolut has a new wording. Tell Claude what it says, with another store and amount.
- The script reads Revolut's English notifications. If yours are in another language, nothing counts: every one is
  ignored.

#### Missions MobilePay, step by step

Every notification of the MobilePay app goes to the script. These count:

| The notification | What happens |
| --- | --- |
| Money you got: "Du har modtaget 140,00 kr. fra Robin", "Robin sent you 140 kr" | It goes onto your spendable cash, once, and finishes a reminder about exactly that amount |
| A request: "Robin anmoder om 140 kr.", "Robin requests 140 kr" | The mission "Pay Robin 140 kr" for today |

Everything else is ignored: money you send, reminders, offers, and what failed or was cancelled. The script never keeps the
text, only the amount, the name and the time.

1. In MobilePay, turn on notifications, if they're off. Also check **Settings → Notifications → MobilePay** on the iPhone, with
   **Show Previews** on **Always**. Otherwise the text can be missing while the phone is locked.
2. In Shortcuts, go to **Automation**, press **+**, and choose **Notification**. At **App**, choose **MobilePay**.
3. Choose **Run Immediately**, and turn **Notify When Run** off, if you see them.
4. Add **Get Contents of URL** with the same address as in Missions Sync, with `?key=` and your key after it.
   Paste it by hand. Set **Method** to **POST** and **Request Body** to **JSON**, and add four **Text** fields:

   | Key | Value |
   | --- | --- |
   | `title` | **Shortcut Input → Title** |
   | `body` | **Shortcut Input → Body**, or what your iPhone calls the notification's text |
   | `time` | **Current Date**, with **Date Format** on **ISO 8601** and **Include ISO 8601 Time** on |
   | `app` | `MobilePay`, typed. Without it, the script reads it as a Revolut notification |

5. If there is a **Privacy** setting with **Allow Running When Locked**, turn it on.

To test it, make a normal shortcut with only step 4, with `Test` as `title` and `Du har modtaget 1,00 kr. fra Test` as `body`,
and add **Show Result** below it. The answer should look like this:

```
{"ok":true,"got":1,"isNew":true}
```

Open the app: the Cash screen has "+1 kr · from Test" under "Purchases · live". Press **Undo** there, and delete the test
shortcut, because it has your key in it. With `Hello` as `body`, the answer is `{"ok":true,"ignored":true}`.

Good to know:

- **The exact words of MobilePay aren't known yet,** so the script reads them broadly, in Danish and English. In `checkSetup`:
  "MobilePay: money in 2 times and 1 request this week, 3 notifications ignored (1 had an amount but weren't understood), last at
  14:05". When money is missing and that last number grows, tell Claude what the notification says, with another name and amount.
- The same amount from the same friend within 3 minutes counts once.
- Only kroner count. Money in another currency is one of those that weren't understood: add it with **Friends**.
- When a friend writes something along with the money, and the app doesn't put it in quotes, a word like "husk" or "tilbud" in it
  can stop the money from counting. Then add it with **Friends** too.

#### Missions Messages, step by step

A message in WhatsApp, Messages, Instagram, Messenger or another app that asks you to do something becomes a
mission. Apple's model reads the message on your
iPhone and writes one line about it. Only that line, the sender's name and the time go to the script, never the
message itself. Nobody has tried this one on a real iPhone yet.

The line has to look like one of these, and your prompt for the model should ask for exactly this:

```
MISSION | type | when | where | title
NONE
```

- **type** is `plans`, `errand`, `payment` or `reply`. A `reply` becomes "Reply to Robin" for today.
- **when** is free words in English, French or Danish: "tomorrow at 8", "fredag kl 20", "demain soir", "Saturday".
  A plain 7 for plans, or with "tonight", "soir" or "aften", is 19:00. Words the script can't read make it a
  mission for today, and the card shows them. Leave it empty when there is no time.
- **where** is a place, an address or empty. "mine", "my place", "chez moi" or "hos mig" means the sender's home:
  the title becomes "Dinner at Robin's", and it isn't looked up on the map.
- **title** is short, like "Dinner with Robin" or "Pay Alex back 150 kr".

Make one automation for each app. They're the same, except for the app.

1. In Shortcuts, go to **Automation**, press **+**, and choose **Notification**. At **App**, choose the app, such as
   **WhatsApp**.
2. Choose **Run Immediately**, and turn **Notify When Run** off, if you see them.
3. Add **Use Model**, set it to **Cloud** (Private Cloud Compute), and paste your prompt. Put the notification's
   message (**Shortcut Input → Body**, or what your iPhone calls it) where the prompt asks for the message.
4. Add **If**: **Response** **begins with** `MISSION`.
5. Inside the If, add **Get Contents of URL** with the same address as in Missions Sync, with `?key=` and your key
   after it. Paste it by hand. Set **Method** to **POST** and **Request Body** to **JSON**, and add four **Text**
   fields:

   | Key | Value |
   | --- | --- |
   | `from` | **Shortcut Input → Title**: the sender or the group |
   | `verdict` | **Response** of Use Model |
   | `time` | **Current Date**, with **Date Format** on **ISO 8601** and **Include ISO 8601 Time** on |
   | `app` | The app's name, typed: `WhatsApp`, `Messages`, `Instagram` or `Messenger`. At most 30 characters |

6. Leave **Otherwise** empty. If there is a **Privacy** setting with **Allow Running When Locked**, turn it on.

Don't add the message itself as a field: the script never keeps it, and it shouldn't travel either.

To test it, make a normal shortcut with only step 5, with `Test` as `from` and
`MISSION | reply | | | ` as `verdict`, and add **Show Result** below it. The answer should look like this:

```
{"ok":true,"mission":"Reply to Test","isNew":true}
```

The app then has "Reply to Test" for today. Finish it, and delete the test shortcut, because it has your key in it.
In the script editor, `checkSetup` says "Messages: 1 mission this week, last at 14:05".

For the next app, duplicate the automation if your iPhone lets you, and change the **App** and `app`.

Good to know:

- **The card says the app and the sender,** like "Instagram · Robin". Without `app` it says "Message · Robin".
- **The same message twice within an hour is one mission,** so it doesn't matter if an app notifies twice. At
  most 30 a day come in; after that the answer is `refused`.
- **Plans are invites,** not missions, because your iPhone only sees what comes in, never whether you said yes. When
  you open the app, a "New job offer" screen asks: **I'm in** makes it a mission like any plan, with Respect when it's
  done; **Maybe** asks again the next day at 10:00; **Pass** forgets it. Swipe right for in, left for pass. Skipped ones
  wait on the map as a grey "?". One you never decide on is gone after its day, or a week after it came. Two messages
  about the same plan are one invite. `checkSetup` says "Invites: 1 new, 0 maybe, 2 in, the newest at 14:05".
- **A `payment`** is a bill: it's overdue after its day, and an Apple Pay purchase at the same store clears it,
  like a bill from an email. Put the store in **where** for that.
- The answer is `refused` for a line that doesn't start with MISSION or NONE, or has another type, or no title.
- An app only notifies while the chat isn't open, and muted chats don't notify at all. In some apps the title of a
  group's notification is the group, in others the person. Nobody has tried them yet.

### Test Missions Sleep

Open it and press play. Allow access to your sleep data. The result should look like this:

```
{"ok":true,"sleep":7.4,"samples":62}
```

`sleep` is how many hours you slept last night. Open the app, and the Sleep row under "Today's moves" says the same. If
`sleep` is `null`, the script found no sleep, and the app asks "How'd you sleep?" from 10:00.

An iPhone without an Apple Watch or another sleep tracker often only knows when you were in bed.
That doesn't count as sleep, so then the app keeps asking.

### Test Missions Sync

Open Missions Sync and press play. Allow access to your reminders and calendar, and choose **Always Allow** when it
asks about sending to script.google.com or script.googleusercontent.com. The result should
look like this:

```
{"ok":true,"missions":4,"completeReminders":[],"left":4,"stars":1,"text":"4 missions today · 1 wanted star"}
```

To test the last part, make a reminder called `Missions test`, due today. Run the shortcut, finish
the mission in the app, wait until the list says it has synced, and run the shortcut again, or
wait for the next automatic one. The reminder should now be completed. The first time, every reminder you finished in the app before
is completed too.

This shortcut has your key in it, so don't share it with anyone.

### If something doesn't work

| Problem | Fix |
| --- | --- |
| `"error":"unauthorized"` | The key in the address is wrong. Copy `KEY` again from Script Properties, without spaces |
| `"error":"refused"` | The `reason` next to it says what is wrong. Check that **Request Body** is **JSON**, that the fields are of type **Text**, and the key names. What the script had before is kept |
| A purchase isn't in the app | Was it Apple Pay, with a card you selected in the automation? MobilePay and the plastic card aren't seen: use **Correct it**. Otherwise open the automation and look at the last run. `refused` has a `reason`: "There is no amount" means that `amount` isn't **Shortcut Input → Amount** |
| `"error":"failed"` | Something went wrong in the script. Run `checkSetup` |
| `"error":"busy"` | More than 60 requests in a minute. Look for a shortcut that keeps running |
| The result has no `text` in it | The script is still the old version. Deploy it as a **New version** |
| It says 0 missions, but you have some | Look at the two **Repeat Results** in step 10, and at the key names: they must be lowercase, except the D in `allDay` |
| Times are missing or wrong | Set the dates to **ISO 8601** with the time turned on |
| A reminder you finished in the app isn't completed | Look at the answer for `completeReminders`. If it isn't there, deploy the script as a **New version**. If the reminder is in it, check the filters in step 14, and that the dates in steps 4 and 16 have the same format |
| A reminder you reopened is completed again | The script still has it as finished. Press undo in the app first, or give the reminder another date |
| Finished reminders come back | Add the `completed` line. The filter in **Find Reminders** doesn't always work, so the script checks it too |
| `"sleep":null` in Missions Sleep, but Health has your sleep | If `samples` is 0, check the type and the filter in step 1, and that Shortcuts may read your sleep, in the iPhone's settings for Health (look for data access, then Shortcuts). If it's more than 0, check the key names, the two dates, and that `value` has a word in it |
| Missions Sleep says it can't read Health data | The iPhone was locked. It works the next time you close one of the apps |
| No notification at 7:00 | Try it with the phone unlocked. If that works, iOS doesn't let the shortcut read your reminders or calendar while locked. In **Missions Morning**, replace **Run Shortcut** with **Get Contents of URL** and the address from step 8, and leave the method on GET. It then counts what the script already knows: new emails, but not today's calendar until Missions Sync Automation has run |
| New reminders show up late in the app | Check in **Missions Sync Automation** that the automations are turned on. To send them right away, run **Missions Sync** by hand |

## 4. The radio: your Spotify on the Character tab

The radio card on the Character tab plays your own Spotify playlists as stations, and the wheel behind
**STATIONS** switches between them. It needs Spotify Premium. The app talks to Spotify straight from your
iPhone: no server, no secret, and nothing goes through the Apps Script.

### Make a Spotify app (once)

1. Go to [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) and log in with your
   Spotify account. Accept the terms if it asks.
2. Tap **Create app**.
   - **App name** and **App description**: anything, like `Missions radio`.
   - **Redirect URI**: `https://seyli123.github.io/los-kbh/`, exactly like that, with the `/` at the end.
     Tap **Add**.
   - **Which API/SDKs are you planning to use?** Tick **Web API**.
   - Accept the terms, and tap **Save**.
3. Open the app's **Settings**. Copy the **Client ID**: 32 letters and numbers. You don't need the Client
   secret; leave it alone.
4. If the dashboard has **User Management**, add your own name and the email address of your Spotify account
   there. An app in development mode only works for the people on that list.

### Connect it

1. In the app, open **Settings** (at the end of the Missions list) **→ Radio**.
2. Paste the Client ID, and tap **Connect Spotify**.
3. Spotify asks you to log in and to allow the app to see and control what you play, and to see your
   playlists. Tap **Agree**. You come back to the app, on that page.
4. Under **Swap one in**, search your playlists and tap up to 7. They're the stations of the wheel, in that order. With 7, the
   next one you tap asks which station it replaces. Drag a station by its **≡** to move it, tap its name to change it, like
   `NØRREBRO NIGHTS`, and swipe it to the left and tap **Remove** to take it out (**Undo** is there for 5 seconds). RADIO OFF is always the last.

The Client ID and Spotify's tokens are saved on this iPhone only, like the script's key. **Disconnect Spotify**
removes the tokens. To take the app's access away completely, go to your Spotify account's
**Manage apps** page and remove it there.

### Using it

- **Hold and slide** on the wheel: the station under your finger grows. Let go to switch to it, on shuffle.
  RADIO OFF pauses. Tap outside the wheel to close it without changing anything.
- When nothing is playing, or it has been paused for 10 minutes, the card folds into one row: **Radio off**, with
  **Open Spotify**. That opens the Spotify app; when you come back, the card looks again. A station also starts on a device where Spotify is open but not playing.
- **When Spotify is asleep,** Play, skip or a station can't start anything. The card says so, with a big **Open
  Spotify** button (for a station, it opens that playlist). Come back within 2 minutes and the app starts it on your
  iPhone by itself. If it says **Press play in Spotify once**, do that and come back.
- When your laptop or TV is the one playing, the card controls that, and says its name.
- A playlist that isn't one of your stations shows as **UNKNOWN FREQUENCY**, with its name, or the album's.
- The card asks Spotify what's on every 10 seconds while the app is open, and stops while it's closed.

### If something doesn't work

- **"Spotify didn't connect"**: check that the Redirect URI in the dashboard is exactly
  `https://seyli123.github.io/los-kbh/`, and that the Client ID is the one of that app. Then tap
  **Connect Spotify** again.
- **"INVALID_CLIENT: Invalid redirect URI"** on Spotify's page: the same, the Redirect URI.
- **Reconnect** on the radio row: Spotify stopped taking the app's tokens, for instance after you removed it
  under Manage apps. Tap it, or open **Settings → Radio**, and connect again.
- **Spotify's login opens outside the app** (in Safari, or in the Spotify app) and doesn't come back: finish the
  login there, then open the app from the home screen and tap **Connect Spotify** again. The home screen app and
  Safari don't share what they saved, so the login has to start and end in the home screen app.

## 5. The safehouse: record the night

The sleep recorder needs no account and no shortcut. Only the Sleep stat needs the new script: paste `Code.gs`,
save, and deploy the existing deployment as a new version (see "Update the script later"). An older script takes the
hours as tapped, so Apple Health could replace them.

### The first night

1. From 20:00 the Character tab has **Tonight's mission · Safehouse**. Tap **SAVE & SLEEP**.
2. Pick your bedtime, the wake window and the tone. **‹ ›** on a tone or a sleep sound plays a few seconds of it.
3. Tap **SAVE & SLEEP** again. The iPhone asks for the microphone once: allow it.
4. Plug the iPhone in and leave the app open. The screen stays on but goes almost black.
5. In the morning, tap **I'M AWAKE** when the alarm rings, or **End night** twice if you're up before it.

The alarm only rings while the app is open. Recordings stay on this phone, for 30 days unless you change it in
**Settings → Safehouse**, which also has a microphone test and **Delete all recordings**.

### If something doesn't work

- **The screen locks during the night:** the iPhone didn't keep it on. Set **Settings → Display & Brightness →
  Auto-Lock** to **Never** for the night. A locked iPhone stops the microphone and the alarm; the morning says when
  recording paused.
- **"The microphone stopped"** in night mode: another app took it, for instance a call. Tap the warning to start it
  again.
- **No sound from the alarm:** the app sets the iPhone's audio session to "play and record" for the night and to
  "playback" for the alarm, so it rings with the silent switch on. As a second way, the tone plays all night on a
  muted audio element, and the alarm unmutes it: iPhones play those on silent. An iPhone without
  `navigator.audioSession` (iOS 16.4 and later) decides by itself. If nothing can be heard a second after it rings, the
  screen says **Tap anywhere for sound**. Turn the volume up, and try the tone with **‹ ›** before you go to sleep.
  **Settings → Safehouse → Audio details on the night screen** shows a line with the audio session, the Web Audio
  state and the audio element. Take a screenshot of it when the alarm stays silent.
- **Nothing caught:** open **Settings → Safehouse → Test the microphone**. The bar is the room, the pink line is where
  a sound starts. If the room is above the line, choose a lower sensitivity; if a snore stays under it, a higher one.
- **Missions Sleep:** you can keep it. A recorded night always wins from Apple Health, and Health from a tap, so on a
  night without the safehouse Health still counts.

## 6. Routes and the GPS on the map

Searching a place works right away. Routes need a free key of
[openrouteservice](https://openrouteservice.org), made by the Heidelberg Institute for Geoinformation Technology. Try the demo first
if you like: its haircut has a ready-made route that rides by itself.

### Get the key (once)

1. Go to [account.heigit.org/signup](https://account.heigit.org/signup), make a free account, and confirm your email address.
2. Log in at [account.heigit.org](https://account.heigit.org). Your dashboard shows a key, or a button to make one: the
   free Standard one.
3. Copy the whole key. It's long, so use the copy button.
4. In the app: **Missions → at the end, Settings → Map → openrouteservice key**. Paste it. It's saved at once, on this phone only.
   Another phone or browser needs it again.

Never put the key in this repo or in a message. If somebody else has it, make a new one on the dashboard and delete the old one.

### Update the script

"Make it a mission" needs the newest `Code.gs`: paste it and deploy a new version, as in "Update the script later". Until then the
missions you make wait on your phone.

### Using it

- **The round button** above the next mission searches a place.
- **How you get around** is by bike at home. On a trip the app asks once. Tap the line under the time of a mission ("4 km · 12 min by car") to change it.
- **Tap MAP** while you're on the map to see you and the next mission. Tap again to zoom in on you, and once more to go back.
- **START GPS** on the next mission, or a place you searched: choose Bike, Car or Walk, and **START GPS** again.
- **Set it before you ride, and don't tap while you're moving.** The app has to stay open with the screen on. It keeps the
  screen on itself, but an iPhone web app can't navigate while it's locked. For that, use **Open in Maps**.
- **Recentre** comes when you move the map. **END** stops everything.
- **Add stop** shows a mission of today near your route. Riding past a mission you didn't add doesn't finish it.
- If iOS closed the app on the way, it asks to go on with the same trip when you open it within an hour.

### What goes where

- openrouteservice gets where you are, where you're going and your key, when you open a route, leave the route, or pass near a
  mission. Not your name, or what the mission is.
- Photon gets what you type in the search, and your position to about a kilometre.
- The last 5 places you chose and the trip you're on stay on this phone. **Clear** in the search removes the places.

### If something doesn't work

| The app says | What to do |
| --- | --- |
| Routes need a free key | Paste it in Settings → Map |
| The key doesn't work | Copy it again, all of it |
| Today's free routes are used up | Wait until you get new ones, or use **Open in Maps** |
| No route found | Openrouteservice knows no way there like that. Try another way to go |
| Weak GPS signal | The position isn't exact enough, for example between high buildings. It goes on by itself. **Precise Location** has to be on |
| The screen goes off | Low Power Mode can refuse to keep it on. Turn that off, or set Auto-Lock to Never for the ride |
