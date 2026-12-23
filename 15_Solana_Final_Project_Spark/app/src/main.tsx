import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react'
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui'
import '@solana/wallet-adapter-react-ui/styles.css'
import './index.css'

import App from './App.tsx'
import { RPC_URL } from './lib/spark.ts'
import { I18nProvider } from './lib/i18n.tsx'
import { ToastProvider } from './state/toast.tsx'
import { SparkProvider } from './state/spark.tsx'
import { SparkWorldProvider } from './components/SparkWorld.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <SparkWorldProvider>
        <ConnectionProvider endpoint={RPC_URL}>
          <WalletProvider wallets={[]} autoConnect>
            <WalletModalProvider>
              <I18nProvider>
                <ToastProvider>
                  <SparkProvider>
                    <App />
                  </SparkProvider>
                </ToastProvider>
              </I18nProvider>
            </WalletModalProvider>
          </WalletProvider>
        </ConnectionProvider>
      </SparkWorldProvider>
    </BrowserRouter>
  </StrictMode>,
)
