import type { UiWalletAccount } from '@wallet-standard/ui'
import { ExternalLinkIcon, LogOutIcon } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { getExplorerUrl } from '@/features/cluster/data-access/clusters'
import { useAppClient } from '@/features/core/data-access/use-app-client'
import { useAppCluster } from '@/features/core/data-access/use-app-cluster'

export function WalletFeatureAccount({ account }: { account: UiWalletAccount }) {
  const client = useAppClient()
  const cluster = useAppCluster()
  const [solBalance, setSolBalance] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    async function loadBalance() {
      try {
        const resp = await fetch('/api/inquisitor/rpc', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getBalance',
            params: [account.address],
          }),
        })
        const json = (await resp.json()) as { result?: { value?: number } }
        const lamports = json.result?.value
        if (active && typeof lamports === 'number') {
          setSolBalance(lamports / 1_000_000_000)
        }
      } catch {
        // ignore transient network errors
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadBalance()
    const timer = window.setInterval(() => void loadBalance(), 15000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [account.address])

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle>Connected Account</CardTitle>
          <CardDescription>Live Solana Mainnet balance (refreshes every 15s).</CardDescription>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            void client.wallet.disconnect()
          }}
        >
          <LogOutIcon className="mr-1.5 size-3.5" />
          Disconnect
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-muted-foreground text-xs">Address</span>
          <a
            className="text-primary inline-flex max-w-full items-center gap-1 font-mono text-sm underline underline-offset-4"
            href={getExplorerUrl(cluster, `/address/${account.address}`)}
            rel="noreferrer"
            target="_blank"
          >
            <span className="truncate">{account.address}</span>
            <ExternalLinkIcon className="size-3 shrink-0" />
          </a>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-muted-foreground text-xs">Balance</span>
          {loading && solBalance === null ? (
            <Skeleton className="h-8 w-32" />
          ) : (
            <span className="font-mono text-3xl font-semibold tabular-nums text-emerald-400">
              {solBalance !== null ? `${solBalance.toFixed(5)} SOL` : '—'}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
