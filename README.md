# 🌠 Clear Sky Alarm

**An alarm that only wakes you when the sky is clear and worth seeing.**

You set a 4 a.m. alarm for a meteor shower, drag yourself to the terrace, and... clouds. Clear Sky Alarm checks your exact cloud cover hour by hour, and only wakes you when the sky is actually clear. Cloudy? It tells you to sleep in.

> Next big one: the **Geminids**, the best meteor shower of the year, peak on the night of **13–14 December**. Up to 150 meteors an hour, best around 2 a.m.

## Features

- **Tonight's verdict:** *GO LOOK UP* or *SLEEP IN*, with the best hour to watch
- **Hour-by-hour cloud chart** for your watch window (default 10 pm – 5 am)
- **Your rules:** max cloud cover, watch window, and an "only on meteor shower nights" switch
- **Smart alarm:** re-checks the forecast 20 minutes before ringing and cancels itself if clouds roll in
- **Add to calendar:** downloads an `.ics` event with a built-in alarm, so you get woken even when the app is closed
- **Sky calendar:** upcoming meteor showers with countdowns, plus tonight's moon phase
- **Installable and offline-friendly:** add it to your home screen like a normal app
- **No sign-up, no API keys, no tracking.** Your location and settings stay in your browser.

## Try it

Open `index.html?demo` to see it with sample data, no internet needed.

## Put it on GitHub (free hosting)

1. Create a new repository on GitHub, for example `clear-sky-alarm`.
2. Click **Add file → Upload files**, drag in **everything in this folder**, and commit.
3. Go to **Settings → Pages**. Under *Build and deployment*, choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
4. After a minute your app is live at `https://<your-username>.github.io/clear-sky-alarm/`.

Share that link with everyone who comments **WAKE** 🌠

## Run it locally

Any static server works. With Node installed:

```bash
npm start        # serves the folder at http://localhost:3000
npm test         # runs the sky-logic tests
```

## How the alarm works (and its limits)

Web apps can't ring an alarm while they're fully closed. So you get two options:

| Option | Works when the app is closed? | Re-checks clouds? |
|---|---|---|
| **Arm tonight's alarm** | No. Keep the page open, phone plugged in (it keeps the screen awake where supported). | Yes, 20 minutes before |
| **Add to calendar** | Yes. Your phone's calendar rings it. | No. It uses the forecast at the time you added it. |

Tip: add the calendar alarm before bed, and open the app when it rings to check the sky is still clear.

## Files

| File | What it does |
|---|---|
| `index.html` | The page |
| `styles.css` | The look |
| `app.js` | UI, location, forecast fetch, alarm, calendar export |
| `sky.js` | Pure sky logic: forecast parsing, verdict, meteor showers, moon phase, `.ics` |
| `sw.js`, `manifest.webmanifest`, `icon*` | Install-to-home-screen and offline support |
| `test/sky.test.mjs` | Tests for the sky logic (`npm test`) |

## Data and credits

- Weather and place search: [Open-Meteo](https://open-meteo.com/) (free, no key, CC BY 4.0).
- Meteor shower peak dates are the commonly published peak nights and can shift by about a day from year to year. Update the `SHOWERS` list in `sky.js` each year.
- Moon phase uses the average lunar cycle, accurate to about a day.

## Ideas for next versions

- ISS pass predictions
- Push alarms that work with the app closed (needs a small server)
- Light-pollution map to find dark spots near you

## License

MIT. See [LICENSE](LICENSE).
