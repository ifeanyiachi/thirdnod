import { createFileRoute } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import { Plus, Wallet } from 'lucide-react'
import {
  getWallet,
  getWalletTransactions,
  getDepositProducts,
} from '@/lib/store-credit.functions'
import { getUserGiftLinks } from '@/lib/gift-link.functions'
import { AppShell } from '@/components/layout/app-shell'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { TransactionList } from '@/components/wallet/transaction-list'
import { GiftLinksList } from '@/components/wallet/gift-links-list'
import { DepositModal } from '@/components/wallet/deposit-modal'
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

  const [depositOpen, setDepositOpen] = useState(false)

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
        <div className="mx-auto max-w-2xl">
          {/* Balance card */}
          <div
            className="overflow-hidden rounded-2xl p-6"
            style={{ backgroundColor: 'oklch(0.61 0.17 25 / 0.08)' }}
          >
            <div className="flex items-center justify-between">
              <div>
                <Label variant="overline">
                  Wallet balance
                </Label>
                <p className="mt-1 text-3xl font-bold text-foreground">
                  {formatPrice(balance, 'NGN')}
                </p>
              </div>
              <div
                className="flex size-12 items-center justify-center rounded-full bg-background shadow-sm"
              >
                <Wallet className="size-6 text-brand" />
              </div>
            </div>
            <Button
              variant="brand"
              className="mt-4 gap-2"
              onClick={() => setDepositOpen(true)}
            >
              <Plus className="size-4" />
              Deposit
            </Button>
          </div>

          {/* Tabs */}
          <Tabs defaultValue="transactions" className="mt-6">
            <TabsList variant="pill">
              <TabsTrigger value="transactions">Transactions</TabsTrigger>
              <TabsTrigger value="gifts">
                Sent Gifts
                {linksData.total > 0 && (
                  <span className="ml-1.5 text-xs text-muted-foreground">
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
              />
            </TabsContent>
          </Tabs>
        </div>
      </div>

      <DepositModal
        open={depositOpen}
        onClose={() => setDepositOpen(false)}
        products={depositProducts}
      />
    </AppShell>
  )
}
