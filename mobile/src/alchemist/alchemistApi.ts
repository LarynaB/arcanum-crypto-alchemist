import React, { createContext, useCallback, useContext, useState } from "react";

export const API_BASE = "https://arcanumfleet.tech";
export const DEMO_WALLET = "EjX2BcZQLBaejdZYfkYZdU8Px8GWr8vSgSymLJKMDTNU";

export interface EmptyAccountItem {
  account: string;
  owner: string;
  mint: string;
  program: string;
}

export interface WalletNft {
  mint: string;
  name: string;
  image: string;
  compressed: boolean;
  collection_name: string;
  is_spam: boolean;
  action: string;
  reason: string;
  value_usd?: number;
  value_label?: string;
  utility?: string;
  rarity?: string;
}

export interface NftCollection {
  id: string;
  name: string;
  cover_image: string;
  count: number;
  is_spam: boolean;
  action: string;
  utility?: string;
  value_label?: string;
  top_rarity?: string;
  sample_mint?: string;
  items: WalletNft[];
}

export interface NftBenchmark {
  id: string;
  name: string;
  symbol: string;
  image: string;
  floor_sol: number;
  floor_usd: number;
  volume_24h_sol: number;
  market_cap_usd?: number;
  total_supply?: number;
  change_24h_pct: number;
  owners: number;
  action: string;
  reason: string;
  coingecko_url?: string;
  tensor_url?: string;
  magiceden_url?: string;
}

export interface AlchemistResponse {
  ok: boolean;
  error?: string;
  warnings?: string[];
  address?: string;
  sol_price_usd?: number | null;
  sol_change_24h_pct?: number | null;
  total_spl_accounts?: number;
  empty_account_count?: number;
  reclaimable_sol?: number;
  reclaimable_usd?: number | null;
  empty_accounts_batch?: EmptyAccountItem[];
  wallet_nft_count?: number;
  collection_count?: number;
  collections?: NftCollection[];
  wallet_nfts?: WalletNft[];
  solana_nft_market?: NftBenchmark[];
}

export type TriageTag = "BURN" | "SELL" | "KEEP";

interface AlchemistContextValue {
  address: string;
  setAddress: (v: string) => void;
  loading: boolean;
  error: string;
  data: AlchemistResponse | null;
  scanWallet: (target?: string) => Promise<void>;
  triage: Record<string, TriageTag>;
  setTriageTag: (mint: string, tag: TriageTag) => void;
}

const AlchemistContext = createContext<AlchemistContextValue | null>(null);

export function AlchemistProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState(DEMO_WALLET);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<AlchemistResponse | null>(null);
  const [triage, setTriage] = useState<Record<string, TriageTag>>({});

  const scanWallet = useCallback(
    async (target?: string) => {
      const clean = (target ?? address).trim();
      if (!clean) return;
      setAddress(clean);
      setLoading(true);
      setError("");
      try {
        const resp = await fetch(
          `${API_BASE}/api/inquisitor/wallet/${encodeURIComponent(clean)}`
        );
        const json = (await resp.json()) as AlchemistResponse;
        if (!resp.ok || !json.ok) {
          setError(json.error || `Scan failed (HTTP ${resp.status})`);
          setData(null);
        } else {
          setData(json);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Network error");
        setData(null);
      } finally {
        setLoading(false);
      }
    },
    [address]
  );

  const setTriageTag = useCallback((mint: string, tag: TriageTag) => {
    setTriage((prev) => ({ ...prev, [mint]: tag }));
  }, []);

  return (
    <AlchemistContext.Provider
      value={{
        address,
        setAddress,
        loading,
        error,
        data,
        scanWallet,
        triage,
        setTriageTag,
      }}
    >
      {children}
    </AlchemistContext.Provider>
  );
}

export function useAlchemist() {
  const ctx = useContext(AlchemistContext);
  if (!ctx) {
    throw new Error("useAlchemist must be used inside AlchemistProvider");
  }
  return ctx;
}
