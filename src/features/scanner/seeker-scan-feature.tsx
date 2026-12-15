import { useEffect, useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

interface HoldingItem {
  address: string
  symbol: string
  name: string
  value_usd: number
  price_usd: number
  change_24h_pct: number
  pool_liquidity_usd: number
  exit_risk: string
  bag_of_pool_pct: number
  gt_score: number | null
  safety_flags: string[]
  is_rwa: boolean
  rwa_issuer: string | null
}

interface ScanResponse {
  ok: boolean
  error?: string
  address?: string
  total_usd?: number
  change_24h_pct?: number
  excluded_count?: number
  health?: {
    score: number
    grade: string
    trapped_count: number
  }
  holdings?: HoldingItem[]
  warnings?: string[]
}

const PROXY_BASE = (import.meta.env.VITE_COINGECKO_PROXY_URL as string | undefined)?.replace(/\/$/, '') || ''

const PRESETS = [
  { label: 'xStocks Trader', address: '4gtnFprfzM2CRtRZeh8BuscNFTKvkvF4Cfzb1uneuAJs' },
  { label: 'Spam Magnet (toly.sol)', address: '86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY' },
]

function fmtUsd(n: number | undefined): string {
  const v = Number(n ?? 0)
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`
  return `$${v.toFixed(2)}`
}

export function SeekerScanFeature() {
  const [address, setAddress] = useState(PRESETS[0].address)
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<ScanResponse | null>(null)
  const [errMsg, setErrMsg] = useState('')
  const [camActive, setCamActive] = useState(false)
  const [camNote, setCamNote] = useState('')
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  async function runScan(targetAddr?: string) {
    const clean = (targetAddr ?? address).trim()
    if (!clean) return
    setLoading(true)
    setErrMsg('')
    try {
      const resp = await fetch(`${PROXY_BASE}/api/xray/wallet/${encodeURIComponent(clean)}`)
      const json = (await resp.json()) as ScanResponse
      if (!resp.ok || !json.ok) {
        setErrMsg(json.error || `Scan failed (HTTP ${resp.status})`)
        setData(null)
      } else {
        setData(json)
      }
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : 'Network error reaching CoinGecko proxy')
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
        setCamNote(
          'Camera preview active. On Android Chrome / Seeker, QR codes auto-scan; otherwise paste the address below.',
        )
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
              void runScan(raw)
              break
            }
          }
        } catch {
          // ignore transient frame decode errors
        }
      }, 600)
    } catch {
      setCamNote('Camera permission denied — paste any Solana address below.')
    }
  }

  useEffect(() => {
    return () => stopCamera()
  }, [])

  const health = data?.health

  return (
    <Card className="mb-6">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Scan Before You Buy — Seeker Mobile</CardTitle>
            <CardDescription>
              Point your phone camera at any Solana QR code or paste an address for live CoinGecko liquidity, safety
              flags &amp; exit-trap verdicts.
            </CardDescription>
          </div>
          <Badge variant="outline">Zero API Keys in Client</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Input
            className="min-w-[220px] flex-1 font-mono text-xs"
            placeholder="Paste Solana address or scan QR..."
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          <Button disabled={loading} onClick={() => void runScan()}>
            {loading ? 'Scanning...' : 'Scan'}
          </Button>
          <Button variant="outline" onClick={() => (camActive ? stopCamera() : void startQrCamera())}>
            {camActive ? 'Stop Camera' : 'Scan QR'}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Try live:</span>
          {PRESETS.map((p) => (
            <Button
              key={p.address}
              size="sm"
              variant="secondary"
              onClick={() => {
                setAddress(p.address)
                void runScan(p.address)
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

        {data?.ok && health && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border p-3">
                <div className="text-[11px] uppercase text-muted-foreground">Trusted Total</div>
                <div className="font-mono text-lg font-bold">{fmtUsd(data.total_usd)}</div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-[11px] uppercase text-muted-foreground">Health Grade</div>
                <div className="font-mono text-lg font-bold">
                  {health.grade} ({health.score}/100)
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-[11px] uppercase text-muted-foreground">Exit Traps</div>
                <div className="font-mono text-lg font-bold">{health.trapped_count}</div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-[11px] uppercase text-muted-foreground">Spam Filtered</div>
                <div className="font-mono text-lg font-bold">{data.excluded_count ?? 0}</div>
              </div>
            </div>

            <div className="space-y-2">
              {(data.holdings ?? []).slice(0, 6).map((h) => (
                <div
                  key={h.address}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2 font-semibold">
                      <span>{h.symbol}</span>
                      {h.is_rwa && h.rwa_issuer && <Badge variant="secondary">RWA · {h.rwa_issuer}</Badge>}
                      <Badge variant={h.exit_risk === 'liquid' ? 'outline' : 'destructive'}>
                        {h.exit_risk === 'thin_trap'
                          ? 'Thin Trap (<$10K)'
                          : h.exit_risk === 'trapped'
                            ? `Exit Trap (${h.bag_of_pool_pct}%)`
                            : h.exit_risk === 'slippage_risk'
                              ? `Slippage (${h.bag_of_pool_pct}%)`
                              : 'Liquid'}
                      </Badge>
                    </div>
                    <div className="text-muted-foreground">
                      {h.name} · GT {h.gt_score ?? 'n/a'} ·{' '}
                      {h.safety_flags.length ? h.safety_flags.join(', ') : 'Clean'}
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="font-bold">{fmtUsd(h.value_usd)}</div>
                    <a
                      className="text-[11px] text-primary underline"
                      href={`https://solscan.io/token/${h.address}`}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Solscan ↗
                    </a>
                  </div>
                </div>
              ))}
            </div>

            <p className="text-[11px] text-muted-foreground">
              Exit Liquidity &amp; Wallet Health Score are Arcanum calculations, not CoinGecko data. Data powered by{' '}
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
          </div>
        )}
      </CardContent>
    </Card>
  )
}
