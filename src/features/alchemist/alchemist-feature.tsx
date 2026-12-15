import { getCloseAccountInstruction } from '@solana-program/token'
import {
  address as toAddress,
  appendTransactionMessageInstructions,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} from '@solana/kit'
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react'
import { useWalletAccountTransactionSigner } from '@solana/react'
import type { UiWalletAccount } from '@wallet-standard/ui'
import { useEffect, useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useAppClient } from '@/features/core/data-access/use-app-client'

interface EmptyAccountItem {
  account: string
  owner: string
  mint: string
  program: string
}

interface WalletNft {
  mint: string
  name: string
  image: string
  compressed: boolean
  collection_name: string
  is_spam: boolean
  action: string
  reason: string
  value_usd?: number
  value_label?: string
  utility?: string
  rarity?: string
}

interface NftCollection {
  id: string
  name: string
  cover_image: string
  count: number
  is_spam: boolean
  is_drip?: boolean
  action: string
  utility?: string
  value_label?: string
  top_rarity?: string
  sample_mint?: string
  items: WalletNft[]
}

interface NftBenchmark {
  id: string
  name: string
  symbol: string
  image: string
  floor_sol: number
  floor_usd: number
  volume_24h_sol: number
  market_cap_usd?: number
  total_supply?: number
  change_24h_pct: number
  owners: number
  action: string
  reason: string
  coingecko_url?: string
  tensor_url?: string
  magiceden_url?: string
}

interface AlchemistResponse {
  ok: boolean
  error?: string
  warnings?: string[]
  address?: string
  sol_price_usd?: number | null
  sol_change_24h_pct?: number | null
  total_spl_accounts?: number
  empty_account_count?: number
  reclaimable_sol?: number
  reclaimable_usd?: number | null
  empty_accounts_batch?: EmptyAccountItem[]
  wallet_nft_count?: number
  collection_count?: number
  collections?: NftCollection[]
  solana_nft_market?: NftBenchmark[]
}

const PRESETS = [
  { label: 'Demo Vault (EjX2...DTNU)', address: 'EjX2BcZQLBaejdZYfkYZdU8Px8GWr8vSgSymLJKMDTNU' },
  { label: 'Spam Magnet (toly.sol)', address: '86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY' },
]

function ReclaimRentPanel({
  account,
  batch,
  onDone,
}: {
  account: UiWalletAccount
  batch: EmptyAccountItem[]
  onDone: () => void
}) {
  const client = useAppClient()
  const signer = useWalletAccountTransactionSigner(account, client.chain)
  const [confirmReclaim, setConfirmReclaim] = useState(false)
  const [reclaiming, setReclaiming] = useState(false)
  const [reclaimErr, setReclaimErr] = useState('')
  const [sig, setSig] = useState('')

  const canReclaim = batch.length > 0
  const batchSol = (batch.length * 0.00203928).toFixed(4)

  async function handleConfirmAndSign() {
    setConfirmReclaim(false)
    setReclaiming(true)
    setReclaimErr('')
    setSig('')
    try {
      const { value: latestBlockhash } = await client.rpc.getLatestBlockhash().send()
      const ownerAddr = toAddress(account.address)
      const ixs = batch.map((e) =>
        getCloseAccountInstruction({
          account: toAddress(e.account),
          destination: ownerAddr,
          owner: ownerAddr,
        }),
      )
      const message = pipe(
        createTransactionMessage({ version: 0 }),
        (draft) => setTransactionMessageFeePayerSigner(signer, draft),
        (draft) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, draft),
        (draft) => appendTransactionMessageInstructions(ixs, draft),
      )
      const signedTx = await signTransactionMessageWithSigners(message)
      const wireBase64 = getBase64EncodedWireTransaction(signedTx)
      const resp = await fetch('/api/inquisitor/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'sendTransaction',
          params: [wireBase64, { encoding: 'base64', skipPreflight: false, preflightCommitment: 'confirmed' }],
        }),
      })
      const json = (await resp.json()) as { result?: string; error?: { message?: string } }
      if (json.error) {
        throw new Error(json.error.message || 'RPC sendTransaction failed')
      }
      const txSig = json.result || getSignatureFromTransaction(signedTx)
      setSig(txSig)
      setTimeout(() => onDone(), 2500)
    } catch (e) {
      setReclaimErr(e instanceof Error ? e.message : String(e))
    } finally {
      setReclaiming(false)
    }
  }

  return (
    <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-semibold text-foreground">1-Tap On-Chain Rent Reclaim (0% Fee · Classic SPL Only)</div>
          <div className="text-muted-foreground">
            {canReclaim
              ? `Ready to close up to ${batch.length} zero-balance accounts owned by your connected wallet (~${batchSol} SOL back).`
              : 'No empty classic SPL accounts left to close.'}
          </div>
        </div>
        {!confirmReclaim ? (
          <Button disabled={!canReclaim || reclaiming} size="sm" onClick={() => setConfirmReclaim(true)}>
            {reclaiming ? 'Signing & sending…' : `Reclaim now (${batch.length})`}
          </Button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="font-mono text-emerald-400">
              {batch.length} accounts, ~{batchSol} SOL back
            </span>
            <Button disabled={!canReclaim || reclaiming} size="sm" onClick={() => void handleConfirmAndSign()}>
              Confirm &amp; Sign
            </Button>
            <Button size="sm" variant="outline" onClick={() => setConfirmReclaim(false)}>
              Cancel
            </Button>
          </div>
        )}
      </div>
      {reclaimErr && <div className="text-destructive">Reclaim error: {reclaimErr}</div>}
      {sig && (
        <div className="font-mono text-emerald-400">
          Sent!{' '}
          <a
            className="underline"
            href={`https://solscan.io/tx/${sig}`}
            rel="noopener noreferrer"
            target="_blank"
          >
            View on Solscan ({sig.slice(0, 8)}…{sig.slice(-6)}) ↗
          </a>
        </div>
      )}
    </div>
  )
}

export function AlchemistFeature() {
  const client = useAppClient()
  const connected = useConnectedWallet(client)
  const connectedAddress = connected?.account.address ?? ''
  const lastConnectedRef = useRef('')
  const [address, setAddress] = useState(PRESETS[0].address)
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<AlchemistResponse | null>(null)
  const [errMsg, setErrMsg] = useState('')
  const [triage, setTriage] = useState<Record<string, 'BURN' | 'SELL' | 'KEEP'>>({})
  const [triageView, setTriageView] = useState<'BURN' | 'SELL' | 'KEEP' | null>(null)
  const [selectedColId, setSelectedColId] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards')
  const [colFilter, setColFilter] = useState('')
  const [hideSpam, setHideSpam] = useState(false)
  const [marketSort, setMarketSort] = useState<'volume' | 'floor' | 'owners'>('volume')
  const [expandedMarketId, setExpandedMarketId] = useState<string | null>(null)
  const [camActive, setCamActive] = useState(false)
  const [camNote, setCamNote] = useState('')
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  async function runAlchemist(targetAddr?: string) {
    const clean = (targetAddr ?? address).trim()
    if (!clean) return
    setLoading(true)
    setErrMsg('')
    setSelectedColId(null)
    try {
      const resp = await fetch(`/api/inquisitor/wallet/${encodeURIComponent(clean)}`)
      const json = (await resp.json()) as AlchemistResponse
      if (!resp.ok || !json.ok) {
        setErrMsg(json.error || `Scan failed (HTTP ${resp.status})`)
        setData(null)
      } else {
        setData(json)
      }
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : 'Network error reaching Alchemist API')
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    setCamActive(false)
  }

  async function startQrCamera() {
    setCamNote('')
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCamNote('Camera unavailable in this browser — paste any Solana address below.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      streamRef.current = stream
      setCamActive(true)
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          void videoRef.current.play()
        }
      }, 50)
      const win = window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>
        }
      }
      if (!win.BarcodeDetector) {
        setCamNote('Camera preview active. On Android Chrome / Seeker, QR codes auto-scan; otherwise paste below.')
        return
      }
      const detector = new win.BarcodeDetector({ formats: ['qr_code'] })
      const timer = window.setInterval(async () => {
        if (!videoRef.current || !streamRef.current) {
          window.clearInterval(timer)
          return
        }
        try {
          const codes = await detector.detect(videoRef.current)
          for (const c of codes) {
            const raw = (c.rawValue || '')
              .replace(/^solana:/i, '')
              .split('?')[0]
              .trim()
            if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(raw)) {
              window.clearInterval(timer)
              stopCamera()
              setAddress(raw)
              void runAlchemist(raw)
              break
            }
          }
        } catch {
          // ignore transient decode errors
        }
      }, 600)
    } catch {
      setCamNote('Camera permission denied — paste any Solana address below.')
    }
  }

  useEffect(() => {
    return () => stopCamera()
  }, [])

  useEffect(() => {
    if (connectedAddress && connectedAddress !== lastConnectedRef.current) {
      lastConnectedRef.current = connectedAddress
      setAddress(connectedAddress)
      void runAlchemist(connectedAddress)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectedAddress])

  const burnCount = Object.values(triage).filter((v) => v === 'BURN').length
  const sellCount = Object.values(triage).filter((v) => v === 'SELL').length
  const keepCount = Object.values(triage).filter((v) => v === 'KEEP').length
  const activeCol = !triageView && selectedColId ? (data?.collections ?? []).find((c) => c.id === selectedColId) : null
  const allWalletItems = (data?.collections ?? []).flatMap((c) => c.items)
  const triageItems = triageView ? allWalletItems.filter((n) => triage[n.mint] === triageView) : []
  const displayItems = triageView ? triageItems : (activeCol?.items ?? [])
  const showingItems = Boolean(triageView || activeCol)
  const filteredCollections = (data?.collections ?? []).filter((c) => {
    if (hideSpam && c.is_spam) return false
    if (colFilter.trim() && !c.name.toLowerCase().includes(colFilter.trim().toLowerCase())) return false
    return true
  })

  function rarityColor(r?: string) {
    const v = (r ?? '').toLowerCase()
    if (v.includes('ultimate') || v.includes('legendary') || v.includes('1/1')) return 'text-amber-400 font-semibold'
    if (v.includes('rare')) return 'text-purple-400 font-semibold'
    if (v.includes('spam')) return 'text-destructive font-semibold'
    return 'text-sky-400'
  }

  return (
    <div className="mb-6 space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Arcanum Crypto Alchemist — NFT Gallery &amp; SOL Rent Reclaim</CardTitle>
              <CardDescription>
                Turn dead NFTs &amp; empty SPL accounts back into pure SOL. Browse your visual collections and decide
                what to Burn, Sell, Trade, Stake, or Hold.
              </CardDescription>
            </div>
            <Badge variant="outline">0% Fee · Zero Keys in Client</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Input
              className="min-w-[220px] flex-1 font-mono text-xs"
              placeholder="Paste Solana wallet or scan QR..."
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
            <Button disabled={loading} onClick={() => void runAlchemist()}>
              {loading ? 'Transmuting...' : 'Inspect Vault'}
            </Button>
            <Button variant="outline" onClick={() => (camActive ? stopCamera() : void startQrCamera())}>
              {camActive ? 'Stop Camera' : 'Scan QR'}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {connectedAddress && (
              <Button
                size="sm"
                variant="default"
                onClick={() => {
                  setAddress(connectedAddress)
                  void runAlchemist(connectedAddress)
                }}
              >
                Scan my wallet ({connectedAddress.slice(0, 4)}…{connectedAddress.slice(-4)})
              </Button>
            )}
            <span className="text-xs text-muted-foreground">Try live:</span>
            {PRESETS.map((p) => (
              <Button
                key={p.address}
                size="sm"
                variant="secondary"
                onClick={() => {
                  setAddress(p.address)
                  void runAlchemist(p.address)
                }}
              >
                {p.label}
              </Button>
            ))}
          </div>

          {camActive && (
            <div className="overflow-hidden rounded-lg border bg-black">
              <video ref={videoRef} className="max-h-56 w-full object-cover" muted playsInline />
            </div>
          )}
          {camNote && <p className="text-xs text-muted-foreground">{camNote}</p>}
          {errMsg && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              {errMsg}
            </div>
          )}
        </CardContent>
      </Card>

      {data?.ok && (
        <>
          {(data.warnings?.length ?? 0) > 0 && (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300">
              <strong>Live data notice:</strong> {data.warnings?.join(' · ')}
            </div>
          )}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>SOL Rent Alchemy (Empty SPL Accounts)</CardTitle>
                  <CardDescription>
                    Closing empty token accounts via Solana&apos;s native SPL CloseAccount instruction returns ~0.00204
                    SOL per account directly to your wallet.
                  </CardDescription>
                </div>
                <Badge variant="secondary">
                  {data.sol_price_usd != null ? `SOL $${data.sol_price_usd.toFixed(2)}` : 'SOL price unavailable'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border p-3">
                  <div className="text-[11px] uppercase text-muted-foreground">Reclaimable SOL</div>
                  <div className="font-mono text-lg font-bold text-emerald-500">+{data.reclaimable_sol} SOL</div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-[11px] uppercase text-muted-foreground">Live USD Value</div>
                  <div className="font-mono text-lg font-bold">
                    {data.reclaimable_usd != null ? `$${data.reclaimable_usd.toFixed(2)}` : 'Unavailable'}
                  </div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-[11px] uppercase text-muted-foreground">Empty Accounts</div>
                  <div className="font-mono text-lg font-bold">{data.empty_account_count}</div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-[11px] uppercase text-muted-foreground">Collectibles</div>
                  <div className="font-mono text-lg font-bold">
                    {data.wallet_nft_count} ({data.collection_count} sets)
                  </div>
                </div>
              </div>

              {connected?.account && connectedAddress === data.address ? (
                <ReclaimRentPanel
                  account={connected.account}
                  batch={(data.empty_accounts_batch ?? []).slice(0, 15)}
                  onDone={() => void runAlchemist(connectedAddress)}
                />
              ) : (
                <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-foreground">
                        1-Tap On-Chain Rent Reclaim (0% Fee · Classic SPL Only)
                      </div>
                      <div className="text-muted-foreground">
                        {connectedAddress
                          ? 'Click "Scan my wallet" above to enable on-chain reclaim for your connected wallet.'
                          : 'Connect your Solana wallet (Seeker / MWA / Privy) and scan it to reclaim rent on-chain.'}
                      </div>
                    </div>
                    <Button disabled size="sm">
                      Reclaim now ({(data.empty_accounts_batch ?? []).slice(0, 15).length})
                    </Button>
                  </div>
                </div>
              )}
              <div className="mt-3 rounded-lg border bg-muted/30 p-3 text-xs space-y-1.5">
                <div className="font-semibold text-primary">How to Reclaim &amp; Use Your SOL Rent (0% Fee)</div>
                <ol className="list-decimal space-y-1 pl-4 text-muted-foreground">
                  <li>
                    <strong className="text-foreground">Why it&apos;s locked:</strong> Every SPL token or NFT you ever
                    held opens an on-chain account with a <span className="font-mono">~0.00204 SOL</span> rent deposit.
                    Selling or transferring leaves the empty shell behind.
                  </li>
                  <li>
                    <strong className="text-foreground">How to reclaim safely:</strong> Closing empty accounts via
                    Solana&apos;s native SPL <span className="font-mono">CloseAccount</span> instruction only closes{' '}
                    <span className="font-mono">balance = 0</span> shells (active tokens &amp; NFTs are never touched).
                    You can batch-close directly from your wallet or via{' '}
                    <a
                      className="text-primary underline"
                      href="https://sol-incinerator.com/"
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Sol Incinerator ↗
                    </a>
                    .
                  </li>
                  <li>
                    <strong className="text-foreground">Put reclaimed SOL to work:</strong> Stake for native Solana
                    yield, cover Seeker dApp gas fees, or rotate into liquid Solana assets.
                  </li>
                </ol>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>
                    {triageView
                      ? `${triageView} Queue (${triageItems.length})`
                      : activeCol
                        ? `${activeCol.name} (${activeCol.count})`
                        : `Collectibles & Art (${data.wallet_nft_count ?? 0} NFTs · ${data.collection_count ?? 0} collections)`}
                  </CardTitle>
                  <CardDescription>
                    {triageView
                      ? `Showing all NFTs you marked ${triageView}. Click Tensor ↗ to list or change status anytime.`
                      : activeCol
                        ? 'Tap Burn, Sell, or Keep on any art piece.'
                        : 'Tap any collection to browse artwork, or click Burn / Sell / Keep to view your queue.'}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
                  {showingItems && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setTriageView(null)
                        setSelectedColId(null)
                      }}
                    >
                      ← All Collections
                    </Button>
                  )}
                  <Button
                    className="h-7 px-2.5 text-xs"
                    size="sm"
                    variant={triageView === 'BURN' ? 'destructive' : 'outline'}
                    onClick={() => setTriageView((v) => (v === 'BURN' ? null : 'BURN'))}
                  >
                    Burn: {burnCount}
                  </Button>
                  <Button
                    className="h-7 px-2.5 text-xs"
                    size="sm"
                    variant={triageView === 'SELL' ? 'default' : 'outline'}
                    onClick={() => setTriageView((v) => (v === 'SELL' ? null : 'SELL'))}
                  >
                    Sell: {sellCount}
                  </Button>
                  <Button
                    className="h-7 px-2.5 text-xs"
                    size="sm"
                    variant={triageView === 'KEEP' ? 'secondary' : 'outline'}
                    onClick={() => setTriageView((v) => (v === 'KEEP' ? null : 'KEEP'))}
                  >
                    Keep: {keepCount}
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {!showingItems && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 p-2">
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant={viewMode === 'cards' ? 'default' : 'outline'}
                      onClick={() => setViewMode('cards')}
                    >
                      Cards
                    </Button>
                    <Button
                      size="sm"
                      variant={viewMode === 'table' ? 'default' : 'outline'}
                      onClick={() => setViewMode('table')}
                    >
                      Table
                    </Button>
                    <Button
                      size="sm"
                      variant={hideSpam ? 'secondary' : 'outline'}
                      onClick={() => setHideSpam((v) => !v)}
                    >
                      {hideSpam ? 'Spam Hidden' : 'Hide Spam'}
                    </Button>
                  </div>
                  <Input
                    className="h-8 w-full max-w-[240px] text-xs"
                    placeholder="Filter by collection..."
                    value={colFilter}
                    onChange={(e) => setColFilter(e.target.value)}
                  />
                </div>
              )}

              {!showingItems && viewMode === 'table' ? (
                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b bg-muted/40 text-[10px] uppercase text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Collection</th>
                        <th className="px-3 py-2">Top Rarity</th>
                        <th className="px-3 py-2">Utility</th>
                        <th className="px-3 py-2">Value / Market</th>
                        <th className="px-3 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredCollections.map((c, idx) => (
                        <tr
                          key={c.id}
                          className="cursor-pointer transition hover:bg-muted/30"
                          onClick={() => setSelectedColId(c.id)}
                        >
                          <td className="px-3 py-2 font-mono text-muted-foreground">{idx + 1}</td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2.5">
                              {c.cover_image ? (
                                <img
                                  alt={c.name}
                                  className="h-9 w-9 rounded-md object-cover"
                                  loading="lazy"
                                  src={c.cover_image}
                                />
                              ) : (
                                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-muted text-[10px]">
                                  NFT
                                </div>
                              )}
                              <div>
                                <div className="font-semibold">{c.name}</div>
                                <div className="font-mono text-[10px] text-muted-foreground">
                                  {c.count} {c.count === 1 ? 'item' : 'items'}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className={`px-3 py-2 font-mono ${rarityColor(c.top_rarity)}`}>
                            {c.top_rarity ?? 'Common'}
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">{c.utility ?? 'Collectible'}</td>
                          <td className="px-3 py-2 font-mono text-emerald-400">{c.value_label ?? 'Tensor Market'}</td>
                          <td className="px-3 py-2 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <Badge variant={c.is_spam ? 'destructive' : 'secondary'}>{c.action}</Badge>
                              {c.sample_mint && (
                                <a
                                  className="text-[10px] text-primary underline"
                                  href={`https://www.tensor.trade/item/${c.sample_mint}`}
                                  rel="noopener noreferrer"
                                  target="_blank"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  Tensor ↗
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : !showingItems ? (
                <div className="grid grid-cols-1 gap-4 pt-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                  {filteredCollections.map((c) => (
                    <button
                      key={c.id}
                      className="group relative flex flex-col rounded-xl border bg-card/80 px-3 pb-3 pt-10 text-left transition hover:border-primary"
                      type="button"
                      onClick={() => setSelectedColId(c.id)}
                    >
                      <div className="absolute -top-4 left-1/2 h-14 w-14 -translate-x-1/2 overflow-hidden rounded-lg border-2 border-background bg-black/60 shadow-md">
                        {c.cover_image ? (
                          <img
                            alt={c.name}
                            className="h-full w-full object-cover transition group-hover:scale-105"
                            loading="lazy"
                            src={c.cover_image}
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[10px] text-muted-foreground">
                            NFT
                          </div>
                        )}
                      </div>
                      <div className="mb-2.5 truncate text-center font-mono text-xs font-semibold" title={c.name}>
                        {c.name}
                      </div>
                      <div className="grid grid-cols-2 gap-x-2 gap-y-2 border-t pt-2.5 text-[11px]">
                        <div>
                          <div className="font-mono font-semibold text-emerald-400">
                            {c.value_label ?? 'DRiP Market'}
                          </div>
                          <div className="text-[9px] uppercase tracking-wider text-muted-foreground">
                            Value / Market
                          </div>
                        </div>
                        <div className="text-right">
                          <div className={`truncate font-mono ${rarityColor(c.top_rarity)}`}>
                            {c.top_rarity ?? 'Common'}
                          </div>
                          <div className="text-[9px] uppercase tracking-wider text-muted-foreground">Top Rarity</div>
                        </div>
                        <div>
                          <div className="font-mono font-semibold">{c.count}</div>
                          <div className="text-[9px] uppercase tracking-wider text-muted-foreground">Held</div>
                        </div>
                        <div className="text-right">
                          <div className="truncate font-medium">{c.utility ?? 'DRiP Art'}</div>
                          <div className="text-[9px] uppercase tracking-wider text-muted-foreground">Utility</div>
                        </div>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between border-t pt-2 text-[10px]">
                        <Badge variant={c.is_spam ? 'destructive' : 'secondary'}>{c.action}</Badge>
                        <span className="font-mono text-primary">Open Set →</span>
                      </div>
                    </button>
                  ))}
                </div>
              ) : displayItems.length === 0 ? (
                <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                  No NFTs marked {triageView} yet. Open any collection and tap {triageView} on an art piece to add it
                  here.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {displayItems.map((n) => {
                    const picked = triage[n.mint]
                    return (
                      <div key={n.mint} className="overflow-hidden rounded-xl border bg-card">
                        <div className="aspect-square w-full overflow-hidden bg-black/40">
                          {n.image ? (
                            <img alt={n.name} className="h-full w-full object-cover" loading="lazy" src={n.image} />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
                              No Art
                            </div>
                          )}
                        </div>
                        <div className="space-y-2 p-2.5 text-xs">
                          <div className="truncate font-semibold" title={n.name}>
                            {n.name}
                          </div>
                          <div className="space-y-0.5 rounded-md bg-muted/40 px-2 py-1.5 text-[10px]">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-muted-foreground">Value</span>
                              <span
                                className={
                                  (n.value_usd ?? 0) > 0
                                    ? 'font-mono font-semibold text-emerald-500'
                                    : 'font-mono text-muted-foreground'
                                }
                              >
                                {n.value_label ?? 'Unpriced'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-muted-foreground">Utility</span>
                              <span className="truncate font-medium">{n.utility ?? 'Collectible'}</span>
                            </div>
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-muted-foreground">Rarity</span>
                              <span className="truncate font-mono">{n.rarity ?? 'Unranked'}</span>
                            </div>
                          </div>
                          <div className="flex gap-1">
                            <Button
                              className="h-7 flex-1 px-1.5 text-[11px]"
                              size="sm"
                              variant={picked === 'BURN' ? 'destructive' : 'outline'}
                              onClick={() => setTriage((prev) => ({ ...prev, [n.mint]: 'BURN' }))}
                            >
                              Burn
                            </Button>
                            <Button
                              className="h-7 flex-1 px-1.5 text-[11px]"
                              size="sm"
                              variant={picked === 'SELL' ? 'default' : 'outline'}
                              onClick={() => setTriage((prev) => ({ ...prev, [n.mint]: 'SELL' }))}
                            >
                              Sell
                            </Button>
                            <Button
                              className="h-7 flex-1 px-1.5 text-[11px]"
                              size="sm"
                              variant={picked === 'KEEP' ? 'secondary' : 'outline'}
                              onClick={() => setTriage((prev) => ({ ...prev, [n.mint]: 'KEEP' }))}
                            >
                              Keep
                            </Button>
                          </div>
                          <div className="flex justify-between text-[10px]">
                            <a
                              className="text-primary underline"
                              href={`https://www.tensor.trade/item/${n.mint}`}
                              rel="noopener noreferrer"
                              target="_blank"
                            >
                              Tensor ↗
                            </a>
                            <a
                              className="text-primary underline"
                              href={`https://solscan.io/token/${n.mint}`}
                              rel="noopener noreferrer"
                              target="_blank"
                            >
                              Solscan ↗
                            </a>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Live Solana NFT Market Radar (CoinGecko /nfts)</CardTitle>
                  <CardDescription>
                    Popular Solana collections by 24h volume. Click any market row to inspect stats &amp; trade links.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant={marketSort === 'volume' ? 'default' : 'outline'}
                    onClick={() => setMarketSort('volume')}
                  >
                    Top Volume
                  </Button>
                  <Button
                    size="sm"
                    variant={marketSort === 'floor' ? 'default' : 'outline'}
                    onClick={() => setMarketSort('floor')}
                  >
                    Highest Floor
                  </Button>
                  <Button
                    size="sm"
                    variant={marketSort === 'owners' ? 'default' : 'outline'}
                    onClick={() => setMarketSort('owners')}
                  >
                    Most Holders
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {[...(data.solana_nft_market ?? [])]
                .sort((a, b) =>
                  marketSort === 'floor'
                    ? b.floor_sol - a.floor_sol
                    : marketSort === 'owners'
                      ? b.owners - a.owners
                      : b.volume_24h_sol - a.volume_24h_sol,
                )
                .map((m) => {
                  const isOpen = expandedMarketId === m.id
                  return (
                    <div
                      key={m.id}
                      className={`rounded-lg border transition ${isOpen ? 'border-primary bg-muted/20' : 'hover:border-primary/60'}`}
                    >
                      <button
                        className="flex w-full flex-wrap items-center justify-between gap-2 p-3 text-left text-xs"
                        type="button"
                        onClick={() => setExpandedMarketId((cur) => (cur === m.id ? null : m.id))}
                      >
                        <div className="flex items-center gap-2.5">
                          {m.image ? (
                            <img
                              alt=""
                              className="h-8 w-8 rounded-full bg-muted object-cover"
                              src={m.image}
                              onError={(e) => {
                                e.currentTarget.style.display = 'none'
                              }}
                            />
                          ) : (
                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-[10px]">
                              NFT
                            </div>
                          )}
                          <div>
                            <div className="flex items-center gap-2 font-semibold">
                              <span>{m.name}</span>
                              <Badge
                                variant={
                                  m.action === 'BURN' ? 'destructive' : m.action === 'SELL' ? 'default' : 'secondary'
                                }
                              >
                                {m.action}
                              </Badge>
                            </div>
                            <div className="text-muted-foreground">{m.reason}</div>
                          </div>
                        </div>
                        <div className="text-right font-mono">
                          <div className="font-bold">
                            {m.floor_sol} SOL (${m.floor_usd.toLocaleString()})
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            24h {m.change_24h_pct >= 0 ? '+' : ''}
                            {m.change_24h_pct}% · Vol {m.volume_24h_sol} SOL · {m.owners.toLocaleString()} owners{' '}
                            {isOpen ? '▲' : '▼'}
                          </div>
                        </div>
                      </button>
                      {isOpen && (
                        <div className="border-t bg-background/60 px-3 py-2.5 text-xs">
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            <div>
                              <div className="text-[10px] uppercase text-muted-foreground">Market Cap</div>
                              <div className="font-mono font-semibold">${(m.market_cap_usd ?? 0).toLocaleString()}</div>
                            </div>
                            <div>
                              <div className="text-[10px] uppercase text-muted-foreground">Total Supply</div>
                              <div className="font-mono font-semibold">{(m.total_supply ?? 0).toLocaleString()}</div>
                            </div>
                            <div>
                              <div className="text-[10px] uppercase text-muted-foreground">24h Volume</div>
                              <div className="font-mono font-semibold">{m.volume_24h_sol} SOL</div>
                            </div>
                            <div>
                              <div className="text-[10px] uppercase text-muted-foreground">Unique Holders</div>
                              <div className="font-mono font-semibold">{m.owners.toLocaleString()}</div>
                            </div>
                          </div>
                          <div className="mt-2.5 flex flex-wrap gap-3 border-t pt-2 text-[11px]">
                            <a
                              className="font-medium text-primary underline"
                              href={m.coingecko_url ?? `https://www.coingecko.com/en/nft/${m.id}`}
                              rel="noopener noreferrer"
                              target="_blank"
                            >
                              CoinGecko ↗
                            </a>
                            <a
                              className="font-medium text-primary underline"
                              href={m.tensor_url ?? `https://www.tensor.trade/trade/${m.id}`}
                              rel="noopener noreferrer"
                              target="_blank"
                            >
                              Trade on Tensor ↗
                            </a>
                            <a
                              className="font-medium text-primary underline"
                              href={m.magiceden_url ?? `https://magiceden.io/marketplace/${m.id}`}
                              rel="noopener noreferrer"
                              target="_blank"
                            >
                              Magic Eden ↗
                            </a>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              <p className="pt-2 text-[11px] text-muted-foreground">
                Action verdicts (BURN / SELL / TRADE / STAKE / HOLD) are Arcanum Crypto Alchemist calculations, not
                CoinGecko data. Data powered by{' '}
                <a
                  className="underline"
                  href="https://www.coingecko.com/en/api"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  CoinGecko API
                </a>
                .
              </p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
