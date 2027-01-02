# Changelog

All notable changes. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions: [SemVer](https://semver.org/).

## [Unreleased]

### Added
- Watch a Daily Ping round play out in 3D. After the last guess, "Watch it arrive" sends the 1936 signal out from Earth through the catalogue: each guess is a ring at the distance the signal had reached that year, and the wave stops at the star in the year it arrived, with the stars it passed counted on the way. Escape returns to the result. With reduced motion it opens on the arrival. The 3D sky loads only when asked.
- Race a friend at Daily Ping. The link in a shared result now carries your guesses, scrambled so they can't be read at a glance. Someone who opens it the same day learns only that a friend has played; after their own round, both sets of guesses show, with who won, and the friend's rings join the 3D replay dashed and labelled. The link holds no name.
- Daily Ping links have their own address, `/ping/`, with a preview picture and text about the game. It opens the game at once and keeps the friend's guesses. Older `#ping` links still work.
- Daily Ping shows how long until the next star, at your own midnight, and offers it if the card is still open then.
- The first time the controls fade, a line says how to bring them back: tap anywhere, or move the pointer. Once you have done it, the line does not come again on that device.

### Changed
- Select the Apollo 17 crew’s Earth photograph on the birthday screen to open Orbit Earth. Historical photos illustrate the broadcast choices. The layout adapts to phones and portrait tablets, with clearer keyboard focus, feedback on hover and press, and a short signal animation that respects reduced motion.
- Clarified what Cloudflare’s cookie-free page counter measures and how to respond if the game falls short of its launch goals.
- Daily Ping is harder to win by luck. The distance clue is a 20 light-year band instead of 10; halving the years that remain after each arrow still always wins. When the round ends it shows how many years off each guess was (never during play, where it would give the answer away), and the card shows your streak of days won in a row, kept on the device. A loss or a missed day resets it. The share line is unchanged: no star, year or years off.
- On a phone, Planets opens on the Sun and all eight planets. The panel folds to "Fly to", the date and a "Time & options" button that opens the rest. A planet you fly to stands clear of its card, and "All orbits" takes you back to the view you left.
- On touch screens every control in the three views can be tapped within a 44 px area. Phones held sideways get a place bar in one row and a lower footer.

### Fixed
- On phones, messages without buttons can use the available screen width instead of wrapping at half the screen.
- Layout tests now wait for the sky controls to finish fading before checking whether other elements cover them.
- "Explore the sky" always opens on your star, however long you read the result first, with a caption that keeps clear of it. If the star is down, or the sky is too bright to see it, the sky opens at the next time you can see it. The date and time stay on screen with a "Back to now" button. If it never gets high enough in a dark sky from your place, the caption says so.
- Names in the daytime and twilight sky have a dark backing, so they can be read.
- Daily Ping keeps the number of tries left on screen beside the later or earlier hint, and reads both aloud.
- If the files that start the page do not arrive, the page says so and offers a reload. It used to load for ever, or show a text view with nothing in it.
- If part of the page does not arrive when you press Daily Ping, Your birthday, About or Orbit Earth, a message says so and offers a reload. Pressing again could never work, and some buttons did nothing.
- On the smallest phones the place bar and the star legend no longer overlap "Watch the signal spread".
- A damaged crew log no longer causes an error. The damaged part starts empty and the rest is kept.
- Guessing a year you already tried in Daily Ping no longer uses up a try.
- Removed dark discs behind planet and comet labels in Your sky.
- Missing offshore terrain tiles now render at sea level in 3D streets. Nearby land keeps its elevation readout and zoom, and connection or server errors still show a terrain warning.
- In 3D streets, switching from low to high ground could send the first zoom kilometres away. The camera now checks the ground height before tilting and adjusts when more detailed terrain arrives.

## [0.43.0] - 2026-12-14

### Fixed
- Orbit Earth waits for a new zoom gesture before opening streets. Pinching and scrolling also work on the title and caption. Safari trackpad pinches zoom around the cursor.
- A failed tile set no longer moves the camera. Retry satellite tiles on the next zoom or after 20 seconds.
- Carry the map scale across the globe and street views. Ignore incoming momentum and apply at most two levels of queued zoom as soon as the terrain is ready.

### Added
- Show approximate altitude, announce zoom changes and explain when the next zoom will open streets. Zoom out again at minimum street zoom to return to Earth.
- Load a compact bright-star field for Orbit Earth. Serve Fraunces and Nunito locally, restrict font requests to this site and set a one-year HTTPS policy.


### Changed
- Prepared the static site for Cloudflare Pages at heard.kishanr7.com with updated share links, search metadata and response headers.
- The 3D birthday card now respects exact-date consent. Both screens preview the shared count and explain year-only calculations. Saving from the birthday card opens the selected date and clock. Added a control to forget a saved location.
- Redesigned the birthday form, result, sharing card, sky controls and responsive layouts. The share link and image use the year unless the visitor includes the full date.
- Fixed the nearest star and birthday counts. The small index preserves the catalogue's precision. Alpha Centauri A and B share an orbital distance estimate and Polaris uses a Gaia DR3 estimate for its companion.
- Checked all 15 broadcast entries and linked their sources. The timeline uses Berlin 1936 as its reference and Apollo 11’s first step for its lunar broadcast. Detection remains uncertain.
- Location requires an explicit request. The date picker and text catalogue keep working if 3D fails. Daily Ping supports keyboard navigation.
- Added pull request checks with locked dependencies, independent planet-name comparisons, birthday coverage and tests of the first visit.

### Added
- Watch a personal signal spread from Earth, with a camera that follows the wave until the visitor takes control.
- Fix 3D startup when a browser has an older birthday module cached or cannot reach the script CDN. Serve Three.js and MapLibre locally.
- Keep zoom inside Orbit Earth. Apply early zoom input after terrain loads so high ground does not push the camera back.
- Link data, imagery and software providers from About and Data & credits.
- Explain the catalogue cutoff and the source of orbital speed checks. Run the requested browser in the layout sweep, including Firefox.
- Continue into an in-page 3D street map with Mapterhorn terrain, OpenStreetMap buildings, road labels and presets for Bengaluru, Manhattan and the Matterhorn.
- Zoom into the 2025 Sentinel-2 daylight mosaic in Orbit Earth and open the same point in Google Maps. The Planets locator now renders the 3D Earth with a marker for the selected place.
- Orbit Earth with NASA day, night and cloud maps. Scrub or play 24 hours of calculated sunlight. Fly to planets with time-based rotation and shadows on Saturn and its rings.
- Play Daily Ping to guess the arrival year of the Berlin TV signal. A new star appears each day, with three guesses and a spoiler-free share option.
- MIT licence for the code. The data keep their own licences (see README).
- Save named birthdays and anniversaries on this device, reopen their sky, and see the next bright star on the signal’s path.
- From above shows an optional green ring for an immediate light-speed reply, with star and known-planet-host counts at the selected year.
- Envelope flights have paper folds, a launch and travel sound, and an arrival chord. The in-flight sound control remembers the device’s preference.
- Fixed date entry across views, recent-date cards, manual locations, timeline years, catalogue count labels, Capella’s classification and the Berlin Olympics caption. Daily-star links keep their target and new message links keep their send date. Keyboard lookup and a text view support exploring stars without a canvas.
- On opening, the view lifts from the horizon into the stars (any touch takes over; not with reduced motion). Panels have a soft depth, and buttons answer the pointer and the finger.
- From above: the signal is a hollow shell of light, bright at its edge, with radio ripples that keep leaving Earth and running out to it (not with reduced motion).
- Links you send (a message, or tonight's star) always use the public https address, and "Show me in the sky" always finishes its turn even if the browser holds back animation frames.
- A shared link now shows a preview picture in chat apps: an envelope on its way to a star.
- The Sun is the same living star in all three views: a turning surface with boiling granules and sunspots, darker at the limb, inside a corona with flames along the edge (still with reduced motion). In your sky it is always true size: a golden-white blaze with glare, whose surface appears as you zoom in.
- Star of the day is now the named star that stays up longest in tonight's dark evening hours where you are (the Sun at least 6 degrees below the horizon, the star at least 15 degrees up, at most 7 hours from dusk), a different one every night and never the same within six months. The card gives exact times to look, with where it rises, how high it gets and where it sets; a star that is below the horizon says when it comes up. Times use your clock where it fits the place and the Sun's time there otherwise. `web/nightwatch.js`, checked in `tests/nightwatch.test.mjs` against the US Naval Observatory's published twilight times for four places, closed-form rise and set times, and a replay of 800 nights at five latitudes.
- A message for a date: the day card offers Birthday, Anniversary, In memory, New baby and Something else, each with three short lines that carry the date.
- Cards open with a gentle fade in, and the numbers count up: the distance on a star page, and the distance and star counts on your day card.
- "Show me in the sky": from a star's page, from the star named on your day card, and before a message is sent, the sky turns smoothly to the star, a ring pulses on it and a note says how high it is and in which direction (or that it is below the horizon).
- Planet cards show the planet's surface map on a slowly turning ball (Mars included).
- Star pages and your day card have "Send it a message" near the top, and a star page links back to your day.
- Message to a star: pick an occasion (just hello, birthday, anniversary, in memory, new baby, thank you, missing you) and tap one of three gentle lines to start from. It is plain text you can change; nothing is sent anywhere. The box now scrolls on short screens.
- A message to a star is now a short 3D film (about nine seconds, never held back by reduced motion; Skip is always there): a paper envelope with an air-mail border, a flap, a wax seal, a letter and a return address "From Earth" is made beside the Earth, leaves it, and flies to the star through the catalogue's own stars with streaking starlight and dust, the light-years to go falling to 0. On arrival the flap opens, the letter flies into the star and the words are written on its surface. It replaces the earlier flat film (and its replay button). Before: the note folded into an envelope, flew along a line toward the star while a light-year counter climbed, and on arrival the words are printed on the star's surface. You can say who it is for, and the saved card carries their name. Skip or Escape jumps to the end; with reduced motion it shows the end straight away. Nothing is sent, and the film says so.
- An occasional shooting star crosses the sky view (not with reduced motion).
- "Sent that day": when your date matches a famous broadcast (the Beatles on Ed Sullivan, Our World, Apollo 8's Christmas Eve, Live Aid, the Arecibo message and others, 15 in all), your day names it, says how far its signal has gone, and links the source. `web/data/broadcasts.json` holds the list; each date was checked against its source.
- Crew log: ten mission patches (first star, Moon, Sun, your birthday, the race, the transit hunt, visit streaks), kept on the device only.
- docs/GAME-PLAN.md: the plan for a daily game and a shareable postcard.
- Regression suite (`npm test`): the astronomy and data checks, a place-and-time test that compares the Sun, Moon, planets and 18 bright stars with JPL Horizons and an independent calculation for six places and four moments, user-journey tests that recompute the facts on screen from the data files, device profiles for Chromium and WebKit, line coverage, and a GitHub Actions workflow that runs it on every pull request. Reference data comes from NASA Exoplanet Archive, JPL Horizons and USNO, saved under `tests/fixtures`. See `tests/README.md`.

### Fixed
- Daytime reloads use the correct sky brightness from the first frame. The help button stays beside the eye on touchscreens, and short star names on date cards are easier to tap.
- The Moon at normal zoom is now a bright Moon with a soft halo as strong as its phase (it was an almost invisible grey speck, even when full), and its name sits above the disc. Zoomed in, the grass no longer fills the view with huge flat blades.
- The message film at phone sizes: the light-years counter sits low and small on short screens instead of covering the envelope; a pale ghost of the envelope no longer hangs under the star on arrival; a white-hot star such as Sirius now shows fine blue-white granulation instead of looking like the Moon.
- The message film runs over the real sky: the envelope is made on screen, flies to the star's true place with the distance to go counting down to 0, opens on the star, and the words are printed on its surface. With reduced motion the end is shown at once, with a "Watch it travel" button.
- Hovering a card no longer shows the name of a star behind it.
- The "Your date" chip brings your day card back after you open a star; the picker stays under "Date & options".
- Specks of starlight no longer show through the ground when looking down (the ground sphere sat too close in depth to the stars).
- Jupiter and Saturn sit within about 0.05 degrees of JPL's positions (they were off by up to 0.14 and 0.21 degrees: their pull on each other was missing).
- Three stars gain a planet from the NASA Exoplanet Archive (`pipeline/refresh_planets.py` brings the lists up to date without rebuilding the catalogue).
- The "Your date" chip opens the date picker again after a date is set; the race readout says "1 light-year" instead of "1 light-years".
- On phones, picking a day in "Your date" no longer opens the "Your day" sheet over the picker before the month and year can be set: the button applies the date there.
- Escape closes an open star or day panel (and the message box).

### Changed
- "Your day" opens with a personal line instead of an age in days: whatever was playing on the radio that day is still travelling, and the bright star it is passing now when one sits near that distance. The share picture says the same.
- Warmer type and colour: Nunito for text (Fraunces stays for headings), a warm off-white for text, and softer violet-tinted panels.
- Mountains: gully and spur shading that still shows at long range, patchy forest and meadow colour, and thinner haze, so distant ranges read as terrain instead of flat silhouettes. Heights are unchanged.
- Meadow grass looks more three-dimensional: curved two-segment blades, sun and back-light on each blade, shaded roots, a mix of fresh, dry and seeding blades, and darker soil between them near your feet.
- Planet globes get limb darkening and a lit atmosphere haze (Venus, Mars, the giants), so they read as round bodies rather than flat discs.
- Saturn, Venus, Uranus and Neptune now have surface textures (Solar System Scope, CC BY 4.0, credited and marked as illustrative) in place of plain colours.
- Planets: the glowing dot now hands over to the lit globe gradually as you zoom (14 to 34 pixels across), instead of popping at 24; Saturn's rings fade in with it.
- Responsive on every screen size: checked at 26 sizes from 280 px wide phones to 2560 px monitors, portrait and landscape, in Chromium and WebKit (tests/e2e-sizes.mjs). Fixed tiny phones (view tabs collapsing, details sheet wider than the screen), the credits sheet covering other panels, the planets panel over the figures card on short phones, and the landscape layout wrongly applying to small portrait phones.
- Hiding the controls now slides the ? button next to the eye button, and it slides back when the controls return.
- Desktop: the place bar is a small fixed box (it no longer stretches), and the text shown when you hover the title now sits on top of it instead of being covered. The browser test now hovers the title and checks that no control or text is covered by something else.
- Fixed the place bar not opening on the live site: its small script was blocked by the site's content security policy. It now lives in its own file (ui.js), and the browser test applies the same policy locally.
- The controls are back in view, only smaller: Star of the day, Transit hunt, Names and a Date & options button sit in the compact bar; the date picker and display options open from it. The whole bar opens on a click or tap.
- The place defaults to this device's location (the browser asks once; the place stays on the device, rounded to about 1 km). Refusing keeps the time-zone guess.
- Phones: the Year field was hidden, so a birthday could not be entered; fixed. The Your date button is first in the row. Sheets (an open bar, a star's details) now take the screen without overlapping the figures or each other. Credits no longer run off a short desktop window. Selects and fields use the page font and dark colours in every browser.
- tests/e2e-ui.mjs drives every control on Chrome, Safari (WebKit) and phone, tablet and desktop profiles with Playwright and checks layout, console errors and device location.
- The place bar now says "date, games" so it is clearly clickable, and the Your date button opens it (it did nothing since the bar was collapsed).
- Phones: fixed the Data & credits box stretching from the top of the screen over the controls; details sheet no longer covers the figures, tap targets are at least 34 px, form text is 16 px, safe-area and short landscape screens are handled. tests/ui-audit.js measures overlaps at a given screen size.
- Phones: a much less crowded screen. One-line header, a one-line place bar that opens on tap (date picker, Star of the day, Transit hunt, options), a three-line figures card that fades out and opens on tap, one scrolling row of moments, and smaller panels, so the sky stays visible.
- Desktop (Windows and Mac browsers): the same place bar that opens on click, smaller type, and the figures card hides its caveat until clicked.

## [0.40.0] - 2026-12-04

### Changed
- The "on this date" facts from Wikipedia are now filtered to cheerful or curious events: anything mentioning killing, war, attacks, disasters, crime and the like is dropped, and an event must also mention something positive (a launch, discovery, opening, record, premiere and so on). In a check over six dates, 63 of 321 events were kept and none of the kept ones matched a list of grim words. It is an automatic filter, so a good event can be missed or an odd one slip through; when nothing passes the panel says so.
- The first-visit introduction now has five cards and covers the birthday card, the Transit hunt, Star of the day and the race.

### Changed
- Picking today, or any date less than about 4 years back, no longer opens a "Your day" card that says you are 0 days old and that the signal has passed 0 stars. The panel only opens by itself when the signal has gone past the nearest star (Proxima Centauri, 4.2 light-years); for recent dates the bottom box says how far a signal sent then has got (in light-hours, light-days or light-years) and when it reaches Proxima, and the panel, if opened, is titled "This day" without the share button.

## [0.39.0] - 2026-12-04

### Added
- Star of the day: one named naked-eye star within 200 light-years, the same for everyone on a given UTC day. It opens the star's panel with a short story (which broadcasts on a short list of famous ones have passed it and when, which arrive later, planets, transit zone), and turns the sky toward it when it is above your horizon. The broadcast list is short and hand-picked (Berlin Olympics 1936 to the 2010 World Cup final).
- A message to a star: a button in every star's panel. You write up to 140 characters and get a card (picture) saying when a real message sent today would arrive there. Nothing is sent or stored anywhere; the card says so.

### Added
- Transit hunt: a small game in "Your sky". Find the 32 naked-eye stars (named stars in the catalogue that sit in Earth's transit zone, Kaltenegger and Faherty 2021) from which Earth can be seen crossing the Sun: tap a star and, if it qualifies, it is added with a short toast; a counter and a hint (the direction and height of an unfound star in the sky you are looking at) live under the Transit hunt button. Progress is stored only on this device ("Start again" clears it).
- "Could they hear us?" in every star's panel: how many radio photons per second one strong TV transmitter (1 megawatt, radiating equally in all directions, about 100 MHz) would deliver to a 100-metre dish at that star, by the inverse-square law (about 1.4 a second at Sirius, one every 6 seconds at Vega, one every 39 minutes at Betelgeuse). It is an illustration, not a detection forecast: real towers beam toward the horizon, Earth's leakage is many transmitters not in step, and a listener would have to separate it from the sky's own hiss.

### Added
- "Your day": picking a birthday (or any past date) now opens a panel with facts computed for that moment: weekday, days old, the Moon's phase, how lit it was and its sign, the Sun's sign (Western tropical zodiac, with a plain note that astrology is not astronomy and that signs on the exact border are flagged), the naked-eye star whose light reaching us now left it about when you were born (distance in light-years = your age), and the signal's reach. A "Share this as a picture" button makes the card (it now carries the weekday, Moon and Sun sign and the starlight fact). An optional button asks Wikipedia's "on this day" service for events on the same month and day in the nearest years to yours; only the month and day are sent, only when you press it, and the text is credited (CC BY-SA 4.0).
- The date picker's Clock list now defaults to this device's time zone by name, then UTC, sun time at the place, and every other time zone; wall-clock time converts correctly across daylight saving (checked: 06:30 on 14 March 1998 is 05:30 UTC in Berlin and 11:30 UTC in New York).

### Changed
- The signal-spreading race is calmer: its button is a small quiet pill, the other boxes fade out while it plays so the picture is the whole screen, and its readout no longer lingers when you leave the From-above view. The bottom boxes are smaller and sit lower.

## [0.38.0] - 2026-12-04

### Added
- Birthday card: after you pick "Your date" (a birthday, say), a "Share it as a picture" link makes a 1080 x 1350 image: "A signal sent from Earth on 14 March 1998 has passed 238 stars so far", with the light-years it has travelled and the stars with known planets, ending with "Passed, not necessarily heard." and the site address. On phones that support it the share sheet opens; elsewhere the picture downloads. It is drawn on the device; nothing is uploaded and the date is only in the picture you choose to share. The numbers are the same ones the page shows (the date's time of day is not used in the picture).

### Added
- "Watch the signal spread": one button (and the last card of the new introduction) plays the signal's growth from the first TV broadcast of the Berlin Olympics in August 1936 to today in about thirteen seconds, in the From-above view. A large readout shows the year, how many light-years out the signal is, how many stars it has passed and how many of those have known planets, with captions as it passes bright named stars and as later broadcasts (such as the Moon landing) go out. Dragging the year slider or pressing Stop ends it. The counts are the same ones the page always shows (reached = the signal's front has passed the star's measured distance; distances carry their uncertainty), only animated; it ends on "Today" with a reminder that passed is not the same as heard.

### Added
- A first-visit introduction: four short cards (what this is, pick a moment, tap a star, look around) with the relevant controls highlighted, skippable, closable with Esc, and reopened any time by a new ? button in the top bar. The only thing stored on the device is a flag that it has been seen (`heard-us-intro-seen` in local storage); nothing is sent anywhere. It does not appear in the scripted `?drive` mode. Prompted by a first-time visitor who could not tell what to do or what the point was.

### Added
- Comet tails: comets brighter than about magnitude 9.5 and within 3 AU of the Sun get a faint tail pointing straight away from the Sun (true direction, from the comet's position and the Sun's). The length is a display rule (longer for brighter comets and nearer the Sun, at most 0.6 AU), not a measured tail, and there is no separate curved dust tail; most comets in the list are fainter than the cutoff, so few show one.

## [0.37.0] - 2026-12-04

### Changed
- A sharper Moon: the surface picture is now built from the USGS/NASA Clementine 750 nm global albedo mosaic (118 m per pixel, listed as public domain by USGS), reprojected to a 2048 px disc (the old one was 1024 px). It sits exactly on the LOLA relief map (the old picture was a little tilted against it), so terminator shading lines up better. Limits, stated: it is grayscale (the faint colour of the old picture is gone, replaced by a light warm tint), the mosaic's exposure seams (strips thinner than about 3 degrees running along rows and columns) are divided out, by at most 18%, which also removes any real feature that thin and long (some rays and rilles may be slightly softened); a gentle tone curve tames the bright southern highlands; the polar edges are filled from the nearest valid data; and brightness is adjusted by eye, not photometric. Only the near-side half was read (about 2 GB streamed, nothing stored).

### Added
- Uranus and Neptune as plain coloured globes (pale cyan, deep blue) once zoomed in enough, oriented by the IAU poles (Neptune's small periodic pole terms left out); they have no visible markings here. Zooming in now also lets fainter planets and comets show (up to about three magnitudes below the naked-eye limit at the closest zoom), which is what makes Neptune (magnitude 7.9) appear at all.

### Changed
- The Telescope tick box, magnification list and eyepiece circle are gone: scrolling or pinching in "Your sky" now zooms all the way from the wide view down to about a minute of arc (the old limit was 1.5 degrees without the telescope), and the planet globes, comet dots and faint stars follow the zoom as before. A small readout at the top shows the field of view while zoomed in. One scroll notch now changes the field by about 17% (was 10%) so the full range takes about fifty notches.
- Saturn's globe has faint cloud bands (a paler equatorial zone, darker belts, softer poles). These are a schematic by latitude, not a measured map.

## [0.36.0] - 2026-12-04

### Added
- Venus as a plain pale-cream globe with its phase in the telescope (same rule as the other globes). Its cloud tops show almost no markings in visible light, so there is no texture, and the radar maps of its surface are not what you would see. Orientation from the IAU pole and rotation (retrograde) but invisible on a plain sphere. Phase checked in the preview on 10 April 2028: a crescent lit on the Sun's side (about 0.56 AU); not measured against a reference.
- "Your sky" is less crowded: the intro sentence shows only when you hover the title, the settings box keeps just the status line, date picker and a new **Names** tick box, and the other options (position, constellations, Milky Way, clouds, faint stars, daylight, phone pointing, telescope) fold into "Display options". The summary box at the bottom is smaller. Names now stay on screen when you press the eye (hide controls); untick Names to hide them. Labels are slightly smaller and dimmer.
- Comets in "Your sky": 156 comets from NASA/JPL's Small-Body Database (a snapshot taken in December 2026 of comets with perihelion within about three years and a total-magnitude parameter of 13 or brighter), moved as simple two-body orbits (Kepler's equation, parabolic and hyperbolic cases included; tested for perihelion distance, period return and symmetry). Shown as a soft dot with a label when above the horizon and brighter than the view's limit (at most magnitude 12); tap for distance, light-time and days from perihelion. Limits, stated: planets' pull and non-gravitational forces are ignored, so positions drift beyond a fraction of a degree away from the element epoch (comets are only shown within 900 days of perihelion); brightness uses the standard M1 + 5 log(distance) + K1 log(r) law, which is often a magnitude or more off, and outbursts or comets found after the snapshot are missing; no tails are drawn.
- Mercury as a globe in the telescope, with its phase: the MESSENGER MDIS global three-colour mosaic (NASA/JHU APL/Carnegie; USGS; public domain; a reduced 17.4 MB copy from Wikimedia Commons, reduced to 2048 x 1024, 613 KB), oriented by the IAU pole and rotation (pole RA 281.01, Dec 61.45, W = 329.548 + 6.1385025 d, NAIF pck00008, without Mercury's small periodic terms, under 0.01 degree). The mosaic is reflectance-corrected to a fixed lighting geometry, so it carries little baked-in shading, and it is nearly grey; the polar edges have no data. Which longitude faces you on a date is not independently checked. Mercury's phase was checked on 30 March 2026 (about 42% lit, dark side away from the Sun).
- Jupiter and Saturn as globes in the telescope (same rule as Mars: once about 24 pixels across). Jupiter wears NASA/JPL/Space Science Institute's Cassini cylindrical colour map (PIA07782, from the December 2000 flyby; 446 KB original, reduced to 2048 x 1024) and is turned by the IAU pole and System III rotation (NAIF pck00008: pole RA 268.056595, Dec 64.495303, W = 284.95 + 870.536 d). Saturn is a plain pale sphere (no cloud map) with rings at their real size and tilt: radii in kilometres as commonly tabulated for the Cassini era (C ring from 74,658, B ring 91,975 to 117,507, Cassini division to 122,340, A ring to 136,775); pole from the IAU (RA 40.589, Dec 83.537). In December 2026 the rings come out almost edge-on, as they should shortly after the 2025 ring-plane crossing (not independently measured here). Limits, stated: Jupiter's clouds are the 2000 snapshot, so the Great Red Spot and the storms are NOT where they are today, and which longitude faces you is not verified (the map's longitude convention was not available); the map is a sphere, not flattened (Jupiter is about 6.5% flatter at the poles; Saturn about 10%); Saturn's ring brightness steps are schematic and Saturn's shadow on the rings and the rings' shadow on Saturn are not drawn; no moons.

## [0.35.0] - 2026-12-05

### Added
- Mars as a real globe: when you zoom in enough that Mars is at least about 24 pixels across, it becomes a lit sphere wearing the Viking colorized global map (NASA/JPL/USGS, public domain; reduced to 2048 x 1024, 473 KB), turned by its IAU pole and prime meridian (pole RA 317.68143, Dec 52.88650, W = 176.630 + 350.89198226 d, the 2009 values in NAIF's pck00008) and lit from the Sun's true direction as seen from Mars, so its phase is right (in December 2026 it is nearly full, close to the Sun's far side). Checked: the pole axis reproduces the published RA and Dec; the map's orientation was confirmed against Olympus Mons, Valles Marineris and Hellas. NOT checked: which longitude faces you on a given date (no independent source consulted), and the 2009 pole values are older than the latest IAU set (a fraction of a degree). The map is false colour with baked-in Viking shading and is not a photograph; no clouds, dust storms or seasonal caps. Only Mars so far; the other planets stay flat discs. Mars also hides behind the mountains when it is low, as it should.

## [0.34.0] - 2026-12-05

### Added
- Real relief on the Moon: the shading near the terminator now follows the Moon's actual topography. A slope picture was baked from NASA's LRO LOLA global shape map (PDS Geosciences Node, `ldem_16`, 16 pixels per degree; the lowest point in it, -8,982 m at 70.3 S 187.5 E, matches the known deep far-side basin floor, which also confirms the map's orientation) and the Moon's shader tilts its surface by those slopes, so craters, rims and mountains throw light and shade where the Sun grazes. Credited in the README and in Data & credits. The slopes are real; the strength is exaggerated 3 times for display, because the real relief is faint (rms slope about 3 degrees). Limits, stated: resolution is that of a 768 px disc (about 4.5 km per pixel at the centre), so small craters are not resolved; the tilt is computed in the view frame, so near the limb with strong libration the relief can be off by a few degrees; the full-Moon photo already carries some baked-in shading, which is untouched. Adds 554 KB to the page.

### Added
- Uranus and Neptune in your sky, with the planet dots: shown only when brighter than the faintest star drawn at the current zoom (Uranus, about magnitude 5.6 in December 2026, is at the naked-eye limit under a dark sky; Neptune, about 7.9, needs the telescope and enough magnification). Magnitudes use the Astronomical Almanac V0 values with no phase term (good to a few tenths). The Planets (from above) view already showed all eight planets.

### Changed
- Cheaper terrain shadows on slow devices: the shadow ray march takes 40 steps normally; if frames stay slow for three seconds even at the lowest pixel ratio, it drops to 14 steps (coarser, less accurate shadow edges on far ridges) and stays there for the session. `?shadowsteps=N` forces a count for comparison. Not measured on a slow device: the saving is expected (14 instead of 40 texture reads per terrain pixel, about 65% fewer, while a light is up) but the real frame-time gain is unknown.

### Added
- Planets can be tapped: the panel gives the altitude, the distance in AU, the light and radio travel time (so every broadcast Earth has ever sent has long since passed the planets: reached, not necessarily heard), the angular size and approximate magnitude.
- Planets grow into true-size discs when you zoom in (telescope): the dot is drawn at the planet's real angular diameter once that is larger than the dot (radii: IAU nominal equatorial/1-bar values; Jupiter came out 40 arcseconds across for December 2026). Still flat: no phase, bands, rings or moons, so Saturn has no rings and Venus is never a crescent.

## [0.33.0] - 2026-12-05

### Added
- Planets in your sky: Mercury, Venus, Mars, Jupiter and Saturn now appear as labelled bright points when they are above the horizon and brighter than the faintest star you could see at that time of day (so Venus and Jupiter can show in daylight). Positions come from the same JPL/Standish elements as the Planets view, tested against Meeus's worked example (Venus on 1992 Dec 20: 0.002 degree in RA and 0.0003 degree in Dec from the book's value, which includes aberration and nutation that we omit, so expect up to about 0.05 degree in general). Brightness uses the Astronomical Almanac magnitude formulas as given by Meeus (Venus came out -4.2, matching the roughly -4.2 expected). Limits, stated: Saturn's rings are ignored (its true brightness can differ by about a magnitude); Uranus and Neptune are not drawn; sizes and tints are display choices; planets cannot yet be tapped, only labelled; and they do not appear in the telescope as discs.
- Point your phone at the sky: on touch devices the settings panel has a "Point phone" checkbox; the view then follows the phone's compass and tilt (the sensor angles are turned into a viewing direction in `web/orient.js`, unit-tested for north, west, flat and zenith poses). Android Chrome uses the absolute orientation sensor; iOS asks for motion permission and uses the compass heading. Limits, stated: NOT yet tried on a real phone (only the maths is tested, and the page loads without errors); portrait only; phone compasses can be off by several degrees until calibrated (wave the phone in a figure of eight; the size of the error was not measured here), so stars may not sit exactly where the real ones are; the view is smoothed, so it lags slightly.

### Changed
- Point phone is smoother: sensor readings now set a target and the view eases toward it every frame (70 ms time constant, independent of frame rate), with a 0.12 degree dead band against sensor jitter, instead of nudging the view on every sensor event. Trade-off, stated: a slight lag of about a tenth of a second. Checked by a phone owner as working; the smoothness change itself is not yet re-checked on the phone.
- Sunrise and sunset light on the land: the Sun's light on the landscape now takes the same air-mass reddening as the Sun's disc (extinction per air mass, softened for display; blue floored at 0.2 so shadows stay plausible), instead of a fixed orange ramp. Direct light on the ground is still dim at a very low Sun (a display choice), so the effect is subtle; brightness and colour are not measured against real photographs.
- Credits: README and the site's Data & credits now also name Natural Earth, the ESO star images, the NASA Moon image, three.js, Meeus and the JPL planet elements.
- `?fps` box shows the graphics renderer name (a software renderer such as "Microsoft Basic Render Driver" explains very low fps).

## [0.32.0] - 2026-12-05

### Added
- Libration: the Moon's face now nods and rocks as the real one does. The point facing Earth is computed from the Moon's position (optical libration, Meeus chapter 53: selenographic longitude and latitude of the sub-Earth point, up to about 7 degrees each way) and the picture is turned to match, so features near the limb come into and out of view over the month.
- Accuracy: tested against Meeus's worked example (12 April 1992): l' = -1.12, b' = +4.18 degrees here against -1.206 and +4.194 in the book (tolerances 0.15 and 0.05 degrees, set by our truncated Moon series).
- Limits, stated: physical libration (under 0.04 degrees) and your own place on Earth (topocentric libration, up to about 1 degree) are ignored. The picture is a single full-Moon view, so the narrow band of the limb that libration brings round from the far side is filled with the opposite limb's texture instead of real data, and the effect only shows in the telescope or at high zoom.

## [0.31.2] - 2026-12-05

### Fixed
- Still slow after 0.31.1 on a Windows desktop browser (Edge): 12 fps, worst frame 160 ms, 59 draw calls, 0.83 M triangles, pixel ratio already at its 0.88 floor, with 4x multisampling. Multisampling is now off everywhere by default; `?msaa=2` or `?msaa=4` turns it back on for comparison.
- Phone check of 0.31.1, one phone, one scene each (not a general result): 64 fps at pixel ratio 2.00 without multisampling (worst frame 50 ms); 34 to 36 fps at ratio 1.40 with it on (worst frames 59 to 235 ms). The earlier look (no multisampling) is therefore the better trade here.
- Limit, stated: the mountain skyline can show slight stair-steps; the Moon's limb stays smooth (soft edge from 0.31.1). Why that Windows machine is slow beyond multisampling (integrated graphics, software rendering, or other work per frame) is not yet known; please send its `?fps` again after this release.

## [0.31.1] - 2026-12-05

### Fixed
- Phones were slow since 0.29.1: the same phone showed 25 and 31 fps (pixel ratio already at its 1.40 floor, 46 draw calls, 0.54 M triangles) after the 2x multisampled post-processing buffers, against 68 to 70 fps before. The multisampled buffers are now used only on screens without a coarse pointer and wider than 720 px (4x, as before, so the desktop look is unchanged); phones render without multisampling. To keep the Moon's edge clean there, its limb now fades over about one pixel in the shader.
- Measured here (desktop AMD GPU, Chrome, 1024 x 768, one scene, GPU synced each frame): 1.71 ms a frame with 4x, 1.30 ms with none. That shows multisampling has a cost but says nothing exact about a phone, whose cost is likely larger; the cause on the phone is inferred from the before/after numbers, not yet confirmed.
- Limit, stated: without multisampling the mountain skyline can show slight stair-steps on phones, softened by their high pixel density. `?msaa=0`, `?msaa=2` or `?msaa=4` in the address overrides the choice, so the three can be compared on a device together with `?fps`.

## [0.31.0] - 2026-12-05

### Added
- The Moon's panel now shows the whole phase cycle: eight pictures (new, waxing crescent, first quarter, waxing gibbous, full, waning gibbous, last quarter, waning crescent) with the current one ringed, the Moon's age since the last new Moon, and the times of the next first quarter, full Moon, last quarter and new Moon (UTC). From the southern hemisphere the pictures are mirrored, as the real Moon appears there. It follows the date you pick, so you can step through the cycle with the date and time picker.
- Accuracy: phase is the Moon-minus-Sun ecliptic longitude (0 new, 90 first quarter, 180 full, 270 last quarter), from the same Meeus series as the sky. Tested against USNO times for four phases of January 2024: the computed times fall within 6 minutes (last quarter +2 min, new +1 min, first quarter -5 min, full +6 min), so "good to about half an hour" is a safe statement for other dates, not a measured bound. Not modelled: libration, and the small difference between geocentric and your own view for timing.
- The Moon in the sky itself was already drawn from the real geometry: its position (with parallax for your place) and the Sun's, with the lit side facing the Sun, so quarter Moons show a straight terminator and crescents curve toward the Sun; positions and illuminated fraction are tested against Meeus's worked example and USNO new and full Moons.

## [0.30.0] - 2026-12-05

### Added
- Real images, not illustrations, for the three stars that interferometers and ALMA have resolved: Betelgeuse (ESO/M. Montargès et al., VLT/SPHERE, December 2019, during its great dimming), Antares (ESO/K. Ohnaka, VLTI/AMBER reconstruction in one infrared carbon-monoxide line, 2017; a model-fitted map rather than a photograph) and R Doradus (ALMA (ESO/NAOJ/NRAO)/W. Vlemmings et al., radio, one of three images from July and August 2023; shown here for the catalogue entry HIP 21479, whose position, RA 04h36m45s and Dec -62 04', matches R Doradus). All three are licensed CC BY 4.0 per ESO's usage terms and are credited in the panel and under Data and credits; they were cropped and reduced (total about 50 KB). The panel says plainly that these are real but single-band or false-colour, and that the stars are far too small to show as discs in ordinary telescopes.
- The three flattened balls for Altair, Vega and Regulus from 0.23.0 stay as they are (no resolved image is used for them).

## [0.29.1] - 2026-12-05

### Fixed
- Moon edges were jagged and, in daylight, the Moon was a black blob. Edges: the post-processing buffers (used for the star glow) had no multisampling, so every edge, the Moon's limb and the mountain skyline included, was stair-stepped; they are now 4x multisampled (2x on phones) and the Moon's mesh has 128 x 64 segments instead of 48 x 24. By day the unlit part of the Moon is now see-through (it is simply the sky, as in real life) and the lit part is brighter than the sky, so a waxing or waning Moon looks right against blue instead of a black disc. At night nothing changes.
- Not fixed, stated: a thin daytime crescent is only a pixel or two wide when you zoom far out, so it can still be hard to spot until you zoom in; the Moon label marks it. Multisampling costs some frame time (the adaptive pixel ratio from 0.22.0 backs off if the phone struggles); please send `?fps` numbers again.

## [0.29.0] - 2026-12-05

### Added
- The Moon now has its real surface: the maria, craters and rays of the near side, from NASA Goddard's LRO-based "Full Moon" visualization (NASA Image and Video Library, GSFC_20171208_Archive_e000868, a 3240 px original, cropped to the disc and reduced to 1024 px, 215 KB), credited under Data and credits. The picture is turned the way the real Moon is turned on your sky: north up, and the tilt follows the Moon's position, so a high Moon in the south looks tilted as it really does. The phase shading, earthshine and horizon reddening from earlier releases are applied on top.
- Limits, stated: a rendering made for the full Moon (it carries a little baked-in shading and no true shadows at the terminator), so crater relief at the terminator is not real; only the near side exists; libration (the Moon's nodding, up to about 7 degrees) is ignored, so features near the limb do not creep in and out; brightness is a display value.
- Also: the `?fps` box now rounds the pixel ratio to two decimals. Thanks for the phone screenshots: about 68 to 70 fps at pixel ratios 1.87 and 1.59 in daylight, one slow frame of 48 ms in the first (a single phone, one scene; not a general result).

## [0.28.0] - 2026-12-05

### Changed
- New "Pick a date and time" box in the Your-sky settings: day, month, year (type it, 1900 to 2100), hour and minute, plus which clock you mean: your device's time zone (default), UTC, or sun time at the place (no time zones). The sky shows that exact moment and the heading says it, e.g. "The sky on 6 Aug 1995, 21:30 (UTC)". For a date up to now the signal timeline counts from that moment; for a future date you get the sky only. Impossible dates (31 February) are refused with a message.
- Replaces the three drop-downs that sat inside the "Your birthday" button (a select nested in a button misbehaves on some browsers, which is the scrolling problem you reported). The chip is now called "Your date" and opens the new box.
- Notes: the device time zone uses the rules your browser knows for that date, which assumes you are at the place; for another place use UTC or sun time. Planet positions are checked only for 1900 to 2050 (about 0.2 degrees), so dates beyond 2050 are less accurate for planets. The 10 pm default for the event chips is unchanged and now says "10 pm local sun time" in the heading.
- Checked in the browser pane: valid date, impossible date, future date and the heading text. Not checked on a real phone.

## [0.27.0] - 2026-12-05

### Changed
- Valley mist now follows the ground: it pools in the low land (density falls with height above the meadow, scale 220 m), is patchy (low-frequency noise) and thickens with distance. The old flat pale band that hung at a fixed height at the horizon is removed (it ignored the terrain). The strength is a look-right choice, not a measured fog density; it is the same in every season and hour. The mountains are low by design, so the effect is subtle.

## [0.26.0] - 2026-12-05

### Added
- Gentle camera inertia: a flick of the finger or mouse keeps the view turning and slows to a stop (decay time about 0.4 s), and a touch stops it at once. Off when reduced motion is requested. Only the "Your sky" view; the other views keep their own controls.
- Checked: the coasting step and its decay (a set velocity turned the view from 100 to 117 degrees and slowed). Not checked: how a real flick feels on a phone or trackpad; the browser pane has reduced motion on, so the drag-to-velocity part could not be exercised there. The phone gyroscope option is not built (it needs a real device to test).

## [0.25.1] - 2026-12-05

### Changed
- The credits now say the exoplanet list is a snapshot from early December 2026 (the file date of the download was 2 December 2026) and that later discoveries are missing.

## [0.25.0] - 2026-12-05

### Fixed
- Alpha Centauri (Rigil Kentaurus, A+B) is now at 4.365 +- 0.004 light-years instead of 4.321 (Hipparcos reduction, about 1% short). The new value is the orbit-fitted parallax of the pair, 747.17 +- 0.61 mas (Kervella et al. 2016, A&A 594, A107, arXiv:1610.06079). A separate orbital fit (Pourbaix and Boffin 2016, 743 +- 1.3 mas, 4.389 ly) differs by about 0.5%, so the true uncertainty is larger than the quoted 0.004; the entry in `pipeline/curated_distances.json` says so. Only this one star's row changed (checked by diffing the rebuilt file against the old one).
- Not changed: Aldebaran is 66.6 ly here (Hipparcos new reduction) against 65.3 in the older reference list used by the validation script; the newer reduction was kept.

## [0.24.1] - 2026-12-05

### Fixed
- The 0.24.0 entry quoted a range for real earthshine strength that I had not checked against a source; the sentence now says no measured ratio was checked. No code change.

## [0.24.0] - 2026-12-05

### Added
- Earthshine: the dark part of a crescent Moon now glows faintly blue-grey, as sunlight reflected by the Earth lights it. Strength follows the Earth's phase seen from the Moon (nearly full when the Moon is new): `(1 - lit fraction)^1.5`, at most about 1/35 of the sunlit brightness at the darkest. This is a display value chosen to look plausible, not a computed albedo (real earthshine varies with the Earth's cloud cover and the season; I have not checked a measured ratio, so the 1/35 is only a look-right choice). No Moon surface texture yet.

## [0.23.0] - 2026-12-05

### Changed
- The star picture in the info panel is now a rendered ball instead of a CSS gradient: edge darkening (a linear law with one typical coefficient, 0.6, for every star; not computed per star), colour from the star's temperature, no surface detail.
- Altair, Vega and Regulus are drawn with their measured flattening, from the table in van Belle 2012 (A&ARv 20, 51), which lists the original papers. Altair (Monnier et al. 2007): equatorial radius 2.029 +- 0.007, polar 1.634 +- 0.011 solar radii, inclination 57.2 +- 1.9 deg, spin 92% of break-up. Vega (Peterson et al. 2006): 2.873 +- 0.026 and 2.306 +- 0.031, inclination 4.5 +- 0.3 deg, 92%. Regulus (McAlister et al. 2005): 4.16 +- 0.08 and 3.14 +- 0.06, inclination poorly constrained (about edge-on), 97%. The panel shows these measured radii in place of the main-sequence estimate for these three, and no longer says "this illustration draws it round". This also closes the earlier to-do about checking the Altair and Vega flattening numbers (the numbers are now sourced; the earlier line quoted none).
- Gravity darkening (von Zeipel; poles hotter and brighter, equator dimmer) uses the exponent from the papers' fits: 0.19 for Altair (measured), 0.25 for Vega (fixed by the authors) and Regulus (0.25 +- 0.11). The rotation rate follows from the measured shape with a Roche model (for Altair this reproduces the published 92%). Stated simplifications: the surface is a spheroid (a Roche surface differs by a few percent at this flattening), the brightness law is bolometric rather than one colour band (so pole-to-equator contrast is indicative), and the spin axis is drawn vertical, not in its true sky direction.
- Tests (`tests/starball.test.mjs`): shape ratio matches the oblateness, pole-on is round, centre brighter than limb, pole brighter than equator.
- Not done: real interferometric images (Betelgeuse, Antares, R Doradus); a full 3D, rotatable star view; per-star limb darkening (Claret tables).

## [0.22.0] - 2026-12-05

### Added
- Adaptive pixel ratio: when frames take longer than about 22 ms (under roughly 45 fps) for a second, the page draws 15% fewer pixels (never below 70% of the screen's ratio, and never below 0.75 device pixels per CSS pixel); after 12 s of calm it creeps back up by 10% steps, waiting twice as long after each raise that had to be undone (a 60 Hz screen caps the frame rate, so a fast frame says little about spare capacity). The canvas, the bloom buffers and the star sizes follow, so stars keep their on-screen size. `?pr=1.5` fixes the ratio for testing; scripted `?drive` checks and hidden tabs never adapt. The `?fps` box already shows the current ratio.
- Under the hood: point sizes are written for the screen's nominal ratio and now multiplied by one shared scale in the shader (before, the ratio was baked into them).
- Not verified: the controller's behaviour on a real slow phone (the browser pane throttles animation frames, so only the resize path was checked: a 0.7 step shrank the canvas from 1280x960 to 896x672 with star appearance unchanged). Please send `?fps` numbers and say whether the picture softens.

## [0.21.0] - 2026-12-05

### Added
- Optional sparse clouds, a new "Clouds" tick box, **off by default** (clouds hide the stars behind them, which would work against the point of the site). A flat layer of generated noise clouds drifts slowly across the sky; they fade out near the horizon, are drawn behind the mountains, are white by day, warm and dim at sunset, and a faint grey in moonlight. Their colour is a display value, not a photometric one; the cover fraction is not measured and they do not cast shadows or follow real weather. When off they cost nothing (the layer is not drawn).
- Not done: clouds are not lit from within by the Sun's glow at the edges beyond a simple brightening toward it; not checked on phones.

## [0.20.0] - 2026-12-05

### Changed
- The daytime and sunset sky is now computed from physics instead of a painted gradient: single scattering by air (Rayleigh, wavelength dependent, coefficients at 680/550/440 nm from Nishita 1993 and Bruneton and Neyret 2008), a little haze (Mie, forward peaked, g = 0.76; the haze amount, 8e-6 per metre at sea level, is an assumed clear-air value), and a thin ozone layer on the Sun's path (approximate). Result: blue zenith, paler horizon, a bright halo toward the Sun, and orange then pink toward sunset, with the colour depending on the angle from the Sun. The same formula sets the haze colour on the mountains, so distance fades into the sky's own horizon colour. The model takes over from the old table between Sun heights of -5 and +1 degrees; deeper twilight and night keep the hand-keyed colours.
- Limits, stated: one scattering event only (real twilight is brighter and less saturated), the Sun's path to the scatter point is its air mass times 0.37 (assumption), no ground bounce, no Earth shadow, no clouds. Colours are a plausible rendering, not calibrated against measured sky radiance. New tests check the colour order (blue zenith, orange horizon at sunset, redder as the Sun sinks, brighter toward the Sun).
- Code: `web/skymodel.js` holds the model in JavaScript (tested) and the same formula as GLSL.

## [0.19.0] - 2026-12-05

### Added
- Mountains now shade each other and the plains when the Sun (or Moon) is low: a soft shadow is found per pixel by marching a ray from the ground toward the light over the terrain's own height grid (40 steps, up to 2.1 km above the ground, so shadows are about 2.1 km divided by the tangent of the light's height long, at most 30 km). Penumbra width is a fixed display value (about 1/24 of the distance), not the Sun's true 0.53 degree size. At a Sun height of 3.6 degrees the valleys show long cast-shadow bands; in a pixel comparison of the same views, shadows changed 0.5 to 1.1% of the screen (the generated hills are low and hazy by design, so the effect is subtle). The meadow, grass blades and clouds are not shadowed yet.
- Not measured: frame cost on phones or integrated GPUs (40 texture reads per terrain pixel while a light is above the horizon). Please send `?fps` numbers from a phone at sunset.

## [0.18.2] - 2026-12-04

### Fixed
- CHANGELOG for 0.18.1 said the horizon Sun is squashed to about 80%; the code's own refraction gives about 86% (94% at 2.4 degrees). Text corrected; no code change.

## [0.18.1] - 2026-12-04

### Changed
- The Sun and Moon redden near the horizon and are squashed vertically. Colour: the same air-mass extinction as the stars (B 0.33, V 0.20, R 0.12 mag per air mass, Kasten and Young air mass), but softened for display (the colour ratios are raised to the power 0.4, because applied in full they would turn the horizon Sun deep red); so the tint is approximate, not a measured sunset colour. Shape: refraction lifts the lower edge more than the upper, so the disc's apparent height is its true height minus the difference of the Saemundsson refraction at the two limbs: about 94% at 2.4 degrees altitude and about 86% at the horizon (computed with the code's own refraction function). A full sunset or moonrise sits behind the generated hills for most bearings, so you may see only the glow.
- Not changed: brightness of the Sun and Moon (they are drawn saturated); no sky-brightness model.
- Debug handle `bodies` added to the `?drive` handles for checks.

## [0.18.0] - 2026-12-04

### Changed
- Stars near the horizon now dim and redden the way they do through a real atmosphere. The old rule (a simple fade within 8 degrees) is replaced by the air mass along the line of sight (Kasten and Young 1989: 1 at the zenith, about 38 at the horizon, tested against their table to 1%) times an extinction of 0.20 magnitudes per air mass in V, with 0.33 in blue and 0.12 in red (typical clear-sky textbook values; real sites range from about 0.15 to 0.3, so this is a stated assumption, not your local sky). A star at 10 degrees loses about 1.1 magnitudes; at the horizon about 7.6, so only the brightest survive, and their colour shifts toward orange. Sirius or Canopus low in the sky stay visible, faint stars vanish before the mountains do.
- Not done: the Sun and Moon are not reddened near the horizon yet, and the sky's own brightness (airglow, light pollution) is not modelled.

## [0.17.1] - 2026-12-04

### Fixed
- The `?fps` corner box counted only the last render pass of a frame (it showed "1 call, 0.00 M tris"). It now adds up all passes of the previous frame. Note: with `?drive` (the scripted-check mode) the page draws on a 120 ms timer, so its fps is meaningless; use plain `?fps`.

## [0.17.0] - 2026-12-04

### Changed
- Performance, first step: the mountain mesh is split into 48 chunks (16 compass wedges by 3 distance bands) that the renderer skips when they are out of view, and the mesh itself is about 30% lighter (2,400 x 210 instead of 2,880 x 250 points; the skyline steps are about 0.15 degrees). Triangles drawn per frame while looking along the horizon fell from about 0.89 million to 0.64 million (measured with the renderer's own counter). Looks the same.
- Measured: on this desktop (AMD RX 9060 XT, 1024 x 768) a frame takes about 1.3 to 2 ms, so frame rate there is not the limit. Nothing is measured yet on a phone or a laptop with integrated graphics; that is the open question.

### Added
- `?fps` in the address shows frames per second, the slowest frame of the last second, draw calls, triangles and pixel ratio in the corner, for checking real devices (add `?fps` to the live address on a phone and send me the numbers).
- `tests/terrain.test.mjs` checks that the chunks cover every triangle once and can be culled.

## [0.16.3] - 2026-12-04

### Changed
- The Milky Way is rebuilt from the complete Gaia download: 1,800 of 1,800 chunks, a random sample of 1.99% of Gaia DR3 (35.6 million stars fainter than G = 14, scale 50.3), four times the sample of v0.15.x. With less noise the smoothing could be finer (Gaussian sigma 0.35 degrees in the dense band, 0.7 or 2 degrees where the sample is thinner, so features of about a degree and larger), and dust lanes and star clouds are crisper. Brightness percentiles are almost unchanged from the 0.47% build, so the display settings stay. Still a computed brightness map, not a photograph, and the display brightness is not calibrated.
- `pipeline/build_glow.py` defaults updated; the credits box states the new sample size.

## [0.16.2] - 2026-12-04

### Changed
- Mountains lowered at Kishan's request, to leave the night sky open: the skyline now reaches about 5 degrees at its highest and averages about 3 degrees (v0.16.1 reached about 20), with the same lighting, rock, gullies and haze. The snow line is lower so the highest peaks still carry a little snow. Generated terrain, not a real range; the terrain test now checks these heights.

## [0.16.1] - 2026-12-04

### Changed
- Mountains refined: taller and more pointed (generated peaks up to about 5 to 8 km relief, so a skyline of up to about 20 degrees on the highest bearings; this is invented, not a real range), sharper crests, gullies running down the steep faces, rocky faces above the forest, and a snow line that follows height and wanders with the terrain instead of one flat level. Day and moonlight checked in the browser pane at a few bearings; the same generated terrain every time.

## [0.16.0] - 2026-12-04

### Changed
- The mountains are now a real 3D landscape instead of three painted bands. `web/terrain.js` generates a heightfield (slope-damped ridged noise, 56 km out, peaks up to roughly 3 to 5 km, nothing copied from a real place) and the sky view draws it as a mesh with surface normals: slopes facing the Sun or Moon are lit and the others fall into shade, forest, bare rock, scree and snow follow height and steepness, near slopes get fine rocky relief, and haze thickens with distance so ridges fade behind each other. In moonlight and starlight the colour washes out. The skyline is read from the same mesh, so stars behind a peak are still hidden and cannot be tapped.
- Still generated, not your real surroundings, and said so in the credits. It does not shift as you walk (the peaks are kilometres away; the meadow still slides past).
- Tests: `tests/terrain.test.mjs` (same terrain every time, flat meadow near you, peak height, skyline elevation, unit normals).
- Not measured: how the mesh (about 0.7 million points) performs on phones; the checklist asks for it.

## [0.15.2] - 2026-12-04

### Changed
- The Milky Way is crisper where the data allows it: in the bright band, where the sample holds many stars per area, the smoothing is now 0.5 degrees (it was 1); it stays 1 and 3 degrees where the sample is thinner. Dust lanes and star clouds show more structure. The brightness curve is more compressive, so the brightest star clouds keep their gradients instead of washing to white.
- This is as sharp as an honest map from this sample can be: it holds 0.47% of Gaia's stars (8.5 million of them, more as the download continues), so structure under about a degree is not in the data and is not invented. Rebuilding with more of the download (`python pipeline/build_glow.py sources/gaia web/data`) will sharpen it further.

## [0.15.1] - 2026-12-04

### Fixed
- The Milky Way glow no longer breaks into blotches when you zoom in. The blotches were noise in the data itself: each 0.25 degree cell holds only a handful of sampled stars, and one bright star in a cell was scaled up hundreds of times. The map is now smoothed on the sphere (Gaussian, 1 degree, widened to 3 degrees where the sample is thin), so it shows broad structure and the large dust lanes smoothly at any zoom, and nothing finer than about 2 degrees.

### Corrected
- The glow was described as "a 2% random sample scaled up by 50". That was wrong. The download covers Gaia stars with random_index below about 8.2 million, which is a random sample of 0.46% of Gaia DR3 (the 2% download is still running and not finished); the old map also used the wrong scale factor. `pipeline/build_glow.py` now derives the sample fraction from the chunks it finds (scale 219.9 for this build) and refuses to build if chunks are missing. The map is therefore about 25 times brighter in the plane than before (Galactic centre region 22.0 instead of 25.5 mag per square arcsecond, G band, for stars fainter than G = 14 only); the display gain was lowered to keep the look. It is still a display brightness, not a calibrated surface brightness. A rebuild once more of the download has arrived will make it less noisy.

## [0.15.0] - 2026-12-04

### Added
- Planets view: a small Earth globe that turns at the sidereal rate (15.041 degrees an hour against the stars; the camera is fixed to the stars, so what you see is that turn), with the day/night line from the Sun's direction (`sunPosition`, about 0.01 degrees), a 30 degree lat/lon grid, and your place marked with a gold dot, plus how high or low the Sun is at your place (geometric, no refraction or twilight). It follows the clock and the time controls; above 1 day per second it is too fast to draw, and says so.
- Coastlines from Natural Earth 110m (public domain, naturalearthdata.com), rounded to 0.1 degree (about 11 km, finer than the 110m data's own accuracy), 57 KB in `web/data/coast.json`, built by `pipeline/build_coast.py`. Credited in the data and credits box.
- Tests: the sub-solar point (latitude 23.44 at the June 2024 solstice; 1 January 2024 12:00 UTC against almanac values, longitude within 0.15 degrees) and the sidereal rate.

## [0.14.0] - 2026-12-04

### Added
- Planets view: time controls. Real time, 1 hour per second, 1 day per second, 10 days per second, and Back to now. The planets move along the same Standish/JPL elements as before (within about 0.2 degrees of SOFA/ERFA, 1900-2050), the date and time (UTC) are shown, and the orbit lines are redrawn only when the date has moved by about ten years. With reduced motion on, the clock steps once a second instead of moving smoothly.
- Earth's orbital speed, shown live: vis-viva, v^2 = GM(2/r - 1/a), from the same elements, GM(Sun) = 1.3271244e20 m^3/s^2 (IAU 2015). Unit-tested against astropy's built-in JPL-based ephemeris on 7 dates 1949-2047 (all within 0.001 km/s; the test allows 0.01), against the textbook perihelion (30.29 km/s) and aphelion (29.29 km/s) values, and against the finite difference of the positions. It is the speed of the Earth-Moon barycentre; the Moon swings Earth itself by about 12 m/s either way, not included.
- The panel says plainly that at true real time the motion is nearly invisible, with the actual figure for the current zoom (days per pixel).
- "Send a signal now": a light-speed ring starts at Earth at that moment and grows at c (1 AU per 8.3 minutes), centred where Earth was when it was sent (Earth moves on, the ring does not). Pressing it above 1 hour per second drops the rate to 1 hour per second, because at 1 day per second the ring leaves the picture in under a second. Reached, not necessarily heard: the panel repeats that the oldest broadcasts are about 100 light-years out, a ring some 6 million AU wide.

### Changed
- The Planets panel keeps the long notes behind a "How this works, and sources" fold, to stay compact.

## [0.13.0] - 2026-12-04

### Added
- Star close-up: for stars the catalogue classes as main-sequence or dwarf (not white or brown dwarfs), the panel now shows how big the star is next to the Sun, drawn at the same scale, with the radius in solar radii. The radius comes from the star's absolute magnitude on the dwarf sequence of Pecaut & Mamajek (2013, ApJS 208, 9, updated table). Checked against Gaia DR3 FLAME radii for 171 nearby dwarfs: median ratio 1.05, 90% of stars within a factor of 1.28, so the panel says "uncertain by roughly 30%". (A first attempt using luminosity and our colour temperature came out 45% too large for the same stars, because our colour temperatures read cool, so it was dropped.)
- Giants, subgiants, white dwarfs and stars without a catalogue class show no size: the main-sequence relation would be wrong for them.
- Altair and Vega carry a one-line note that they are measurably flattened by fast rotation (Monnier et al. 2007, Science 317, 342; Peterson et al. 2006, Nature 440, 896), and that the ball is drawn round. No numbers for the flattening are shown because they were not checked against the papers' full text. No real interferometric images are included.

## [0.12.1] - 2026-12-04

### Fixed
- Stars hidden behind the mountains no longer get name labels floating over the ridge, and tapping the mountain no longer opens a star that is behind it. (The stars themselves stay hidden: they really are below the skyline.)

## [0.12.0] - 2026-12-04

### Added
- The Milky Way is back, drawn from real data: the summed light of the Gaia DR3 stars fainter than G = 14 (the ones too faint to draw one by one), computed per 0.25 degree cell from a 2% random sample of Gaia scaled up by 50, with the colour of that light from Gaia's BP and RP fluxes. The dust lanes appear where Gaia sees fewer stars. It is a computed brightness map, not a photograph, and it is statistical: a 2% sample is noisy in the sparse regions and does not include the stars already drawn individually. Brightness scaling is a display choice, not a calibrated surface brightness. It fades as the sky brightens and the "Milky Way glow" tick box turns it off. Settings and credits say so.
- Data: `web/data/glow.bin` (about 2 MB), built by `pipeline/build_glow.py` from the Gaia aggregates fetched earlier via GAVO (all 720 declination rows were already complete).

## [0.11.0] - 2026-12-04

### Added
- Sky colour follows the Sun: night, astronomical, nautical and civil twilight (purple to orange glow on the Sun's side), sunrise and a blue day sky, for tonight or for the date of the chosen moment. The faintest star you can see follows the Sun's height too (full dark about magnitude 6.5, only the brightest around civil twilight, none in daylight), using rough textbook values, not a measured sky model. The colours are an artistic gradient, not a physical atmosphere calculation. The landscape light and haze follow the sky; a "Daylight" tick box in the settings turns it off to always show the night sky.
- Walk around: W / Up arrow forward, S / Down arrow back, A / Left and D / Right sideways, Shift to hurry. The meadow slides past (about 2 m per second); the stars, Sun, Moon and mountains are effectively at infinity and stay put. Drag still turns your head.

### Changed
- Trees, bushes and distant lights from v0.10.0 are removed: too distracting. The valley mist stays.
- Mountains are shorter (far range about 6 degrees at most, middle about 3, hills about 1.5), more jagged, with slanted lit and shaded rock faces and snow on the highest far peaks. Still generated, not a real place.
- Star glow (bloom) is switched off against a bright sky (it made a large ghost circle in daylight).
- Reached-rings follow the stars: when daylight hides a star its ring goes too.

## [0.10.0] - 2026-12-04

### Added
- Trees and shrubs in "Your sky": about 700 low-poly silhouettes (conifers, broadleaf trees, bushes) grouped in clumps with open gaps, none within 22 m of you, dark with the crown catching skylight or moonlight, sinking into haze with distance. A thin valley mist lies between the far and middle mountain ranges, and a few dozen faint far-off lights sit on the middle slopes.
- All generated from a fixed random seed (the same view every visit), invented for atmosphere and not a real place; the tree shapes are stylised, not botanical. They never hide the sky behind the 22 m clearing, and phones draw half as many.

## [0.9.2] - 2026-12-04

### Changed
- Star close-up: for stars whose temperature is estimated from Gaia colour, the caption now says it is uncertain by roughly 10 to 25%. Checked against Gaia's own temperatures (GSP-Phot) for 600 stars: our colour table reads a median 5% cooler, and 95% of stars agree within 27% (worse for red dwarfs, where the two methods themselves disagree). The rounded "about 5,800 K" figure promised more precision than that.
- Accuracy notes (no behaviour change): the brightness of a few faint stars without a measured V magnitude is estimated as Gaia G + 0.4; red dwarfs are really fainter in V by up to a magnitude, which affects at most 7 of the 8,891 naked-eye-flagged stars.

## [0.9.1] - 2026-12-04

### Fixed
- The controls never went away for anyone whose device asks for reduced motion (common on Windows with animations turned off): v0.2.1 kept them on screen. They now hide after a few seconds of stillness there too, instantly instead of fading, and come back on any movement.

## [0.9.0] - 2026-12-04

### Changed
- "Your sky" landscape rebuilt. A meadow of tens of thousands of grass blades around you (bending in a light breeze), lit by faint skylight and, when the Moon is up, by the Moon (stronger for a fuller, higher Moon). You can now look down to 60 degrees below the horizon to see it. Beyond it, three mountain ranges with sharp ridged peaks: the far range is hazier and paler, the near hills darker (atmospheric perspective), with slanted erosion texture, a faint lit crest and moonlit faces. A soft airglow along the horizon makes the silhouettes readable.
- The landscape is generated for atmosphere, not a real place, and the colours are an artistic choice (real night scenes vary a lot); the credits already say so.
- The two left-hand panels are smaller: shorter intro, location and options packed into rows, shorter wording.
- Controls fade after a few seconds of stillness (as since v0.2.1) and come back on any movement; now also: resting the pointer on a control keeps it up, and a drop-down no longer keeps the controls on screen after you choose a value. The Planets panel is part of the fade too.

## [0.8.2] - 2026-12-04

### Fixed
- On a phone held upright, the telescope caption sat on top of the page title. It now sits between the settings box and the figures panel. (Found by emulating a 375 by 812 Android phone in the browser pane; not yet checked on a real phone.)

## [0.8.1] - 2026-12-04

### Fixed
- Event facts re-checked against their cited sources (accuracy review). The Berlin 1936 text said "about 160,000 people watched in public TV rooms"; the cited Federal Archives page does not say that. It says the opening ceremony was watched by just under 1,000 people in the city's public TV rooms and was the first live-broadcast event in television history, so the text now says exactly that. The Beatles text no longer names the Madrid dish (not in the cited pages), and notes that NASA's 2008 announcement gave Polaris as 431 light-years while the site uses the newer Gaia-based 445 to 448. The Moon landing time, the Polaris transmission time (7 p.m. Eastern = 00:00 UTC on 5 February) and the "530 million" scale of the audience were confirmed.

## [0.8.0] - 2026-12-04

### Added
- Telescope mode in "Your sky" (Settings, "Telescope"): a circular eyepiece with 10x, 30x, 100x or 200x magnification (the mouse wheel steps through them). The circle shows the true field of an eyepiece with a 50 degree apparent field: 50 degrees divided by the magnification (so 30x shows 1.7 degrees, 200x shows 15 arcminutes), and a caption says how much sky that is next to the Moon's 31 arcminutes. At 100x the Moon fills the eyepiece.
- Nothing is invented: stars stay points (as in a real telescope), and they come from the same catalogues as the rest of the sky, with Gaia stars streamed in down to about magnitude 14, so very faint stars (and any galaxies, nebulae or planets' discs) are not shown. Sky positions keep the accuracy stated for the sky itself; magnification does not add detail. The Sun and Moon use the v0.6.0 positions (Moon within about 0.2 degrees), so at high magnification their place can be off by roughly their own width.
- The eyepiece disappears in the other views and when the telescope is switched off, which restores your earlier field of view.

## [0.7.0] - 2026-12-04

### Added
- A third view, "Planets": the eight planets seen from above the ecliptic, for today or for the date of the chosen moment. The orbits are drawn to scale; the Sun and planets are dots, not to scale (to scale they would be invisible). Rings mark how far a signal travels in 1, 2 and 4 light-hours, and the panel says how long a signal leaving Earth takes to reach Mars, Jupiter and Neptune at those positions (the Moon: 1.3 seconds). It ties the view back to the question: this is the first few light-hours of a journey that has taken our oldest broadcasts light-years.
- Source and accuracy: planet positions from the approximate Keplerian elements of E. M. Standish (JPL, "Keplerian Elements for Approximate Positions of the Major Planets", Table 1, valid 1800-2050); Earth is the Earth-Moon barycentre (a few thousand km, invisible at this scale). Checked here against the SOFA/ERFA planetary series (via astropy), sampled 1900-2050: heliocentric direction within 15 arcseconds for Earth, 13 for Mercury, 21 for Venus, 57 for Mars, 51 for Neptune, 95 for Uranus, 340 for Jupiter and 632 for Saturn (0.18 degrees, the worst case), radius within 0.02 AU. The panel says positions are within about 0.2 degrees. Outside 1800-2050 the screen says positions are extrapolated and less certain. Tests cross-check Earth against the independent Sun series.
- Not included: dwarf planets, moons, comets, spacecraft.

## [0.6.0] - 2026-12-04

### Added
- The Sun and Moon in "Your sky", at their real angular size (about 0.5 degrees across, so smaller than most drawings), in the right place for the date, with the Moon's phase shown as a lit disc. Tap either for a panel with its angular size, distance, how much of the Moon is lit, and Sun, Moon and Earth-seen-from-the-Moon (about 1.9 degrees wide) drawn at true relative size. The hills hide them below the horizon; the Moon is shifted for parallax and both for refraction. When the Sun is up the screen says the stars are drawn without daylight.
- Sources and stated accuracy: Sun from Meeus, *Astronomical Algorithms* (2nd ed.) ch. 25, within about 0.01 degrees; Moon from the truncated series of ch. 47, within about 0.2 degrees (tested against the book's Example 47.a: longitude 0.09 degrees off, distance 44 km off); lit fraction from ch. 48, within about 1 percentage point (tested against Example 48.a and the real new and full moons of January 2024). Tests are in `tests/astro.test.mjs`.
- No surface detail is drawn on the Moon, and no eclipses are modelled.

## [0.5.0] - 2026-12-04

### Added
- Star close-up: the panel of a tapped star shows a small shaded ball in the star's colour, darker toward the edge, only where a temperature is known (catalogue temperature, or estimated from Gaia colour for streamed stars). It is labelled as an illustration: colour from temperature, size and surface detail not real. Nothing is drawn for a star with no temperature.
- Not yet: real radii, measured flattening (Altair, Vega, Regulus) and real interferometric images for the few resolved stars. They need data we have not downloaded; they are planned.

## [0.4.0] - 2026-12-04

### Added
- The sky as it was on the day of a moment. Choosing an event or entering your birthday now turns "Your sky" to that night, 10 pm local mean solar time at your longitude (so no historical time zones are needed), and says so on screen. "Back to tonight" returns to the live sky. The signal rings still show how far the broadcast from that moment has reached by today.
- Positions are the catalogue's (J2000) turned by precession for that date. Stars' own motion is not applied; the on-screen note says so.

## [0.3.0] - 2026-12-04

### Changed
- "Your sky" has a better horizon: two layers of generated hills, hazier in the distance, and textured ground that fades into haze. Stars set behind the hills. The landscape is generated for atmosphere and is not your real surroundings; the credits say so.
- Constellation lines are cut off at the horizon instead of continuing under the ground.

## [0.2.2] - 2026-12-04

### Fixed
- The birthday date picker is now three plain drop-downs (day, month, year) instead of the browser's own date picker, whose scrolling misbehaved on many phones. Impossible dates (31 February) and future dates are refused.
- Dates before year 1 now read as BCE (for example "late 220 BCE") instead of a negative year.

## [0.2.1] - 2026-12-03

A clutter-free view of the sky.

### Added
- Controls, title, moment chips and other overlays fade out after about 4 seconds without input and come back on any pointer move, tap, scroll or key, like a video player. They stay while a panel is open, a control has keyboard focus or you are dragging or typing; a tap on a faded control only brings the controls back.
- Eye button (top right) and the `H` key hide everything except the sky until pressed again, for screenshots. A tapped star still opens its panel, with its distance, uncertainty and sources.
- No fading when the system asks for reduced motion. Faded and hidden controls stay reachable by keyboard and screen reader; tabbing to one shows the controls again.

### Fixed
- On phones the settings box no longer touches the view switcher.

## [0.2.0] - 2026-12-03

The Gaia Milky Way: millions more real stars, and you can tap them.

### Added
- Two deeper Gaia DR3 star layers: L2 (G 10 to 12) and L3 (G 12 to 13), streamed as tiles when you zoom in.
- Tap any streamed Gaia star to see its distance: the Bailer-Jones et al. (2021) geometric distance, median with its 16th to 84th percentile range, and the source named in the panel. Stars without an estimate say so; nothing is guessed. Distances ship as small per-tile sidecar files that load only on a tap. Distances cover about 99% of streamed stars (99.1% in L1, 99.2% in L2 and L3).

### Changed
- Credits give each dataset's exact licence and what was changed: Gaia DR3 and GCNS (CC BY-NC 3.0 IGO), Bailer-Jones et al. 2021 (CC BY 4.0), HYG v4.1 (CC BY-SA 4.0). GAVO is thanked for the TAP service.
- Every value taken or derived from HYG now lives in its own file, `web/data/stars-hyg.json`, so its ShareAlike licence stays separate; the on-screen star totals are unchanged.
- The Gaia download script survives GAVO outages (15-minute stall limit, every failed attempt logged, waits for the service before retrying) and splits a chunk in two when GAVO cuts it off at its roughly 5-minute limit.

### Fixed (also released as part of this version; planned as 0.1.2)
- The timeline can no longer start before the event, so the Beatles timeline never shows a negative distance.
- On phones the moment chips wrap instead of scrolling sideways out of sight, so the birthday date picker is visible.
- Browsers without WebGL 2 or import maps (for example Safari before 16.4) get an explanation instead of an endless loading spinner.

## [0.1.1] - 2026-12-03

Fixes from an audit of the live site.

### Fixed
- Polaris note: the Beatles' February 2008 transmission reaches Polaris between about 2454 and 2456 (445.5 to 448.0 light-years, 16th to 84th percentile of the Gaia distance of its companion), not "2453 to 2456".
- Bottom controls, star panel and credits no longer sit under the hosting badge; on phones "Data & credits" no longer covers the title.
- The site only requests star-tile layers that are actually deployed (new `data/manifest.json`, written by `pipeline/write_manifest.py`); tile URLs carry the build id so updates are not hidden by caches.
- From-above view: the Earth transit zone is now a barely visible sheet instead of a large brown disc.
- Star, constellation and ring labels that would overlap another label are skipped; brighter stars win.

### Added
- Security headers (Content Security Policy, nosniff, referrer policy, no framing, permissions policy) and `noindex` until launch.
- Own SVG favicon and link-preview title and description.

 - 2026-12-02

First prototype.

### Added
- Your-sky view: the real night sky for your location and time, true star colours, constellation lines, horizon refraction and precession to the current date.
- Tap any star: type in plain words, distance with its measured uncertainty, what the distance means, and a timeline of when each event reaches it.
- From-above view: every star within 130 light-years in 3D, with the signal's sphere growing over time and planet systems ringed.
- Events: 1936 Berlin Olympics TV, the Moon landing, the Beatles beamed to Polaris, and your birthday, each with sources.
- Streamed Gaia DR3 star tiles (first layer, G 6 to 10: 472,690 stars), loaded by view and zoom.
- Data pipeline: Gaia Catalogue of Nearby Stars, Hipparcos, HYG names, NASA Exoplanet Archive, Earth transit zone, Gaia colours and white-dwarf flags, double-star companions, curated Polaris distance.
- Tests: precession against Meeus Example 21.b, refraction; distance validation against reference values.
