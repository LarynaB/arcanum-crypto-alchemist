"""Unit tests for Arcanum Crypto Alchemist server (Python 3.9 typing, no live network)."""

import asyncio
import os
import sys
import unittest
from pathlib import Path
from typing import Any, Dict
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import alchemist_api  # noqa: E402


class _FakeResp:
    def __init__(self, status_code: int, payload: Any) -> None:
        self.status_code = status_code
        self._payload = payload

    def json(self) -> Any:
        return self._payload


class _FakeClient:
    async def get(self, url: str, headers: Dict[str, str] = None) -> _FakeResp:
        return _FakeResp(503, {})

    async def post(self, url: str, json: Dict[str, Any] = None) -> _FakeResp:
        return _FakeResp(200, {"result": {"value": [], "items": []}})

    async def __aenter__(self) -> "_FakeClient":
        return self

    async def __aexit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        return None


class TestAlchemistApi(unittest.TestCase):
    def test_env_name_coingecko_pro_api_key(self) -> None:
        with patch.dict(
            os.environ,
            {"COINGECKO_PRO_API_KEY": "demo-pro-val"},
            clear=True,
        ):
            self.assertEqual(alchemist_api._load_cg_cred(), "demo-pro-val")

    def test_filter_empty_classic_accounts_zero_and_owner_only(self) -> None:
        wallet = "EjX2BcZQLBaejdZYfkYZdU8Px8GWr8vSgSymLJKMDTNU"
        other = "86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY"
        accts = [
            # Valid: amount 0, owner matches, classic SPL Token program
            {
                "pubkey": "AcctEmptyValid111111111111111111111111111111",
                "account": {
                    "owner": alchemist_api.SPL_TOKEN_PROGRAM,
                    "data": {"parsed": {"info": {"owner": wallet, "mint": "MintA", "tokenAmount": {"amount": "0"}}}},
                },
            },
            # Invalid: non-zero balance
            {
                "pubkey": "AcctNonZero111111111111111111111111111111111",
                "account": {
                    "owner": alchemist_api.SPL_TOKEN_PROGRAM,
                    "data": {"parsed": {"info": {"owner": wallet, "mint": "MintB", "tokenAmount": {"amount": "5"}}}},
                },
            },
            # Invalid: different owner
            {
                "pubkey": "AcctOtherOwner111111111111111111111111111111",
                "account": {
                    "owner": alchemist_api.SPL_TOKEN_PROGRAM,
                    "data": {"parsed": {"info": {"owner": other, "mint": "MintC", "tokenAmount": {"amount": "0"}}}},
                },
            },
            # Invalid: Token-2022 program
            {
                "pubkey": "AcctToken20221111111111111111111111111111111",
                "account": {
                    "owner": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
                    "data": {"parsed": {"info": {"owner": wallet, "mint": "MintD", "tokenAmount": {"amount": "0"}}}},
                },
            },
        ]
        res = alchemist_api.filter_empty_classic_accounts(accts, wallet)
        self.assertEqual(len(res), 1)
        self.assertEqual(res[0]["account"], "AcctEmptyValid111111111111111111111111111111")
        self.assertEqual(res[0]["owner"], wallet)
        self.assertEqual(res[0]["mint"], "MintA")
        self.assertEqual(res[0]["program"], alchemist_api.SPL_TOKEN_PROGRAM)

    def test_warnings_on_sol_price_and_market_failure(self) -> None:
        alchemist_api._CACHE.clear()
        with patch.dict(os.environ, {"COINGECKO_PRO_API_KEY": "demo-pro-val"}, clear=True):
            with patch.object(alchemist_api.httpx, "AsyncClient", return_value=_FakeClient()):
                res = asyncio.run(
                    alchemist_api.inquisitor_wallet("EjX2BcZQLBaejdZYfkYZdU8Px8GWr8vSgSymLJKMDTNU")
                )
        self.assertTrue(res["ok"])
        self.assertIsNone(res["sol_price_usd"])
        self.assertIsNone(res["reclaimable_usd"])
        self.assertEqual(len(res["warnings"]), 2)
        self.assertTrue(any("SOL price" in w for w in res["warnings"]))
        self.assertTrue(any("Market Radar" in w for w in res["warnings"]))


if __name__ == "__main__":
    unittest.main()
