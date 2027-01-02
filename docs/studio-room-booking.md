# Studio A and B

Open **Today → Book Studio A or B** or **Calendar → Book Studio A or B**. Pick a date and duration, tap an available start and confirm. Times use Albuquerque local time. The room picker uses the studio's configured operating hours and half-hour starts.

## What the calendar shows

- Solid Workspace reservations identify who booked. Selecting a booking opens Sessions.
- Translucent dashed blocks show Google busy time. Add “Studio A” or “Studio B” to the Google event location or title. Use “Both studios” for a full studio hold. Unlabeled events protect both rooms from quick booking. Review them with staff. The client booking form allows an explicit admin override.
- The connected team's primary calendar is read on demand, on return to the window and every minute while visible. Declined, free and cancelled Google entries are skipped. Google event text stays on the server. Matched Workspace copies are hidden. A moved Google event protects the changed time until staff reconcile the original booking.
- Confirmed bookings use the existing sessions trigger to publish to Google. The new display does not import Google-only appointments as clients or edit Google events. The existing admin pull handles changes to linked bookings. There is no cross-service transaction. Changes made in Google after the final check can still conflict. The quick reservation database lock serializes quick reservations, not independent legacy form submissions or recurrence generation.
- When Google cannot be checked, quick reservations and student requests stop. The client session form warns admins before any override. Check sync failures in the booking details and retry through admin settings.

## Students

In **Student requests**, admins choose an active student and create a private link. Give the link only to the student. It authorizes whoever has it to submit one request, expires in seven days and can be revoked. A link is not a student portal login. Only available starts are shown to students for dates up to 60 days ahead. Requests do not hold a room. Staff recheck availability on approval. The approving staff member is recorded on the reservation and the student identity stays in the restricted request record. Tell the student the decision directly.

## Rollout

1. Confirm how the team wants to handle unlabeled busy times and which users may reserve directly. Verify the linked project's calendar connection and the existing session auto-push triggers.
2. Apply only migration 20261231125000_studio_room_requests.sql to the intended environment, then deploy the studio-rooms function. It validates member access or the scoped invitation inside the function. It uses the existing Google connection and secrets.
3. Verify a staff calendar read before promoting the web build. With a test calendar, verify an A-only event, a busy event without a room, an event marked free, and an outbound reservation. Confirm the outbound copy appears once and test student approval with an active test student. Never use the production calendar for sample events.
4. Restore the previous web deployment first if rollback is necessary. Disable studio-rooms to invalidate all booking links. Preserve request history and sessions.
