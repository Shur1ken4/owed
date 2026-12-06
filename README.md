# Owed

**Get paid today for money you lost in a hack.** Hack, scam and crash victims prove their loss, Owed prices it with
CoinGecko data, and they can sell the claim instantly for test USDC in one atomic Solana devnet transaction.

> Work in progress for the Long Tail hackathon (CoinGecko API x Solana). Devnet only, test USDC only. Not financial advice.
> The full README (setup for judges, how CoinGecko and Solana are used, screenshots) is being written.

## Quick start (local)

```bash
npm install
cp .env.example .env.local
npm run setup:devnet   # treasury, test USDC mint, claim collection (devnet)
npm run setup:pq       # Owed's Falcon-512 passport-signing key
npm run dev
```

## Post-quantum signed Claim Passports

Every Claim Passport (the record of a victim's verified loss, priced with CoinGecko data) is:

1. hashed: SHA-256 of its canonical JSON (sorted keys, all numbers as decimal strings);
2. signed with **Falcon-512** (`@noble/post-quantum`) over the UTF-8 string `owed:passport:v1:<hash>`;
3. anchored on **Solana devnet** as an SPL Memo with that exact string, signed by Owed's treasury
   (`HXecB8D7kwYnvuH42kc11aAqR1erqGexrLqWrF7qbNHk`).

Anyone can check a passport at `/verify/<passport id>`: the hash, the signature and the on-chain memo are all
checked in the browser. The Claim Passport is post-quantum signed; the claim token itself is a normal Solana asset.

**Owed's Falcon-512 public key** (also served at `/.well-known/owed-pq-key.json`), key id `2cf2199982f23900`:

```
CR296zLZL/Ag9vfSoBNoJEjP2p9ssT700te61AYVypPirxIuLn7eMevnLQHymggCYmOQvVKDRR4cGr3Gwrvp1WVoFTSuFT4ceCBhZiwhdApcQKuFQF2yezo/o5tkQXLwAwi2vXhSAnwhI41OuKqjXKgzXkgB2SgvUMEe5T9tYWziBxlPnlGW4qyqeu1EtvHqouUIc42ElvBAif9HctZDG2SrUOELgYytzH2Sd9Wmwa8K6o3WXeoDdrnU8YbYS7To3bMW2i8TupfL+sh9jgotsxLeTzAWg0MaJCw+MW2kC6BbcQy2AoRIYAfVtdhWFNFU9GVErwHHkn3AN9uSxlDxwTDkIAYupYw3P0UZLcLrR3cn8gJcBpgLlVc0Jol6QusrBBh0CaOkKU54AWCpxtkKJbcIFxduHqSb5BSuy7ExvfYBUgE9jLrXn+nLgJmW0VFMLGKyiLReaVyhwUtEzo2whVRBQI/WoZqgYWDs4nxBTm3kIRkyJrDLC9GmzX2WFHe+ailN8rBwgcU9Mj0y1Twi0pBoe1noybInUKELwBXRNLaYCQ9cf7xoUPgkIi6lgldVKcZLOkTvBkreJ7rCWHbRDVgVEvPSFBcSDaY8gZyjAQyyF8ZWgGyYuXFl6Kj9RibxFi+tgYY5aOBoYXh5er5DPWhwmKDJ5POGD4wadOaREK4QMXLDFYNvpMgCw8mlkh/iV4cLQ0KpaP6LOCcuA9RlW9DmZExB9hMNLKQ+rZRCrgCOj3hW8CXs0zoElmBqKEBvuQBH4G3Zf9kc9ftHqY5SajXZiDO5oShQpU+eLNllIvim8IglsxcP3f5/dStlYQWwItg5V1Bdg2zkKCGo0xRTiDGGllRZIAmE8+vJk1MVZwONQl2mPKIozZr/GEGeazVHbCrk9VAOA9aNwBFxduWehBahFwpMLy6lJ1mjlPO3Qlrbh4jICsD7CFDAzFap8qOSWe5CaCiYasSfpAX8CMUFMApZTTK0gDGVdL8JAwFEs4icMitcpKj4Ozq6iBcW8HyrXp3jHNlcMKsgZSzQhosZY7pkhRSADMvZmdE2tUtefFkBgIkG2fSZBZqkt8Q0GnGyQg4a73SE4HJFLmp8+edbg8QPbThKM7VEYEdBfNgIY9KtiXuyJCQcEESCKvqt9k74+qoaR3V/NXbqahB0PNRIdOdPxSYNKjOEXw9CvYhwj1XW
```
