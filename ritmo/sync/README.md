# Ritmo sync service

A small Cloudflare Worker that carries session history from the live session page (`pulse/`) to the Ritmo phone app (`ritmo/`). It runs on the free plan.

## What it stores, and what it cannot see

The live session page encrypts one profile's history in the browser and uploads the result. The phone downloads it and decrypts it. Both sides derive the key from a 16 character sync code that the user types once on each device.

- The service stores ciphertext only: up to 8 blobs per sync code (one per profile on each computer that uploads), each up to 1.5 MB. Two computers recording the same profile keep separate blobs, and the phone merges them.
- It never receives the sync code or the key. It is addressed by a hash of the code, so it cannot tell whose data it is, and it cannot read heart data, names or dates. It does see blob sizes, upload times and the caller's IP address, as any web server does.
- Anyone who has the sync code can read the history, so treat the code like a password. Creating a new code on the computer starts a fresh, empty channel.

Method: PBKDF2-SHA-256, 200,000 rounds, fixed salt `ritmo-sync-v1`, 64 bytes out. The first 32 bytes are the channel id and the last 32 are an AES-256-GCM key. Each upload uses a fresh random 96 bit nonce. The code is 16 Crockford base32 characters, 80 bits of randomness. The client is `ritmo/link.js`.

## Set up (about five minutes, once)

These are the same steps used for `daymoon/push`, with a different name and folder.

1. Sign in at https://dash.cloudflare.com.
2. Go to **Workers & Pages**, choose **Create application**, then **Get started** next to **Import a repository**.
3. Pick the `maps` repository.
4. Set **Project name** to `ritmo-sync` (it must match `wrangler.jsonc`), **Root directory** to `ritmo/sync`, and leave the deploy command as `npx wrangler deploy`. Leave the build command empty.
5. Choose **Save and Deploy**. When it finishes, copy the address shown. It looks like `https://ritmo-sync.<your-subdomain>.workers.dev`.
6. On the computer, open the live session page, go to **Trends**, find **Phone sync (Ritmo)**, paste the address, press **Create a code**, then **Sync now**.
7. On the phone, open Ritmo, go to **Settings**, and enter the same address and code under **Sync from the computer**.

Alternative from a computer with Node: `cd ritmo/sync && npm install && npx wrangler deploy`.

## Endpoints

| Call | Purpose |
| --- | --- |
| `GET /` | Health check |
| `GET /c/<channel>` | List the channel's slots: `{slot, updated, size}` |
| `GET /c/<channel>/<slot>` | Download one encrypted blob |
| `PUT /c/<channel>/<slot>` | Replace one encrypted blob |
| `DELETE /c/<channel>` | Delete everything on the channel |

`<channel>` is 64 hex characters and `<slot>` is 16. Browser requests are accepted only from the origins in `ALLOWED_ORIGINS`.

## Limits

- One way: computer to phone. The phone never uploads.
- The computer uploads the whole history for the current profile each time (the live page keeps at most 200 coherence sessions, 300 MAF walks, 300 interval workouts and 400 morning readings). The phone keeps older sessions it already has.
- There is no account and no rate limit beyond Cloudflare's own. The origin check stops other websites from using the service in a browser; it does not stop a script. A stranger without a sync code can store junk on a channel of their own but cannot read or change yours.
- Data stays on the service until it is replaced or the channel is deleted. Nothing expires by itself.
- If the sync code is lost, nothing is lost: create a new one. The history lives on the computer and the phone.

## Tests

`npm test` (Node 20 or later): 5 groups. Code format and forgiving input, key derivation checked against Node's own `crypto.pbkdf2`, an encrypted round trip through the real request handler with a check that no plaintext reaches storage, wrong code and tampering rejected, and the service rules (origin, ids, size, slot count, delete).

Also run by hand on 2026-12-25 against `wrangler dev` (the real Workers runtime with a real Durable Object): upload from the live page and download in the phone app in headless Chromium, including an automatic second sync. Not covered: the deployed service and a real iPhone.
