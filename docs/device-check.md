# Web Push on iPhone and Android

Use two accounts in the same crew and the published HTTPS app. Use test quests and a
birthday for a fictional contact. Keep both devices online and outside configured
quiet hours. The push worker runs periodically, so allow time for its next run.

1. On iPhone, open the site in Safari and use Share → Add to Home Screen. Open Side
   Quest from the icon. On Android, use Chrome’s Install app or Add to Home screen
   action and then open the installed app.
2. Sign in on each device. From Crew, generate an invitation link on one phone.
   Open it on the second phone and verify that both users appear in the same crew.
3. In each installed app, open Settings, enable push and grant permission. Enable
   requests and occasion reminders. Return to the device’s home screen.
4. Send a test request from iPhone to Android, then repeat in the opposite direction.
   Keep the receiving app closed until its notification arrives. Tap it, open the
   request and accept it. Verify that the sender sees it update and that retries do
   not send duplicate notifications.
5. Add an occasion for a fictional contact with a reminder that is due today.
   With both apps closed again, verify that an enabled device receives the reminder.
   Verify that a device with occasion reminders disabled receives none.
6. Record the OS and browser versions, installation method, arrival times, and
   which actions opened the expected screen. Remove the test occasion and quests.

The browser and database suites exercise the app shell, mission permissions and
notification eligibility. This checklist covers operating-system delivery and
launch behavior on physical devices.
