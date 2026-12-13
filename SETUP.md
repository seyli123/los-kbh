# Setup

## 1. Turn on GitHub Pages

1. Open the repo on github.com and go to **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Set **Branch** to `main` and the folder to `/ (root)`, then press **Save**.
4. Wait a minute or two and reload the page. The app's address appears at the top:
   `https://<your-username>.github.io/<repo-name>/`
5. Open that address in Safari on the iPhone and allow location when asked.

After a new push, the site can take up to 10 minutes to show the change, because
GitHub Pages lets browsers cache files for that long.

### If location doesn't work

- **Settings → Privacy & Security → Location Services**: on, with **Safari Websites**
  set to **While Using the App** and **Precise Location** on.
- In Safari, open the page menu in the address bar → **Website Settings → Location → Allow**.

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
   Copy the secret key it shows.

Gmail only has one permission for scripts like this one, so Google's screen says it can
read, send and delete email. The script only searches and reads. It also asks to see your
email address, to tell your own replies from your friends'.

`setup` creates the key and the 30-minute trigger. The key is stored in **Project
Settings** (the gear) **→ Script Properties → KEY**. You can change it there to one of
your own with at least 16 letters and numbers.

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
   **Missions → Settings**, at the bottom of the list.
3. Paste the whole address in the first field and leave the key empty. The app takes the
   key out of it. Press **Connect**.
4. Delete the note.

Fill in your **Home address** too, with the postcode. It puts your safehouse on the map, where
bills and everything else without a place wait for you. You can do this later under
**Settings**, which also tells you if the address was found.

Your real game starts at $0. The demo keeps its own cash.

Safari and a home screen icon each need to be connected once. After that they show the same
game, because your cash and finished missions are saved in the script.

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
| A mission has no blip | The app looks new addresses up about one a second. "Not on the map" means it couldn't find the place, or the mission's address is incomplete |
| The key leaked | Change `KEY` in Script Properties. The old one stops working at once |

### Update the script later

Paste the new file over the old one and save. Then press **Deploy → Manage deployments →
pencil → Version: New version → Deploy**. Don't make a new deployment, because that gets
a new address.

### What goes where

- Your emails stay in Google. The script keeps only the errands it found, in its own
  Script Properties. A friend's first name can be part of one, as in "Dinner with Alex".
- Your home address is in your phone's browser and in the script (Script Properties →
  `HOME`), never in this repo. To delete it, empty the field in the settings and save.
- To find a place on the map, also your home, your phone sends its address to
  [Photon](https://photon.komoot.io), or to [Nominatim](https://nominatim.org) if Photon
  can't help. Both are free and use OpenStreetMap data. Nothing else about the errand is
  sent, and for your home not the floor or the door.
- The script also keeps your game: which missions you finished, by id, when, and for how
  much. That makes it the same in every browser, and the 8:00 notification leaves them out.
- Your phone's browser keeps the script's address, the key, your home address, the last list
  and the places it found. **Forget this connection** in the settings removes them.

## 3. Reminders, calendar and the 8:00 notification

You make three shortcuts in the **Shortcuts** app on your iPhone. It takes about 15 minutes.

| Shortcut | What it does |
| --- | --- |
| **Missions Sync** | Sends your reminders and the coming week of your calendar to the script, and completes the reminders you finished in the app |
| **Missions** | Runs Missions Sync, then opens the app. This becomes your app icon |
| **Missions Morning** | Runs Missions Sync at 8:00 and shows "4 missions today · 2 wanted stars" |

First paste the newest `Code.gs` and deploy it as a new version (see "Update the script
later" above). Names in the Shortcuts app can differ a little between iOS versions.

### Shortcut 1: Missions Sync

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
Or let the Shortcuts app do it, see "With Describe a change" below.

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

Press play. Allow access to your reminders and calendar, and choose **Always Allow** when it
asks about sending to script.google.com or script.googleusercontent.com. The result should
look like this:

```
{"ok":true,"missions":4,"completeReminders":[],"left":4,"stars":1,"text":"4 missions today · 1 wanted star"}
```

To test the last part, make a reminder called `Missions test`, due today. Run the shortcut, finish
the mission in the app, wait until the list says it has synced, and run the shortcut again. The
reminder should now be completed. The first time, every reminder you finished in the app before
is completed too.

This shortcut has your key in it, so don't share it with anyone.

#### With "Describe a change" (iOS 27)

Instead of steps 11 to 17, you can let Apple Intelligence add them. First duplicate the shortcut,
so you have a copy that works. Then open Missions Sync for editing and paste these into
**Describe a change**, one at a time. It does better with small steps, and it can leave one out
without telling you, mostly steps with dates.

First:

> Keep all existing actions exactly as they are. Just above the last action, Stop and Output, add
> Get Dictionary Value to get the value for the key completeReminders from Contents of URL. Below
> it, add a Repeat with Each that goes through that value. Inside the repeat, get the value for the
> key title from Repeat Item and save it in a variable called Done Title. Then get the value for the
> key created from Repeat Item and save it in a variable called Done Created.

Second:

> Inside the repeat you just added, after Done Created is saved, add Find Reminders with two filters
> that must both match: Title is Done Title, and Is Completed is No. Below it, still inside that
> repeat, add a second Repeat with Each that goes through the reminders it found.

Third:

> Inside the second repeat, add a Text action that contains only the Creation Date of Repeat Item 2,
> in ISO 8601 format with the time included. Below it, add an If action: if that text is exactly
> Done Created, use Edit Reminder to set Is Completed to Yes for Repeat Item 2. Otherwise do
> nothing. Keep Stop and Output with Contents of URL as the very last action, outside all repeats.

Before you press play, compare the result with steps 11 to 18, and check these above all:

- **Find Reminders** has both filters, with `Done Title` in the first.
- The **If** is there, and **Edit Reminder** is inside it. Without it, the wrong reminder could be
  completed.
- The Text's date format is **ISO 8601** with **Include ISO 8601 Time** on.
- The steps you had before haven't changed.

### Shortcut 2: Missions, your app icon

1. Make a new shortcut called `Missions`.
2. Add **Run Shortcut** and choose **Missions Sync**.
3. Add **Open URLs** with your app's address: `https://<your-username>.github.io/<repo-name>/`.
   That is the GitHub Pages address, without your key.
4. Press the arrow next to the name and choose **Add to Home Screen**. For the icon, you can
   open `icons/icon-180.png` in this repo and save it to your photos first.

It takes a few seconds to open, because it sends everything first.

The shortcut opens the app in **Safari**. The first time, Safari may ask you to connect (see
section 2). Your cash and finished missions then come from the script, so a home screen icon
you made before shows the same game. That icon opens faster, but doesn't send your reminders
and calendar.

### Shortcut 3: the 8:00 notification

Make a new shortcut called `Missions Morning`:

1. Add **Run Shortcut** and choose **Missions Sync**.
2. Add **Get Dictionary Value**: get **Value** for `text` in **Shortcut Result**.
3. Add **Show Notification**, with **Dictionary Value** as its text. Title: `Missions`.
4. Press play once, and allow everything it asks for.

Then let it run every morning.

**On iOS 26 or older**

1. Go to the **Automation** tab, press **+**, and choose **Time of Day**.
2. Set it to **08:00** and **Daily**. Choose **Run Immediately** and turn **Notify When Run**
   off, then press **Next**.
3. Choose **Missions Morning** under your shortcuts.

**On iOS 27**

1. Open **Missions Morning**, press **Edit → Automation**, choose **Time of Day**, and set it
   to 08:00, daily.
2. Press the info button, then **Privacy**, and turn on **Allow Running When Locked**.

To test it, set the time to two minutes from now, lock the phone, and wait. Then set it back
to 08:00.

The number leaves out missions you finished in the app, also yesterday's. Tapping the
notification opens Shortcuts, not the app; Apple doesn't let us change that.

### If something doesn't work

| Problem | Fix |
| --- | --- |
| `"error":"unauthorized"` | The key in the address is wrong. Copy `KEY` again from Script Properties, without spaces |
| `"error":"failed"` | Check that **Request Body** is **JSON** and that both fields are of type **Text** |
| The result has no `text` in it | The script is still the old version. Deploy it as a **New version** |
| It says 0 missions, but you have some | Look at the two **Repeat Results** in step 10, and at the key names: they must be lowercase, except the D in `allDay` |
| Times are missing or wrong | Set the dates to **ISO 8601** with the time turned on |
| A reminder you finished in the app isn't completed | Look at the answer for `completeReminders`. If it isn't there, deploy the script as a **New version**. If the reminder is in it, check the filters in step 14, and that the dates in steps 4 and 16 have the same format |
| A reminder you reopened is completed again | The script still has it as finished. Press undo in the app first, or give the reminder another date |
| Finished reminders come back | Add the `completed` line. The filter in **Find Reminders** doesn't always work, so the script checks it too |
| No notification at 8:00 | Try it with the phone unlocked. If that works, iOS doesn't let the shortcut read your reminders or calendar while locked. In **Missions Morning**, replace **Run Shortcut** with **Get Contents of URL** and the address from step 8, and leave the method on GET. It then counts what the script already knows: new emails, but not today's calendar if you haven't opened the app yet |
| The app doesn't open without internet | The sync fails first. Open the app's address in Safari instead |
| Safari has lots of Missions tabs | In the iPhone's **Settings → Apps → Safari → Close Tabs**, choose **After One Day** |
