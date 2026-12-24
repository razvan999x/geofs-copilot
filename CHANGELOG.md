# Changelog

## 3.0.0 – Airline Life
- **Timetable.** Every aircraft with a route now flies real rotations hub → destination → hub between 05:00 and 23:00 UTC, with flight numbers (e.g. FAS101). The Airline tab shows a departures & arrivals board with live statuses: Scheduled, Boarding, Final call, In flight, Landed, Delayed, Cancelled. Delays become rarer as your reputation grows.
- **Fly your own scheduled flights.** At the departure airport, from 45 minutes before to 60 minutes after the departure time, press “Fly it”. Scheduled flights pay more than normal missions, give +15% for arriving on time (within 15 minutes), and change your reputation more. A scheduled flight you abandon or fail costs reputation.
- **Passenger satisfaction** on every passenger flight. Steep bank, strong G-forces, steep pitch and very high climb or descent rates make passengers unhappy. Satisfaction = comfort + landing + punctuality, and it changes the pay (up to about ±12%). Above 90% passengers leave tips. Every flight leaves a passenger review (1–5 stars) that changes your airline's reputation; the last reviews and the average are shown in the Airline tab.
- **Cabin audio.** The captain welcomes the passengers when boarding is complete, announces the cruise and the descent, and thanks them after landing. Passengers applaud after a smooth, comfortable flight. New V1 and Rotate callouts on the takeoff roll of larger aircraft. The cabin announcements and applause can be turned off in Settings.

## 2.3.7
- Fixed (server): the progress of very experienced pilots (an airline with 20 aircraft plus a large passport) was larger than the server accepted, so it was no longer saved, and the airline ranking still showed the old fleet (reported by a player). The limit is much larger now; the missing data is sent automatically the next time GeoFS starts.
- Admin messages can now be up to 2000 characters (was 400), and long messages scroll in the popup.

## 2.3.6
- Approach guidance: the glide path could lead below the runway (reported by a player: “the glide path leads lower, but I can't go lower”). The runway height was measured only once, when the runway was chosen; if the airport was still far away, GeoFS had only coarse terrain loaded there, and the height could be too low. It is now measured again at 25, 12, 5 and 2 NM, and the path is corrected without resetting the route.

## 2.3.5
- Missions now fit the aircraft (suggested by a player). Fighters, military trainers, warbirds and aerobatic aircraft get no passenger or cargo missions, only survey and search-and-rescue flights. Gliders, balloons and paragliders get no missions. Small aircraft have realistic capacities, for example Beechcraft Baron 55: 5 passengers / 450 kg, Cessna 172: 3 passengers / 180 kg, Piper Cub: 1 passenger / 60 kg. Airliners keep the estimate from their mass.
- A mission cannot be accepted with an aircraft that cannot carry its load. If you change aircraft after boarding, the mission is cancelled at takeoff without a penalty.

## 2.3.4
- Fixed flights missing from the website and the leaderboard. The server refused some flights: well-paid missions (above an old pay limit), very fast aircraft (Concorde, fighters) and landings with an extreme vertical speed. These flights were still counted in the plugin, so the XP, missions, airports and countries shown in Copilot were higher than on the website. The limits are now realistic, and extreme values are capped instead of refusing the flight.
- Flights that could not be uploaded (no internet, an error, an old version) are now sent again automatically, up to your last 40 flights from the last 59 days. They count for XP, airports, countries and hours, but not for streaks, events or the weekly contest.

## 2.3.3
- Fixed: at the end of a mission the aircraft could start spinning and be thrown far away (reported on Facebook). The weight & balance feature changed the aircraft mass inside the GeoFS physics engine; when the payload was unloaded, that change could break the physics. The plugin no longer touches the physics: the mission payload weight is only shown.

## 2.3.2
- “↺ Restore the GeoFS original” is always available in the Livery section and in the studio. On the ground it reloads the aircraft from the GeoFS server, so the original paint is guaranteed to come back.
- Livery Studio: “Use on my aircraft” with an empty project now puts the original GeoFS paint back instead of refusing.

## 2.3.1
- Livery Studio: fixed reopening the studio on an aircraft that already wears your livery. The studio read your livery as the “original”, so the old design was baked in and could not be edited. The original paint is now saved the first time it is seen and always used as the base, and your saved liveries no longer overwrite the live preview while you edit.
- “Restore the original” now works on every aircraft without reloading it.

## 2.3.0
- **Livery Studio** – a full livery editor inside GeoFS (Copilot → Aircraft tab → 🎨 Livery → Livery Studio). Works on every aircraft, on all of its textures, and repaints the aircraft live while you work:
  - layers you can show, hide, lock, reorder, fade and blend;
  - magic wand to select any part of the aircraft by its original colour, then fill it with a colour, gradient, gold, silver or chrome (the “fill gaps” button also takes in old logos and texts while windows stay as they are);
  - brush and eraser, optionally kept inside the selected area;
  - shapes for cheatlines and graphics (rectangle, rounded, ellipse, triangle, slanted stripe, chevron, star);
  - texts in 12 fonts with gradients, metallic finishes, outline, shadow, spacing and italic;
  - your own images and logos (PNG, JPG, SVG), or a whole texture painted in another program;
  - move, resize and rotate with handles, flip, and “mirror copy” for the other side of the aircraft;
  - undo/redo, projects saved in your browser, JPG export and the original template.
- Publish a livery for everyone straight from the studio, with a picture of your aircraft for the gallery. Liveries with uploaded images appear after an admin approves them; the others appear right away.
- “Remix” any community livery made in the studio, see your published liveries with their status, likes and uses, and delete them.
- Admin: new “Liveries to review” list (also on the website gallery in admin mode).

## 2.2.0
- New **livery editor** on the website (Community → Liveries): pick colours for each part of the aircraft (fuselage, belly, tail, winglets, pinstripe), write your own titles (solid, gradient, gold or silver metallic, 4 fonts) and watch the texture update live. Texts are placed and oriented automatically so they read correctly on both sides. Airbus A350 and Boeing 737-700 to start with.
- Save your designs in the browser, download the full-size JPG, or publish them for everyone with one click.
- Community gallery with likes and a counter of how many times each livery was applied in GeoFS; open any livery in the editor to remix it.
- In the plugin, the 🎨 Livery section now lists every community livery for the aircraft you fly, next to the official ones.

## 2.1.5
- Daily challenge: your landing is now sent the moment you touch down, instead of waiting for the flight to end and upload. Landings at airports with an approximate runway position count too.
- Short bounces after touchdown (sloped mountain runways, uneven ground) no longer restart the flight, so it ends and is recorded normally.
- Using two computers: if this computer has newer progress, anything that exists only in the cloud (such as your airline, achievements and passport) is now kept instead of being lost.
- Airline: new “Move hub here” button ($25,000). Your aircraft stay; assign their routes again from the new hub.
- New community livery: GeoFS Copilot Lime for the Boeing 737-700.

## 2.1.4
- Fixed: after reloading the page, GeoFS could paint its own livery over yours (only the nose kept your colours).
- New community livery: GeoFS Copilot Black & Gold for the Airbus A350.

## 2.1.3
- Fixed: livery templates read from the graphics card were saved upside down.
- New community livery: GeoFS Copilot gloss black for the Airbus A350.

## 2.1.2
- Liveries now also repaint every other texture in the 3D model that uses the same image (e.g. nose and fuselage).
- Texture info for troubleshooting now lists the model's textures and sizes.

## 2.1.1
- Liveries are now applied to every part of the aircraft that has textures, after each 3D model has finished loading (fixes a livery that only showed on the nose).
- New “copy technical texture info” link in the Livery section, for troubleshooting.

## 2.1.0
- **Liveries:** new 🎨 Livery section in the Aircraft tab. Apply official GeoFS Copilot liveries, or make your own: download the template of the aircraft you are flying, paint over it, upload it – it is saved per aircraft and re-applied automatically (outside and cockpit views). Only you see your own livery.

## 2.0.0
- **Monthly seasons and leagues:** XP earned this month puts you in a league (Bronze, Silver, Gold, Platinum, Diamond). The top 3 of each month earn the season badge. Your season card is in the Career tab; the website has a *This month* leaderboard.
- **Pilot of the week** on the website home page.
- **Pilot profile:** pick an avatar and write a short bio (Career tab). Your website profile also shows your favourite aircraft, league and alliance.
- **Flight replay:** every published flight now has a page on the website with the route on a map and the altitude profile.
- **Airline contracts:** a new contract every week (fly between your hub and a destination several times) for a big cash reward and reputation.
- **Alliances:** up to 10 pilots combine their monthly XP and airline value in a shared ranking. Create one or join with an invite code in the Airline tab.
- **Real weather (METAR)** for your destination in the Nav tab, with headwind/crosswind for your runway and a suggested runway when the wind favours another one.
- **Routes via VOR beacons:** one click adds VORs along the way, with their frequencies, like a real flight plan.
- **Weight & balance:** mission passengers and cargo add to the aircraft's weight (can be turned off in Settings).
- **Events:** see how many pilots are already at the departure airport, spot your event mates in purple on the moving map, and get a clear message if a flight did not count (wrong airport, missing stopover, took off too early).
- **GeoFS 4 (beta):** the plugin no longer repeats GPWS and altitude callouts out loud when GeoFS's own co-pilot is active (can be changed in Settings).
- Icons now display correctly on every computer, including systems without an emoji font.

## 1.9.5
- Events with a stopover: the event card shows the full route (e.g. HECA → LLBG → LCLK), and *Route* / *Go to departure* set up the trip with the stopover first. Both legs are checked by the server.

## 1.9.4
- Fix: airports whose runways have no position in the public OurAirports database (for example Mt Fuji Shizuoka, RJNS) were invisible to the plugin, so landings there were not recognised and missions and events could not be completed. Their runways now come from GeoFS's own runway database (2,700+ runways); for the remaining large and medium airports the runway is estimated from the airport position. The airport database is downloaded again once.
- Players can now receive money bonuses from the administrator (for example a corrected event bonus).

## 1.9.3
- Admin tab: the profile note now shows whether the admin profile is hidden or visible.

## 1.9.2
- Copilot recognition signal: a few multiplayer errors no longer switch it off for the whole session. It pauses, retries after 2 minutes, and only stays off if the GeoFS server keeps rejecting it. The red message now has a *retry* link.

## 1.9.1
- Admin tab: player list with each player's plugin version (🟢 latest, 🟠 older, ⚪ unknown) and when they were last seen. Click a player to message them.

## 1.9.0
- **Events:** the administrator creates group flights and challenges (title, description, start time, duration, departure → arrival, suggested aircraft, XP and/or money bonus) and can announce them to everyone.
- Players see upcoming events in the Missions tab, can join, get a reminder 15 minutes before and when it starts, and can jump to the departure runway with the route ready.
- Taking part: take off no earlier than 30 minutes before the start and land at the destination during the event. Players who finish get the bonus and appear in the event results.
- Website: Events page with upcoming and past events, participants and results.

## 1.8.3
- Update notice: the plugin checks `version.json` on GitHub at start and every 3 hours. When a newer version is out, a card shows what's new and how to update (bookmark: reload; Tampermonkey: *Update now*). A ⬆️ badge also appears in the panel header.

## 1.8.2
- Administrator login with a password (Settings → Administrator login), so the admin works on any computer or browser. The admin sets the password in the Admin tab. Wrong attempts are rate-limited on the server.
- Admin logout on a single computer.

## 1.8.1
- Notifications: the administrator can send a message to all players or to one pilot. It pops up in GeoFS within a minute (kept for 7 days).
- Administrator mode for the project owner (confirmed by the server): hidden from leaderboards and stats, optional unlimited money and top rank.

## 1.8.0
- **Daily challenge:** one tricky airport a day for everyone, with a *Fly it now* button that puts you on final and a daily leaderboard.
- **Day streaks:** bonus XP for the first flight of each day, up to +70 XP.
- **Weekly landing contest:** every pilot's best landing of the week is ranked; the top 3 earn the Podium badge.
- **Special missions:** bush flights to short strips, sightseeing tours over landmarks, skydiver drops, aerial survey and search & rescue, with points on the 3D map and the moving map and an *AP → point* mode.
- **Airport passport:** airports and countries you have visited, with flags in the plugin and a map on the website.
- **Airline:** found your own airline at a hub, buy aircraft, assign routes you have flown and collect income daily (kept for up to 24 h). Reputation follows your mission landings.
- 15 new achievements (30 in total).
- Landings on short strips (under 2,000 ft) are now recognised. The logbook records the aircraft's real name.
- Website: Daily, Contest and Airlines pages, a passport map and streak on pilot profiles, and Countries and Streak leaderboards.

## 1.7.2
- The ATC tower no longer posts "Tower online" in the public chat every minute. Its presence travels through the hidden Copilot signal instead. There is one optional chat announcement when the tower opens ("Announce tower in chat: once / never").

## 1.7.1
- Same pilot on several computers: a pilot code (Career tab) links computers and merges their profiles and flights. Progress (money, rank, type ratings, achievements, lessons) is saved to the cloud and loaded on every linked computer.
- Automatic notice when the same GeoFS account already has another pilot profile.

## 1.7.0
- Career: XP, 7 ranks, aircraft classes unlocked by rank or by a purchased type rating, and a pay bonus per rank.
- Random failures and emergencies (engine, gear, bird strike, fuel leak, medical, autopilot) with a checklist card, divert-to-nearest and MAYDAY. Missions still pay when you divert.
- Flight school: 5 guided lessons and 15 achievements.
- Logbook with flight paths, exported as KML (Google Earth), GPX or CSV. Your own flight path is drawn on the map.
- Online leaderboard backed by Supabase. The server validates flights and computes XP.
- Website (GitHub Pages): leaderboard, pilot profiles, best landings, recent flights, global stats and install page.
- Panel tabs wrap into two rows. New tabs: Career, Training, Logbook.

## 1.6.1
- Live mission and fuel lines in the instruction box: cargo, pay, time left vs. ETA, fuel on board, flow, endurance and estimated fuel at arrival (with warnings).
- Mission offers only appear on the ground at an airport, with no active mission.

## 1.6.0
- Fuel system: capacity and burn estimated from the aircraft's mass and engine power. Refuelling on the ground at airports costs money. The engines stop in flight when the tank is empty. Low-fuel warnings, an endurance display, fuel needed for the route, and a fuel column on the HUD.
- Missions: passengers, cargo, fragile cargo, urgent medical and VIP flights from your current airport, with deadlines, bonuses and penalties. Balance, flight hours, distance and history are saved.
- New Missions tab in the panel.

## 1.5.2
- The 250 kt limit below 10,000 ft is now optional (Settings) and off by default.
- A speed you set on the autopilot during cruise is kept until the approach, instead of being overridden.

## 1.5.1
- Fix: Copilot users are now identified by their GeoFS player ID. Previously one signed-out user ("Foo") marked every signed-out pilot as a Copilot user and inflated the counter.
- The header counter uses the worldwide count when it is available.

## 1.5.0
- Multiplayer traffic is drawn on the moving map, with relative altitude.
- Other GeoFS Copilot users are recognised (a small version field in the position update, or their ATC messages) and marked with a gold ★ on the map and the ATC radar.
- The panel header shows how many Copilot users are online (worldwide when the GeoFS player list provides it, otherwise nearby).
- The signal can be switched off (ATC tab). It turns itself off if the GeoFS server rejects it.

## 1.4.1
- The HUD and the instruction box sit lower by default, so they no longer cover the GeoFS autopilot bar.
- The HUD and the instruction box can be dragged by their ⠿ handle; double-click the handle to restore the default position.

## 1.4.0
- Air traffic control module: controller role with radar, traffic strips and clearances, sent over the GeoFS chat.
- Pilots receive ATC instructions as Accept/Unable cards, and the autopilot carries them out (line up, takeoff, landing, go-around, hold, heading/altitude/speed vectors).
- Automatic takeoff and landing requests; go-around at 500 ft without a landing clearance.
- Virtual tower when no human controller is online: runway and final checks from GeoFS multiplayer traffic, with an automatic go-around if the runway is occupied.

## 1.3.0
- English interface by default, Romanian available in Settings → Language / Limba.
- "About" section in Settings (author, version, GitHub link).
- Bookmark loader (no Tampermonkey needed).

## 1.2.x
- Automatic takeoff (centerline tracking, rotation, hand-off to the autopilot).
- Multi-stop flight plans: landing stopovers or fly-overs, reorder and remove stops.
- The plugin injects itself into the page, so it works when Tampermonkey runs it in a sandbox.
- The map can be dragged and resized, and remembers its position.

## 1.1.0
- Airport search by city, name, country or code (Romanian and English names).
- Destination ideas by flight length.
- Full-flight mode: climb, cruise, top-of-descent, approach, landing.
- Moving map and step-by-step instructions.

## 1.0.0
- ILS-style approach to any runway with a 3D corridor, HUD and landing assistant with score.
- Extended autopilot, aircraft systems panel, per-engine throttle and keyboard shortcuts.
