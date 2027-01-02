# Game plan: turning the map into something people play and send

## What Orbital Radar does well (and what we take)
It is a live tracker of 32,000 objects. We will not compete on tracking. We take its habits:
- **Patches and a streak** (done: Crew log, kept on the device).
- **A shareable profile/card** (we already have the birthday card; the daily game below adds a second).
- **"Older than the iPhone" style comparisons** on every object: one line that makes a number human.
- **A status read-out** ("DEFCON 5, nominal"): a one-glance headline. Ours could be "Signal today: 90 light-years".
- **A first-screen promise** ("Making Earth's orbit understandable"): ours is "Who has heard us?" and is already stronger.

## What the viral hits have in common (Wordle, Geoguessr, Neal.fun, Wrapped)
Sources read: Northeastern, Smithsonian, Webflow design write-up on Wordle. Their claims agree:
1. **Ten seconds to understand, no sign-up, works on a phone.**
2. **One shared puzzle a day**, so everyone talks about the same thing, and you cannot binge.
3. **A result you can paste without spoiling it** (the coloured grid). The creator added Share after players typed the grids by hand.
4. **Personal, not abstract**: "your birthday", "your score", "your streak".
5. **A reason to come back tomorrow** (streak) and **a reason to send it to one person** (compare).
Virality cannot be promised. These raise the odds; they do not guarantee it.

## Our core idea
The question "which stars has our signal reached?" is a *guessing game* hiding in plain sight, because the answer is a year.

### Game 1: Daily Ping (done, in a simpler form; see below)
- Each day, one mystery star (same for everyone, picked from the date).
- Shown: its name, how far away, a blurred sky position. **You drag the timeline to the year you think Earth's broadcasts first reached it.**
- Scored by how close you are: 🟩 within 2 years, 🟨 within 10, 🟧 within 30, ⬛ further. Three tries, hints cost nothing.
- Reveal: the actual year plus "what was on TV that year" (data already in the app).
- Share: `Who has heard us? #12  🟧🟨🟩  Reached by 1984` plus the link. Streak shown beside it.
- As built: the star's name and a 20 light-year distance clue; type a year, and each miss says later or earlier. A guess within 2 years of the star's measured range counts; three tries. A 10 light-year clue made every round winnable, so it was widened: careful play still always wins, sometimes only on the third try. After the round: the answer, and how many years off each guess was (not during play, where with the arrow it would give the answer away). "Watch it arrive" then replays the round in the 3D view: the signal crosses a ring for each guess and stops at the star. Share: `Who has heard us? Daily Ping #12 ⬆️⬇️🎯 3/3` plus the link, `/ping/`, a small page with its own Open Graph preview that opens the game. The link carries the sender's guesses, scrambled (not secret) and valid for that day only: a friend sees both rounds and who won after finishing their own, and the replay adds the friend's rings. A win beats a loss, then fewer tries, then the closer last guess. A repeated year costs nothing. After a round the card counts down to the next star at local midnight. Streak (days won in a row, reset by a loss or a missed day) is shown on the card, not in the share line.
- Why it fits: uses data we have, teaches the real idea in one tap, and "reached, not necessarily heard" is the caption.

### Game 2: Postcard to a star (the screenshot moment) (done, in a different form)
- Built as a short 3D film rather than a link: you write a message (with gentle wording for a birthday, an anniversary, a memory or a new baby, which can carry a date), and an envelope made on the ground where you stand rises past the Earth and flies to the star through the real star field. The words are written on the star, and you can save the card. Nothing is sent, and the film says so. A link carries the message to one person, who sees the same film.

### Game 3: Listening Post (the base layer, later)
- The "space base" becomes a place you grow: your antenna, built from patches and daily wins, widens the cone of sky you can "listen" to. Idle progress while the tab is closed, a daily bonus, rare "possible signals" that are always, honestly, noise.
- Why last: it is the retention layer, and it only works once people are already arriving.

### Star of the day (done)
- One named star each night, chosen for how long it stays up after dark where you are, never repeated within six months, with exact times to look and where it rises and sets. It is the reason to come back tomorrow that does not need a score. Looking at it earns patches and a streak, and a "Tonight: ..." line can be sent to a friend.

## Distribution (this decides more than the code)
- A 10-second screen recording of the signal spreading (the Race) for TikTok/Shorts/Reels. It is already the best visual we have.
- Post to r/space, r/dataisbeautiful, r/InternetIsBeautiful, Hacker News "Show HN" with the Daily Ping link (https://heard.kishanr7.com/ping/).
- Share cards must carry the URL and look good as a link preview (Open Graph image). Check this before posting.
- Teachers and astronomy clubs: a "class code" is a later idea, not now.

## How we will know it is working
Since 1 January 2027, Cloudflare Web Analytics has counted page views without cookies. The page-view counter alone cannot tell us how often people click Share or how many return the next day.

For the first post, the goals are more than 5 Share clicks per 100 visits and a next-day return rate above 15%. Only assess those goals if we can measure them privately. If results fall well short of those goals, improve the game before changing how we promote it.

## Order of work
1. Crew log + streak (done).
2. Daily Ping with share text and Open Graph preview (done, with a streak and a friend race).
3. Postcard to a star (done as the film), and the star of the day (done).
4. Counter, then the first public post.
5. Listening Post, only if 2 and 3 get traction.
