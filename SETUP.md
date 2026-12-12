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

Your real game starts at $0. The demo keeps its own cash.

Use either Safari or the home screen icon, not both. They don't share their saved data.

### See some missions right away

Your calendar and reminders come with the iOS Shortcut in section 3. Until then, run
`addTestMissions` in the script editor for two made-up reminders and two events. Reload
the page, or close and reopen the app, to see them. Run `removeTestMissions` when you're done.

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
- To find a place on the map, your phone sends its address to
  [Photon](https://photon.komoot.io), or to [Nominatim](https://nominatim.org) if Photon
  can't help. Both are free and use OpenStreetMap data. Nothing else about the errand is
  sent.
- Your phone's browser keeps the script's address, the key, the last list and the places
  it found. **Forget this connection** in the settings removes them.

<!-- Section 3 (iOS Shortcut and 8:00 notification) comes in phase 3. -->
