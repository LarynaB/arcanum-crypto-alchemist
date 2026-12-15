import { AlchemistFeature } from '@/features/alchemist/alchemist-feature'
import { ClusterUiOfflineAlert } from '@/features/cluster/ui/cluster-ui-offline-alert'
import { AppProviders } from '@/features/core/data-access/app-providers'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { WalletFeatureEntry } from '@/features/wallet/wallet-feature-entry'

export function App() {
  return (
    <AppProviders>
      <ShellUiPage>
        <ClusterUiOfflineAlert />
        <AlchemistFeature />
        <WalletFeatureEntry />
        <footer className="mt-6 border-t pt-4 text-center text-xs text-muted-foreground">
          Not financial advice. Data may be delayed. Action verdicts are Arcanum Crypto Alchemist calculations, not
          CoinGecko data. Data powered by{' '}
          <a
            className="text-primary underline"
            href="https://www.coingecko.com/en/api"
            rel="noopener noreferrer"
            target="_blank"
          >
            CoinGecko API
          </a>
          .
        </footer>
      </ShellUiPage>
    </AppProviders>
  )
}
