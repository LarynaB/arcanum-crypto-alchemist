"""
Arcanum Inquisitor — Server-Side Solana NFT Triage & Rent Reclaim Proxy (Python 3.9 typing).
Built for CoinGecko API x Superteam Solana "Long Tail" Hackathon (Seeker Mobile Apps Track).
Zero API keys in the mobile client; all CoinGecko calls run server-side.
"""

import asyncio
import os
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from fastapi import FastAPI, HTTPException, Request
import httpx
import uvicorn

PRO_API_ROOT = "https://pro-api.coingecko.com/api/v3"
SPL_TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
RENT_PER_SPL_ACCOUNT_SOL = 0.00203928
BASE58_RE = re.compile(r"^[1-9A-HJ-NP-Za-km-z]{32,44}$")
SPAM_NFT_RE = re.compile(r"(\$|drop|claim|voucher|reward|airdrop|bonus|free|redeem|\.com|\.io|\.xyz|http)", re.I)

app = FastAPI(title="Arcanum Crypto Alchemist API", version="1.1.0")
_CACHE: Dict[str, Tuple[float, Any]] = {}


def _load_env_var(names: Tuple[str, ...]) -> str:
    for n in names:
        val = os.getenv(n, "").strip()
        if val:
            return val
    for env_path in (
        Path(__file__).resolve().parents[1] / ".env",
        Path(__file__).resolve().parent / ".env",
    ):
        if env_path.exists():
            for line in env_path.read_text(encoding="utf-8", errors="ignore").splitlines():
                s = line.strip()
                for n in names:
                    if s.startswith(f"{n}="):
                        out = s.split("=", 1)[1].strip().strip('"').strip("'")
                        if out:
                            return out
    return ""


def _load_cg_cred() -> str:
    return _load_env_var(("COINGECKO_PRO_API_KEY", "COINGECKO_ANALYSTPLAN_KEY", "COINGECKO_API_KEY"))


def _load_rpc_url() -> str:
    return _load_env_var(("SOLANA_RPC_URL",)) or "https://api.mainnet-beta.solana.com"


def _safe_float(val: Any, default: float = 0.0) -> float:
    try:
        return default if val is None else float(val)
    except (TypeError, ValueError):
        return default


def _utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def classify_nft_action(floor_sol: float, chg_24h_pct: float, vol_24h_sol: float, owners: float) -> Tuple[str, str]:
    """Deterministic Arcanum Inquisitor verdict (BURN / SELL / TRADE / STAKE_HOLD / WATCH)."""
    if floor_sol <= 0.005 and vol_24h_sol <= 0.1:
        return "BURN", "Floor below Solana rent value (~0.00204 SOL) with no volume — burn to reclaim rent."
    if chg_24h_pct >= 15.0 and vol_24h_sol > 0:
        return "SELL", f"Floor surged +{chg_24h_pct:.1f}% in 24h with active volume — strong take-profit window."
    if vol_24h_sol >= 5.0 and abs(chg_24h_pct) >= 5.0:
        return "TRADE", f"Active 24h turnover ({vol_24h_sol:.1f} SOL) and {chg_24h_pct:+.1f}% swing — liquid flip candidate."
    if owners >= 500 and floor_sol >= 0.2:
        return "STAKE / HOLD", f"Established holder base ({int(owners):,} owners) & steady {floor_sol:.2f} SOL floor."
    return "WATCH", "Thin volume — monitor floor liquidity before listing."


def filter_empty_classic_accounts(accts: List[Dict[str, Any]], scanned_owner: str) -> List[Dict[str, str]]:
    """Return only classic SPL Token accounts with amount == 0 and owner == scanned_owner."""
    out: List[Dict[str, str]] = []
    for a in accts:
        pubkey = str(a.get("pubkey") or "")
        acct = a.get("account") or {}
        prog = str(acct.get("owner") or SPL_TOKEN_PROGRAM)
        info = ((acct.get("data") or {}).get("parsed") or {}).get("info") or {}
        raw_amt = int((info.get("tokenAmount") or {}).get("amount") or 0)
        owner = str(info.get("owner") or "")
        mint = str(info.get("mint") or "")
        if raw_amt == 0 and pubkey and owner == scanned_owner and prog == SPL_TOKEN_PROGRAM:
            out.append({"account": pubkey, "owner": owner, "mint": mint, "program": prog})
    return out


async def _fetch_sol_price(client: httpx.AsyncClient, headers: Dict[str, str]) -> Tuple[float, float, Optional[str]]:
    now = time.monotonic()
    hit = _CACHE.get("sol_price")
    if hit and (now - hit[0]) < 60.0:
        return (hit[1][0], hit[1][1], None)
    try:
        r = await client.get(f"{PRO_API_ROOT}/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true", headers=headers)
        if r.status_code == 200:
            sol = (r.json() or {}).get("solana") or {}
            res = (_safe_float(sol.get("usd"), 0.0), round(_safe_float(sol.get("usd_24h_change"), 0.0), 2))
            if res[0] > 0:
                _CACHE["sol_price"] = (now, res)
                return (res[0], res[1], None)
        return (0.0, 0.0, f"SOL price unavailable from CoinGecko (HTTP {r.status_code})")
    except Exception:
        return (0.0, 0.0, "SOL price unavailable from CoinGecko (network error)")


async def _fetch_solana_nft_benchmarks(client: httpx.AsyncClient, headers: Dict[str, str]) -> Tuple[List[Dict[str, Any]], Optional[str]]:
    now = time.monotonic()
    hit = _CACHE.get("nft_bench")
    if hit and (now - hit[0]) < 600.0:
        return (hit[1], None)
    try:
        r_list = await client.get(
            f"{PRO_API_ROOT}/nfts/list?asset_platform_id=solana&order=h24_volume_native_desc&per_page=10&page=1",
            headers=headers,
        )
    except Exception:
        return ([], "Solana NFT Market Radar unavailable from CoinGecko (network error)")
    if r_list.status_code != 200:
        return ([], f"Solana NFT Market Radar unavailable from CoinGecko (HTTP {r_list.status_code})")
    raw_list = r_list.json() or []
    sem = asyncio.Semaphore(4)

    async def _one(item: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        nid = str(item.get("id") or "")
        if not nid:
            return None
        async with sem:
            try:
                r = await client.get(f"{PRO_API_ROOT}/nfts/{nid}", headers=headers)
                if r.status_code != 200:
                    return None
                d = r.json() or {}
                fp = d.get("floor_price") or {}
                vol = d.get("volume_24h") or {}
                mcap = d.get("market_cap") or {}
                floor_sol = round(_safe_float(fp.get("native_currency")), 4)
                floor_usd = round(_safe_float(fp.get("usd")), 2)
                vol_sol = round(_safe_float(vol.get("native_currency")), 2)
                mcap_usd = round(_safe_float(mcap.get("usd")), 0)
                total_supply = int(_safe_float(d.get("total_supply"), 0.0))
                chg_24h = round(_safe_float(d.get("floor_price_in_usd_24h_percentage_change")), 2)
                owners = _safe_float(d.get("number_of_unique_addresses"), 0.0)
                action, reason = classify_nft_action(floor_sol, chg_24h, vol_sol, owners)
                slug = re.sub(r"[^a-z0-9]+", "_", str(d.get("name") or nid).lower()).strip("_")
                return {
                    "id": nid,
                    "name": d.get("name") or item.get("name") or nid,
                    "symbol": str(d.get("symbol") or "").upper(),
                    "image": (d.get("image") or {}).get("small") or "",
                    "floor_sol": floor_sol,
                    "floor_usd": floor_usd,
                    "volume_24h_sol": vol_sol,
                    "market_cap_usd": mcap_usd,
                    "total_supply": total_supply,
                    "change_24h_pct": chg_24h,
                    "owners": int(owners),
                    "action": action,
                    "reason": reason,
                    "coingecko_url": f"https://www.coingecko.com/en/nft/{nid}",
                    "tensor_url": f"https://www.tensor.trade/trade/{slug}",
                    "magiceden_url": f"https://magiceden.io/marketplace/{slug}",
                }
            except Exception:
                return None

    rows = [x for x in await asyncio.gather(*[_one(it) for it in raw_list[:8]]) if x]
    if rows:
        _CACHE["nft_bench"] = (now, rows)
        return (rows, None)
    return ([], "Solana NFT Market Radar returned no collections from CoinGecko")


@app.get("/api/inquisitor/wallet/{address}")
async def inquisitor_wallet(address: str) -> Dict[str, Any]:
    clean = (address or "").strip()
    if not BASE58_RE.match(clean):
        raise HTTPException(status_code=400, detail="Not a valid Solana address")
    cred = _load_cg_cred()
    if not cred:
        return {"ok": False, "error": "CoinGecko Analyst key required on server", "code": 401}
    headers = {"x-cg-pro-api-key": cred, "Accept": "application/json"}

    rpc_url = _load_rpc_url()
    async with httpx.AsyncClient(timeout=20.0) as client:
        rpc_payload = {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "getTokenAccountsByOwner",
            "params": [clean, {"programId": SPL_TOKEN_PROGRAM}, {"encoding": "jsonParsed"}],
        }
        das_payload = {
            "jsonrpc": "2.0",
            "id": 2,
            "method": "getAssetsByOwner",
            "params": {"ownerAddress": clean, "page": 1, "limit": 200},
        }
        (sol_usd, sol_chg, sol_warn), (benchmarks, bench_warn), rpc_resp, das_resp = await asyncio.gather(
            _fetch_sol_price(client, headers),
            _fetch_solana_nft_benchmarks(client, headers),
            client.post(rpc_url, json=rpc_payload),
            client.post(rpc_url, json=das_payload),
        )

    warnings: List[str] = []
    if sol_warn:
        warnings.append(sol_warn)
    if bench_warn:
        warnings.append(bench_warn)

    accts = ((rpc_resp.json() or {}).get("result") or {}).get("value") or [] if rpc_resp.status_code == 200 else []
    empty_accounts = filter_empty_classic_accounts(accts, clean)

    # Parse DAS NFTs/cNFTs with artwork thumbnails, value, utility, rarity & collection grouping
    das_items = ((das_resp.json() or {}).get("result") or {}).get("items") or [] if das_resp.status_code == 200 else []
    bench_floor_map = {str(b.get("name") or "").strip().lower(): float(b.get("floor_usd") or 0) for b in benchmarks if b.get("floor_usd")}
    spl_rent_usd = round(RENT_PER_SPL_ACCOUNT_SOL * sol_usd, 2) if sol_usd > 0 else 0.0
    col_map: Dict[str, Dict[str, Any]] = {}
    wallet_nfts: List[Dict[str, Any]] = []
    for it in das_items:
        iface = str(it.get("interface") or "")
        if "Fungible" in iface and "NFT" not in iface:
            continue
        mint = str(it.get("id") or "")
        content = it.get("content") or {}
        meta = content.get("metadata") or {}
        name = str(meta.get("name") or mint[:8]).strip()
        desc = str(meta.get("description") or "").lower()
        attrs = meta.get("attributes") if isinstance(meta.get("attributes"), list) else []
        links = content.get("links") or {}
        files = content.get("files") or []
        img = str(links.get("image") or (files[0].get("uri") if files and isinstance(files[0], dict) else "") or "")
        compressed = bool((it.get("compression") or {}).get("compressed"))
        supply = it.get("supply") or {}
        max_supply = supply.get("print_max_supply")
        # Determine collection key & display name
        col_id = ""
        for g in (it.get("grouping") or []):
            if g.get("group_key") == "collection" and g.get("group_value"):
                col_id = str(g["group_value"])
                break
        col_name = re.sub(r"\s*#\d+.*$", "", name).strip() or "Other Collectibles"
        group_key = col_id or col_name.lower()

        # Extract rich on-chain traits (DRiP rarity, artist, drop, file type, phishing links)
        trait_map: Dict[str, str] = {}
        has_phish_url = False
        for a in attrs:
            if isinstance(a, dict):
                t_type = str(a.get("trait_type") or "").strip().lower()
                t_val = str(a.get("value") or "").strip()
                if t_type and t_val:
                    trait_map[t_type] = t_val
                    if "http" in t_val.lower() or ".com" in t_val.lower() or "claim" in t_val.lower():
                        has_phish_url = True

        is_spam = bool(SPAM_NFT_RE.search(name)) or has_phish_url
        is_drip = ("drop" in trait_map) or ("rarity" in trait_map) or ("drip" in col_name.lower())
        action = "BURN SPAM" if is_spam else ("HOLD / TRADE" if not compressed else "HOLD / COLLECT")
        reason = (
            "Likely spam/phishing airdrop — burn to clean wallet."
            if is_spam
            else ("Standard SPL NFT (~0.00204 SOL rent) — check Tensor/Magic Eden floor." if not compressed else "DRiP / Compressed NFT — trade on drip.tensor.trade.")
        )

        # Honest USD value: CoinGecko floor if matched, else SPL reclaimable rent, else DRiP Tensor market
        cg_floor = bench_floor_map.get(col_name.lower(), 0.0)
        if is_spam:
            value_usd = 0.0
            value_label = "$0.00 (Spam)"
        elif cg_floor > 0:
            value_usd = round(cg_floor, 2)
            value_label = f"${cg_floor:,.2f} (CG Floor)"
        elif not compressed and spl_rent_usd > 0:
            value_usd = spl_rent_usd
            value_label = f"${spl_rent_usd:.2f} (SPL Rent)"
        elif is_drip:
            value_usd = 0.0
            value_label = "DRiP Market"
        else:
            value_usd = 0.0
            value_label = "Tensor Market"

        # Honest utility derived from on-chain DAS metadata
        file_type = trait_map.get("file type", "").lower()
        if is_spam:
            utility = "Phishing / Burn"
        elif file_type in ("mp3", "wav", "audio") or "music" in desc:
            utility = "DRiP Music NFT"
        elif any(k in desc or k in name.lower() for k in ("pass", "ticket", "membership", "stake", "yield", "game", "access")):
            utility = "Pass / Utility"
        elif is_drip:
            artist = trait_map.get("artist", "")
            utility = f"DRiP Art · {artist}" if artist else "DRiP Collectible"
        elif "Programmable" in iface:
            utility = "pNFT · Royalty Art"
        elif max_supply == 1:
            utility = "1/1 Fine Art"
        elif len(attrs) >= 4:
            utility = "PFP Collectible"
        else:
            utility = "Solana Art"

        # Honest rarity derived from on-chain DAS attributes & supply
        rarity = (
            trait_map.get("rarity")
            or trait_map.get("tier")
            or trait_map.get("edition")
            or trait_map.get("rank")
            or trait_map.get("class")
            or ""
        )[:24]
        if not rarity:
            if is_spam:
                rarity = "Spam"
            elif max_supply == 1:
                rarity = "1/1 Unique"
            elif len(attrs) >= 5:
                rarity = f"Rare ({len(attrs)} traits)"
            elif len(attrs) >= 2:
                rarity = f"Common ({len(attrs)} traits)"
            else:
                rarity = "Edition"

        nft_obj = {
            "mint": mint,
            "name": name,
            "image": img,
            "compressed": compressed,
            "collection_name": col_name,
            "is_spam": is_spam,
            "is_drip": is_drip,
            "action": action,
            "reason": reason,
            "value_usd": value_usd,
            "value_label": value_label,
            "utility": utility,
            "rarity": rarity,
        }
        wallet_nfts.append(nft_obj)
        if group_key not in col_map:
            col_map[group_key] = {
                "id": group_key,
                "name": col_name,
                "cover_image": img,
                "count": 0,
                "is_spam": is_spam,
                "is_drip": is_drip,
                "action": action,
                "utility": utility,
                "value_label": value_label,
                "top_rarity": rarity,
                "sample_mint": mint,
                "items": [],
            }
        grp = col_map[group_key]
        grp["count"] += 1
        # Upgrade collection top_rarity if a rarer piece is found
        rank_order = {"Ultimate": 5, "Legendary": 4, "1/1 Unique": 4, "Rare": 3, "Common": 2, "Edition": 1, "Spam": 0}
        if rank_order.get(rarity.split(" ")[0], 1) > rank_order.get(str(grp.get("top_rarity", "")).split(" ")[0], 1):
            grp["top_rarity"] = rarity
        if not grp["cover_image"] and img:
            grp["cover_image"] = img
        if len(grp["items"]) < 40:
            grp["items"].append(nft_obj)

    collections = sorted(col_map.values(), key=lambda c: (c["is_spam"], -c["count"]))
    reclaim_sol = round(len(empty_accounts) * RENT_PER_SPL_ACCOUNT_SOL, 4)
    reclaim_usd: Optional[float] = round(reclaim_sol * sol_usd, 2) if sol_usd > 0 else None
    return {
        "ok": True,
        "warnings": warnings,
        "attribution": "Data powered by CoinGecko API",
        "computed_note": "Action verdicts (BURN / SELL / TRADE / STAKE / HOLD) are Arcanum Crypto Alchemist calculations, not CoinGecko data.",
        "scanned_at": _utc_now(),
        "address": clean,
        "sol_price_usd": round(sol_usd, 2) if sol_usd > 0 else None,
        "sol_change_24h_pct": sol_chg if sol_usd > 0 else None,
        "total_spl_accounts": len(accts),
        "empty_account_count": len(empty_accounts),
        "reclaimable_sol": reclaim_sol,
        "reclaimable_usd": reclaim_usd,
        "empty_accounts_batch": empty_accounts[:15],
        "wallet_nft_count": len(wallet_nfts),
        "collection_count": len(collections),
        "collections": collections[:24],
        "wallet_nfts": wallet_nfts[:25],
        "solana_nft_market": benchmarks,
    }


_ALLOWED_RPC_METHODS = {
    "getLatestBlockhash",
    "getBalance",
    "getAccountInfo",
    "getSignatureStatuses",
    "sendTransaction",
    "simulateTransaction",
    "getEpochInfo",
    "getSlot",
    "getVersion",
    "getGenesisHash",
    "getMinimumBalanceForRentExemption",
}


@app.post("/api/inquisitor/rpc")
async def inquisitor_rpc(request: Request) -> Any:
    """Server-side Solana Mainnet JSON-RPC proxy (keeps RPC credentials off the client)."""
    body = await request.json()
    method = str(body.get("method") or "") if isinstance(body, dict) else ""
    if method not in _ALLOWED_RPC_METHODS:
        raise HTTPException(status_code=403, detail=f"RPC method not allowed: {method}")
    rpc_url = _load_rpc_url()
    async with httpx.AsyncClient(timeout=20.0) as client:
        r = await client.post(rpc_url, json=body)
    return r.json()


@app.get("/health")
async def health() -> Dict[str, Any]:
    return {"ok": True, "service": "arcanum-inquisitor"}


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8035")))
