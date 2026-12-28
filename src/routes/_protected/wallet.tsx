import { createFileRoute } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import { Plus, Wallet, X } from 'lucide-react'
import {
  getWallet,
  getWalletTransactions,
  getDepositProducts,
} from '@/lib/store-credit.functions'
import { getUserGiftLinks } from '@/lib/gift-link.functions'
import { AppShell } from '@/components/layout/app-shell'
import { Button } from '@/components/ui/app-button'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { TransactionList } from '@/components/wallet/transaction-list'
import { GiftLinksList } from '@/components/wallet/gift-links-list'
import { DepositPanel } from '@/components/wallet/deposit-panel'
import { getCartItemCount } from '@/lib/cart.functions'
import { getProfileUrl } from '@/lib/constants'
import { formatPrice } from '@/lib/utils'

export const Route = createFileRoute('/_protected/wallet')({
  loader: async () => {
    const [wallet, transactions, giftLinks, depositProducts, cartCount] =
      await Promise.all([
        getWallet(),
        getWalletTransactions({ data: { page: 1, pageSize: 20 } }),
        getUserGiftLinks({ data: { page: 1, pageSize: 20 } }),
        getDepositProducts(),
        getCartItemCount(),
      ])
    return { wallet, transactions, giftLinks, depositProducts, cartCount }
  },
  component: WalletPage,
})

function WalletPage() {
  const {
    wallet,
    transactions: initialTx,
    giftLinks: initialLinks,
    depositProducts,
    cartCount,
  } = Route.useLoaderData()
  const { user, workspaces, walletBalance, wishlistEnabled } = Route.useRouteContext()

  const profileUrl = getProfileUrl(user)

  const [depositOpen, setDepositOpen] = useState(true)

  const [txData, setTxData] = useState(initialTx)
  const [txPage, setTxPage] = useState(1)
  const [txLoading, setTxLoading] = useState(false)

  const [linksData, setLinksData] = useState(initialLinks)
  const [linksPage, setLinksPage] = useState(1)
  const [linksLoading, setLinksLoading] = useState(false)

  const handleTxPageChange = useCallback(async (page: number) => {
    setTxLoading(true)
    try {
      const result = await getWalletTransactions({
        data: { page, pageSize: 20 },
      })
      setTxData(result)
      setTxPage(page)
    } finally {
      setTxLoading(false)
    }
  }, [])

  const handleLinksPageChange = useCallback(async (page: number) => {
    setLinksLoading(true)
    try {
      const result = await getUserGiftLinks({
        data: { page, pageSize: 20 },
      })
      setLinksData(result)
      setLinksPage(page)
    } finally {
      setLinksLoading(false)
    }
  }, [])

  const handlePasswordChange = (id: string, hasPassword: boolean) =>
    setLinksData((prev) => ({
      ...prev,
      links: prev.links.map((link) => (link.id === id ? { ...link, hasPassword } : link)),
    }))

  const balance = wallet ? Number(wallet.balance) : 0

  return (
    <AppShell
      activePage="shop"
      profileUrl={profileUrl}
      userName={user.name}
      userImage={user.image}
      cartItemCount={cartCount}
      walletBalance={walletBalance}
      workspaces={workspaces}
      wishlistEnabled={wishlistEnabled}
      pageTitle="Wallet"
      pageDescription="Manage your store credit balance"
    >
      <div className="flex-1 px-4 pb-8 pt-5 md:px-8 md:pt-7">
        <div className="mx-auto flex max-w-2xl flex-col gap-6 md:max-w-5xl md:flex-row md:items-start">
          <div className="min-w-0 flex-1">
            {/* Balance card */}
            <div
              className="overflow-hidden rounded-2xl p-5 md:p-6"
              style={{ backgroundColor: 'oklch(0.61 0.17 25 / 0.08)' }}
            >
              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label variant="overline">
                    Wallet balance
                  </Label>
                  <p className="mt-1 text-headline font-bold text-foreground md:text-display">
                    {formatPrice(balance, 'NGN')}
                  </p>
                  <p className="mt-1.5 hidden text-body-sm text-muted-foreground md:block">
                    Use it at checkout in the Shop
                  </p>
                </div>
                <div
                  className="hidden size-14 items-center justify-center rounded-full bg-background shadow-sm md:flex"
                >
                  <Wallet className="size-6 text-brand" />
                </div>
                <Button
                  variant={depositOpen ? 'outline' : 'brand'}
                  className="md:hidden"
                  aria-expanded={depositOpen}
                  onClick={() => setDepositOpen((v) => !v)}
                >
                  {depositOpen ? <X className="size-4" /> : <Plus className="size-4" />}
                  {depositOpen ? 'Close' : 'Add money'}
                </Button>
              </div>

              {depositOpen && (
                <div className="mt-4 rounded-2xl bg-card p-4 md:hidden">
                  <DepositPanel products={depositProducts} balance={balance} />
                </div>
              )}
            </div>

            {/* Tabs */}
            <Tabs defaultValue="transactions" className="mt-6">
              <TabsList variant="pill">
                <TabsTrigger value="transactions">Transactions</TabsTrigger>
                <TabsTrigger value="gifts">
                  Sent Gifts
                  {linksData.total > 0 && (
                    <span className="ml-1.5 text-caption text-muted-foreground">
                      ({linksData.total})
                    </span>
                  )}
                </TabsTrigger>
              </TabsList>

              <TabsContent value="transactions" className="mt-4">
                <TransactionList
                  transactions={txData.transactions}
                  total={txData.total}
                  page={txPage}
                  pageSize={txData.pageSize}
                  loading={txLoading}
                  onPageChange={handleTxPageChange}
                />
              </TabsContent>
              <TabsContent value="gifts" className="mt-4">
                <GiftLinksList
                  links={linksData.links}
                  total={linksData.total}
                  page={linksPage}
                  pageSize={linksData.pageSize}
                  loading={linksLoading}
                  onPageChange={handleLinksPageChange}
                  onPasswordChange={handlePasswordChange}
                />
              </TabsContent>
            </Tabs>
          </div>

          {/* Always-visible deposit panel (desktop) */}
          <section
            aria-labelledby="deposit-panel-title"
            className="hidden w-[360px] shrink-0 rounded-2xl border border-border bg-card p-[22px] md:sticky md:top-7 md:block"
          >
            <h2
              id="deposit-panel-title"
              className="text-title-lg text-foreground"
            >
              Add money
            </h2>
            <p className="mb-3.5 mt-0.5 text-body-sm text-muted-foreground">
              Pick an amount or type your own.
            </p>
            <DepositPanel products={depositProducts} balance={balance} />
          </section>
        </div>
      </div>
    </AppShell>
  )
}
