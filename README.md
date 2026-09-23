# provider.ai-mobile

This top-level project will contain the React Native worker application for iOS and Android.

Planned first mobile slice:

- secure authentication and device registration;
- today’s roster and shift details;
- offline-first clock-in and clock-out;
- location attendance with explicit permission and manual override;
- reviewed voice-to-text progress notes;
- tasks, incident reporting and shift handover;
- encrypted local storage and a conflict-aware synchronisation queue.

The React Native runtime will be scaffolded after the API has stable authentication, participant, worker and roster contracts. Keeping it separate prevents mobile release dependencies from coupling the web and API deployment pipelines.
