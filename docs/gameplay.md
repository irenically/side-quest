# Gameplay rules

- A simple mission releases immediately and has no deadline, recurrence, or geographical requirement. Anywhere and Home Base missions have journal and hub entries. Only pinned missions have explicit coordinates.
- Requests require acceptance by the recipient. A decline carries no penalty. An initiator can cancel a live request. Personal missions and shared crew activities can be completed directly.
- Shared care is satisfied by one contribution. An all-player co-op mission grants each participant the full reward once every participant has contributed. Revisiting a completed mission cannot issue a second reward.
- Level increments every 250 XP. The demo seeds each player with 1,120 lifetime XP. Category and contact XP come from the reward ledger. Crew category XP counts the shared co-op award once per mission for the crew’s collective progress.
- Release, preferred time, and deadline are independent. If enabled, a recurring time window can extend overnight. Recurrence uses IANA time zones with Temporal’s compatible daylight-saving behavior. A nonexistent wall time moves forward by the gap. A repeated wall time uses the earlier occurrence.
- Recurring occurrences have deterministic IDs per local date. The demo materializes up to 35 days of history. In the live world, new occurrences start at the configured local time on or after the chosen date, or the first future match if no date is given. Each occurrence closes at the next release by default. A configured cutoff can close it earlier and can cross midnight. The author can stop the schedule from an occurrence without losing completions or XP. Checking off optional missions is always voluntary, and expired opportunities stay out of the active feed.
- Muting announcements or entering quiet hours leaves the inbox available. Pausing hides optional opportunities in the feed while keeping pet care visible at Home Base.
- Reputation records completed actions. It carries no claim about relationship quality, personal worth, or animal wellbeing.

## Game affinity

Reputation shows two directions per pair, each starting at 50. A completed partner
request adds 8 points from the requester toward the player who did it. Co-op
participation adds 8 from the other assigned players toward each contributor.
An individual, visible Home Base, relationship, or crew quest adds 8 from crew
mates toward the player who did it. Private quests are excluded. The score stays
between 0 and 100 and each event loses half its influence per week. XP is
independent and existing mission awards still apply.

If both players opt in for their pair, declining a partner request lowers the
requester's score toward the recipient by 4. Accepting a request with a hard deadline
schedules a 6-point decrease at that deadline. Completing or cancelling before the
deadline clears it, as does either player opting out before it takes effect. No
penalty applies to ignoring an unaccepted request or missing a suggested time.
Rating events start with the feature rollout.

## Organizing, affinity history, and memories

Choose **I’ll organize** for a one-time co-op quest. Marking it organized grants the
organizer 50 Relationship XP once. Completing the activity still grants the configured
participation XP after everyone contributes. Choosing **Keep this quest hidden until I
reveal it** keeps the quest title, location and notifications private until you reveal
it. Hidden locations are never added to shared favorites.

Each direction in **Game affinity** has a history with the reason and original point
change. A pending deadline appears only after it passes. Older entries may no longer
have a visible quest title.

After contributing to a completed quest, each player can save, edit or delete one
memory for it. Memories can have a note and a compressed photo. They follow the
quest’s visibility. The Completed tab shows the 12 most recently updated memories.
Open any completed quest to see its own memories.

## Surprise quests

Enable **Optional world events** in Settings to receive occasional private quests.
An offer appears at a different daytime hour in each three-day window, lasts up
to 24 hours, and is worth 45 XP. Twelve ideas rotate before repeating. The
schedule uses the device time zone saved in settings, with the crew time zone
as a fallback. Demo uses the developer clock and keeps each player's opt-in
separate. Skipping or ignoring an offer has no XP or affinity cost. These quests
use the in-app transmission queue and respect quiet hours. They never send push
notifications. Supabase materializes live offers once per minute, including
when the app is closed.

## Last shared locations

The live map centers on your current location if browser permission is already
granted. Otherwise it starts at Home Base when configured. Use **My location**
to opt in at the browser prompt. Centering alone never sends your point to the
crew.

Open **Crew locations** and choose **Share my current location** to share one
snapshot with current crew members. A new snapshot replaces your previous one.
Crew members can see the latest shared point and its timestamp, even if it is
off-screen. A snapshot disappears after 24 hours and can be removed immediately
by its owner. There is no location history or background polling of the device.
