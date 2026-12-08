# VivaWorkbench Roster

An Expo worker app for support workers: assigned shifts, clock in/out, and shift notes (typed or voice) that supervisors review.

1. Start the API with a migrated PostgreSQL database.
2. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL` to the API address reachable from the simulator or physical device. Use HTTPS outside local development. On a physical device, `localhost` refers to the device.
3. Run `npm run start --workspace @vivaworkbench/mobile` from the repository root.
4. Sign in with a support worker account (any role with the `roster.perform` permission) linked to an employee record with the same email address.

## What workers can do

- **Shifts** — Today / Upcoming / Recent, pull to refresh. Open a shift for details, directions, clock in (from 30 minutes before start until the scheduled end) and its notes.
- **Shift notes** — while clocked in, or up to 7 days after clock-out: note text, participant wellbeing, progress towards goals, and an "incident occurred" flag (which reminds the worker to also tell their supervisor). Notes go to a supervisor who approves them or returns them with a comment; returned notes show the comment and can be edited and resubmitted.
- **Voice notes** — record up to 10 minutes, play back, re-record or discard. "Transcribe" turns the recording into note text; the recording itself is attached to the note so the supervisor can listen to it.
- **Clock out** — requires a completion note of at least 10 characters and a review confirmation. AI can draft the note from the worker's observations.
- **My notes** — every note the worker has written, filtered by status, with a badge for returned notes.
- **Profile** — organisation, role and sign out.

Bearer session tokens are stored with Expo SecureStore and revoked on sign-out. A suspended account or expired session returns the worker to sign in.

## Microphone permission

Voice notes use `expo-audio`. Its config plugin (in `app.json`) adds `NSMicrophoneUsageDescription` on iOS and `RECORD_AUDIO` on Android. Expo Go works for trying it out (with Expo Go's own permission text); development and store builds use this message and must be rebuilt after it changes. If the worker denies microphone access, the app explains how to turn it on in Settings and they can keep typing their note.

## AI features

Drafting (`POST /v1/shifts/:id/draft-note`) and transcription (`POST /v1/shifts/:id/transcribe`) only work when the API deployment has its AI settings configured (see the API's `.env.example`: a provider key and note model for drafting, `OPENAI_API_KEY` and `OPENAI_TRANSCRIBE_MODEL` for transcription, `AI_NOTE_EXTERNAL_PROCESSING_ENABLED=true`, and the workspace UUID in `AI_NOTE_ALLOWED_ORGANISATIONS`). Otherwise the API answers `503 AI_NOT_CONFIGURED` and the app tells the worker to type the note — a voice recording is still attached for the supervisor. External processing must be approved for the organisation's health and support information before enabling it, and the worker remains responsible for checking any AI draft or transcript.

This version requires a network connection. Offline attendance, push notifications and full incident reports are future work.
