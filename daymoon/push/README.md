# Daymoon push service

A small Cloudflare Worker that delivers Daymoon's alerts to the lock screen. It runs on the free plan.

The app works out every alert time on the phone and sends this service a list of `{time, title, body}`.
The service stores that list with the phone's push subscription and sends each alert when it is due.
It holds no name, location or health data. Each phone gets its own storage and its own signing key.

## Set up (about five minutes, once)

1. Create a free account at https://dash.cloudflare.com/sign-up and sign in.
2. Go to **Workers & Pages**, choose **Create application**, then **Get started** next to **Import a repository**.
3. Connect GitHub and pick the `maps` repository.
4. Set **Project name** to `daymoon-push` (it must match `wrangler.jsonc`), **Root directory** to `daymoon/push`,
   and leave the deploy command as `npx wrangler deploy`. Leave the build command empty.
5. Choose **Save and Deploy**. When it finishes, copy the address shown. It looks like
   `https://daymoon-push.<your-subdomain>.workers.dev`.
6. On the iPhone, open Daymoon from the Home Screen icon, go to **Settings**, paste the address under
   **Push service address**, and tap **Turn on notifications**. Then tap **Send a test**.

Alternative from a computer with Node: `cd daymoon/push && npm install && npx wrangler deploy`.

## Endpoints

| Call | Purpose |
| --- | --- |
| `GET /key?d=<device id>` | The device's public signing key, used when the phone subscribes |
| `POST /sync {d, sub, items}` | Replace the device's subscription and schedule |
| `POST /test {d}` | Send a test notification now |
| `POST /clear {d}` | Delete everything stored for the device |

Requests are accepted only from the origins in `ALLOWED_ORIGINS`. Push endpoints must be Apple, Google, Mozilla or
Microsoft push hosts. A schedule holds at most 200 alerts, each within the next 40 days. Alerts more than two hours
late are dropped. If the phone unsubscribes, its data is deleted on the next send.

## Limits

- An alert is a prediction made when the app last synced. Session alerts follow the UV forecast at that moment.
- Delivery timing is up to Apple's push service. Low Power Mode and Focus modes can delay or hide alerts.
- The schedule covers 14 days and refreshes when the app is opened. If the app stays closed longer, alerts stop.

## Tests

`npm test` (needs the `web-push` package for its independent decryptor): 10 checks. Payload encryption
(RFC 8291, aes128gcm) is decrypted by `http_ece`, the VAPID token (RFC 8292) is verified, and input checks are exercised.
Not covered: a real delivery to an iPhone, which needs the deployed service.
