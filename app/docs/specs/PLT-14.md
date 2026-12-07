# PLT-14 Data encryption and password policy

## What it does
- **Passwords.**
  - Stored only as scrypt hashes.
  - A minimum length is set by policy, and common or too-simple passwords are refused.
  - Sign-in locks after 5 wrong tries.
  - Every sign-in is recorded in `login_event`.
- **Sessions.** Only a hash of the session token is kept. A session expires, and signing out revokes it.
- **Sealed secrets.** Secrets such as the digital-signature certificate and desktop sync copies are sealed with AES-GCM using a key derived from the server secret.
- **Change Password (PW01, Settings > Setup).**
  - The person gives their current password and the new one twice. The policy is checked.
  - All their other sessions are signed out.
  - The change is written to the edit log, without the password.

## API
`POST /api/auth/password` {current, next}

## Tests
plat.password
