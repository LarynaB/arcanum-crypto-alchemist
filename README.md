# Arcanum Crypto Alchemist

> **Launch Live App:** **[https://arcanumfleet.tech/alchemist/](https://arcanumfleet.tech/alchemist/)** · **Native Android APK:** **[v1.0.1-seeker](https://github.com/LarynaB/arcanum-crypto-alchemist/releases/tag/v1.0.1-seeker)** · **Demo Video:** **[YouTube](https://youtu.be/Lsgn91xBkMA)**  
> _Not financial advice. Data may be delayed. Powered by [CoinGecko API](https://www.coingecko.com/en/api)._

**Turn dead NFTs & empty SPL token accounts back into pure SOL — built for Solana Seeker.**

Built for the **CoinGecko API × Superteam Solana "Long Tail" Hackathon (Track #5: Seeker Mobile Apps)**, scaffolded from the official Solana Mobile template (`npx solana-mobile@latest create --template gh:solana-mobile/templates/mobile/sample-react-kit-privy`).

---

## What It Does (Mobile-First for Seeker)

1. **0%-Fee SOL Rent Alchemy**
   - Scans any Solana wallet (connected via **Mobile Wallet Adapter / Seeker Connect / Privy** or **Camera QR Scan**) via `getTokenAccountsByOwner`.
   - Detects empty SPL token accounts (`balance == 0`) locking `~0.00203928 SOL` each and calculates exact reclaimable SOL and live USD value (e.g., demo wallet `EjX2...DTNU` has **200 empty accounts = `+0.4079 SOL`** reclaimable).
2. **DRiP / Tensor-Style Visual NFT & cNFT Triage**
   - Uses Solana DAS `getAssetsByOwner` to group NFTs & cNFTs into visual collections with real artwork thumbnails.
   - Toggle between **Cards** and **Table** views, filter by collection, and hide phishing spam drops (`Hide Spam`).
   - Displays **Value (USD)**, **Utility** (`DRiP Music NFT`, `DRiP Collectible`, `pNFT`, `1/1 Fine Art`, `Phishing / Burn`), and color-coded **trait-derived Rarity** (`Legendary`, `Rare`, `Common`).
   - Tap **Burn**, **Sell**, or **Keep** on any NFT, then click the **`Burn: N`**, **`Sell: N`**, or **`Keep: N`** queue buttons to filter your action list with direct **Tensor ↗** and **Solscan ↗** links.
3. **Live Solana NFT Market Radar (CoinGecko `/nfts`)**
   - Pulls popular Solana NFT collections sorted by live 24h volume via CoinGecko Analyst API (`/nfts/list` + `/nfts/{id}`).
   - Sort by **Top Volume**, **Highest Floor**, or **Most Holders**, and click any market row to expand Market Cap, Total Supply, 24h Volume, Unique Holders, and direct **CoinGecko ↗**, **Tensor ↗**, and **Magic Eden ↗** links.

> **Transparency:** Action verdicts (`BURN / SELL / TRADE / STAKE / HOLD`) are **Arcanum Crypto Alchemist** deterministic calculations, not CoinGecko data. Data powered by [CoinGecko API](https://www.coingecko.com/en/api).

---

## Screenshots

| Vault & Collection Cards                              | NFT Triage & Queue                                | Live Solana NFT Market Radar              |
| ----------------------------------------------------- | ------------------------------------------------- | ----------------------------------------- |
| ![Vault & Collections](docs/01_vault_collections.png) | ![NFT Triage Cards](docs/02_nft_triage_cards.png) | ![Market Radar](docs/03_market_radar.png) |

---

## Architecture & API Security

- **Zero API keys in the client/APK**: All CoinGecko Analyst calls run strictly server-side through `server/alchemist_api.py` (proxied at `/api/inquisitor` in `vite.config.ts`).
- **CoinGecko Endpoints Used (Server-Side)**:
  - `GET /simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true`
  - `GET /nfts/list?asset_platform_id=solana&order=h24_volume_native_desc`
  - `GET /nfts/{id}`
- **Solana On-Chain RPC**:
  - `getTokenAccountsByOwner` (empty SPL rent detection)
  - DAS `getAssetsByOwner` (NFT/cNFT artwork, rarity, utility, phishing detection)
- **Wallet Flow**: Official Solana Mobile template with **Mobile Wallet Adapter**, **Seeker Connect**, and **Privy** embedded/external Solana wallets.

---

## Quickstart

### 1. Start the Backend Proxy (keeps CoinGecko key off the client)

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r server/requirements.txt
cp .env.example .env
# Add COINGECKO_PRO_API_KEY and SOLANA_RPC_URL to .env
PORT=8035 python3 server/alchemist_api.py
```

### 2. Start the Mobile App

```bash
npm install
# Add VITE_PRIVY_APP_ID and VITE_PRIVY_CLIENT_ID to .env
npm run dev
```

Open `http://localhost:5173/`, connect via **Seeker Connect / MWA / Privy** or click **Inspect Vault** on the demo wallet (`EjX2BcZQLBaejdZYfkYZdU8Px8GWr8vSgSymLJKMDTNU`).

### 3. Verify Build & Lint

```bash
npm run ci
```

---

## Install on Seeker (Native Android APK)

- **Download APK (GitHub Release):** **[arcanum-crypto-alchemist-v1.0.1.apk](https://github.com/LarynaB/arcanum-crypto-alchemist/releases/tag/v1.0.1-seeker)**
- **Package:** `tech.arcanumfleet.alchemist` (`versionCode 2`, Mainnet by default), built natively from Solana Mobile's official `solana-mobile-expo-template` (`mobile/`) with **Mobile Wallet Adapter (MWA)** — no WebView, no Bubblewrap, and **zero API keys in the APK**.
- **Sideload on Seeker / Android:** Download the APK from the release above, tap to install (allow install from unknown sources if prompted), then open **Arcanum Crypto Alchemist** and tap **Connect Seeker / MWA Wallet**.

A companion web/PWA interface is also live at [https://arcanumfleet.tech/alchemist/](https://arcanumfleet.tech/alchemist/).

---

## License

Apache-2.0 (see [LICENSE](LICENSE)).
