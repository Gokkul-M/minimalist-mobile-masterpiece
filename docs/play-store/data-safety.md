# Play Console answers — Data safety, App content

These match what the code does today (see `/privacy`). Re-check them if features change.

## Data safety

**Does your app collect or share any required user data types?** Yes.
**Is all user data encrypted in transit?** Yes (HTTPS only).
**Do you provide a way for users to request that their data is deleted?** Yes — in-app (Settings → Delete account) and `https://<your-domain>/delete-account`.

| Data type | Collected | Shared | Optional? | Purpose |
|---|---|---|---|---|
| Personal info → Email address | Yes (only with an account) | No | Optional (guest mode needs none) | Account management |
| Financial info → Other financial info (user-entered transactions, budgets, holdings, loans) | Yes (synced only with an account) | No | Optional | App functionality |
| App activity, location, contacts, photos, device IDs | No | — | — | — |

Notes:
- Receipt and QR images are processed on the device and not uploaded, so "Photos" is **not collected**.
- Ticker symbols sent for price lookups and the anonymised totals sent to the AI coach when the user asks are not linked to the user and are processed ephemerally. To be conservative, you can also declare "Financial info → Other financial info" as *shared* (purpose: app functionality) because of the AI coach.
- No ads SDKs and no analytics SDKs are included.

## App content

- **Privacy policy:** `https://<your-domain>/privacy`
- **Ads:** No ads.
- **App access:** All features are usable without signing in ("Continue as guest"). If reviewers ask, provide a test account email and password.
- **Content rating questionnaire:** Category "Utility, productivity, communication or other"; answer No to violence, sexuality, language, controlled substances, gambling, user-generated content sharing and location sharing. Expected rating: Everyone / PEGI 3.
- **Target audience:** 18 and over (finance app). Not designed for children.
- **Financial features declaration:** pick the option that describes budgeting/expense tracking only (or "none" if that is the closest). Ledgerly does not lend money, process payments (UPI links open the user's own UPI app), offer banking, crypto or trading.
- **Government app / news app / health:** No.
