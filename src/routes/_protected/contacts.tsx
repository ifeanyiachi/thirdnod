import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import {
  ArrowLeft,
  BookUser,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import {
  getContacts,
  createContact,
  updateContact,
  deleteContact,
} from '@/lib/contacts.functions'
import { getCartItemCount } from '@/lib/cart.functions'
import { AppShell } from '@/components/layout/app-shell'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { getProfileUrl } from '@/lib/constants'
import { cn } from '@/lib/utils'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

type Contact = Awaited<ReturnType<typeof getContacts>>[number]

type ContactForm = {
  name: string
  email: string
  phoneNumber: string
  streetAddress: string
  city: string
  state: string
  country: string
  postalCode: string
  instagramHandle: string
  twitterHandle: string
  tiktokHandle: string
}

const EMPTY_FORM: ContactForm = {
  name: '',
  email: '',
  phoneNumber: '',
  streetAddress: '',
  city: '',
  state: '',
  country: '',
  postalCode: '',
  instagramHandle: '',
  twitterHandle: '',
  tiktokHandle: '',
}

export const Route = createFileRoute('/_protected/contacts')({
  loader: async () => {
    const [contacts, cartItemCount] = await Promise.all([
      getContacts({ data: {} }),
      getCartItemCount(),
    ])
    return { contacts, cartItemCount }
  },
  component: ContactsPage,
})

function ContactsPage() {
  const { contacts: initialContacts, cartItemCount } = Route.useLoaderData()
  const { user, workspaces, walletBalance, wishlistEnabled } = Route.useRouteContext()

  const profileUrl = getProfileUrl(user)

  const [contacts, setContacts] = useState<Contact[]>(initialContacts)
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<ContactForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const filtered = search.trim()
    ? contacts.filter(
        (c) =>
          c.name.toLowerCase().includes(search.toLowerCase()) ||
          c.email?.toLowerCase().includes(search.toLowerCase()),
      )
    : contacts

  const handleEdit = (contact: Contact) => {
    setEditingId(contact.id)
    setForm({
      name: contact.name,
      email: contact.email ?? '',
      phoneNumber: contact.phoneNumber ?? '',
      streetAddress: contact.streetAddress ?? '',
      city: contact.city ?? '',
      state: contact.state ?? '',
      country: contact.country ?? '',
      postalCode: contact.postalCode ?? '',
      instagramHandle: contact.instagramHandle ?? '',
      twitterHandle: contact.twitterHandle ?? '',
      tiktokHandle: contact.tiktokHandle ?? '',
    })
    setShowForm(true)
  }

  const handleNew = () => {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setShowForm(true)
  }

  const handleCancel = () => {
    setShowForm(false)
    setEditingId(null)
    setForm(EMPTY_FORM)
  }

  const handleSave = async () => {
    if (!form.name.trim()) return
    setSaving(true)
    try {
      if (editingId) {
        await updateContact({ data: { contactId: editingId, ...form } })
        setContacts((prev) =>
          prev.map((c) =>
            c.id === editingId
              ? {
                  ...c,
                  ...form,
                  email: form.email || null,
                  phoneNumber: form.phoneNumber || null,
                  streetAddress: form.streetAddress || null,
                  city: form.city || null,
                  state: form.state || null,
                  country: form.country || null,
                  postalCode: form.postalCode || null,
                  instagramHandle: form.instagramHandle || null,
                  twitterHandle: form.twitterHandle || null,
                  tiktokHandle: form.tiktokHandle || null,
                }
              : c,
          ),
        )
      } else {
        const result = await createContact({ data: form })
        const newContact: Contact = {
          id: result.id,
          userId: user.id,
          name: form.name,
          email: form.email || null,
          phoneNumber: form.phoneNumber || null,
          streetAddress: form.streetAddress || null,
          city: form.city || null,
          state: form.state || null,
          country: form.country || null,
          postalCode: form.postalCode || null,
          instagramHandle: form.instagramHandle || null,
          twitterHandle: form.twitterHandle || null,
          tiktokHandle: form.tiktokHandle || null,
          createdAt: new Date(),
          updatedAt: new Date(),
        }
        setContacts((prev) =>
          [...prev, newContact].sort((a, b) => a.name.localeCompare(b.name)),
        )
      }
      handleCancel()
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    setDeletingId(id)
    try {
      await deleteContact({ data: id })
      setContacts((prev) => prev.filter((c) => c.id !== id))
      if (editingId === id) handleCancel()
    } finally {
      setDeletingId(null)
    }
  }

  const updateField = (field: keyof ContactForm, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  return (
    <AppShell
      activePage="contacts"
      profileUrl={profileUrl}
      userName={user.name}
      userImage={user.image}
      cartItemCount={cartItemCount}
      walletBalance={walletBalance}
      workspaces={workspaces}
      wishlistEnabled={wishlistEnabled}
      pageTitle="Contacts"
      pageDescription="Save recipient details for quick access when sending nods"
    >
      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-4 border-b border-border px-4 py-4 md:px-8 md:py-5">
          <div className="relative w-48 shrink-0">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              placeholder="Search contacts..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-border bg-transparent py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
            />
          </div>
          <Button
            variant="brand"
            className="h-10 gap-2 text-[13px] font-medium"
            onClick={handleNew}
          >
            <Plus className="size-4" />
            Create new
          </Button>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Contact list */}
          <div className={cn(
            'flex w-full flex-col border-r border-border md:w-[360px] md:shrink-0',
            showForm && 'hidden md:flex',
          )}>

            <div className="flex-1 overflow-y-auto">
              {filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 py-16">
                  <BookUser className="size-10 text-muted-foreground/30" />
                  <p className="text-sm text-muted-foreground">
                    {search ? 'No contacts match your search' : 'No contacts yet'}
                  </p>
                </div>
              ) : (
                filtered.map((contact) => (
                  <button
                    key={contact.id}
                    type="button"
                    onClick={() => handleEdit(contact)}
                    className={cn(
                      'flex w-full items-center gap-3 border-b border-border/50 px-4 py-3 text-left transition-colors hover:bg-muted/50',
                      editingId === contact.id && 'bg-muted',
                    )}
                  >
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold text-muted-foreground">
                      {contact.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {contact.name}
                      </p>
                      {(contact.email || contact.phoneNumber) && (
                        <p className="truncate text-xs text-muted-foreground">
                          {contact.email || contact.phoneNumber}
                        </p>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Form panel */}
          <div className={cn(
            'flex-1 overflow-y-auto',
            !showForm && 'hidden md:block',
          )}>
            {showForm ? (
              <div className="mx-auto max-w-lg px-4 py-5 md:px-8 md:py-6">
                <div className="mb-6 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleCancel}
                      className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
                    >
                      <ArrowLeft className="size-5" />
                    </button>
                    <h2 className="font-heading text-lg font-normal">
                      {editingId ? 'Edit contact' : 'New contact'}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="hidden rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground md:block"
                  >
                    <X className="size-5" />
                  </button>
                </div>

                <div className="rounded-2xl border border-border bg-white p-5">
                  {/* Name */}
                  <div>
                    <label className="text-sm font-medium text-foreground">
                      Name <span className="text-destructive">*</span>
                    </label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => updateField('name', e.target.value)}
                      placeholder="Full name"
                      className={cn(inputClass, 'mt-2')}
                    />
                  </div>

                  {/* Email & Phone */}
                  <div className="mt-4 border-t border-border pt-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-sm font-medium text-foreground">
                          Email
                        </label>
                        <input
                          type="email"
                          value={form.email}
                          onChange={(e) => updateField('email', e.target.value)}
                          placeholder="email@example.com"
                          className={cn(inputClass, 'mt-2')}
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium text-foreground">
                          Phone number
                        </label>
                        <input
                          type="tel"
                          value={form.phoneNumber}
                          onChange={(e) => updateField('phoneNumber', e.target.value)}
                          placeholder="+234..."
                          className={cn(inputClass, 'mt-2')}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Address */}
                  <div className="mt-4 border-t border-border pt-4">
                    <p className="text-sm font-medium text-foreground">Address</p>
                    <div className="mt-3 space-y-3">
                      <input
                        type="text"
                        value={form.streetAddress}
                        onChange={(e) => updateField('streetAddress', e.target.value)}
                        placeholder="Street address"
                        className={inputClass}
                      />
                      <div className="grid grid-cols-2 gap-3">
                        <input
                          type="text"
                          value={form.city}
                          onChange={(e) => updateField('city', e.target.value)}
                          placeholder="City"
                          className={inputClass}
                        />
                        <input
                          type="text"
                          value={form.state}
                          onChange={(e) => updateField('state', e.target.value)}
                          placeholder="State"
                          className={inputClass}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <input
                          type="text"
                          value={form.country}
                          onChange={(e) => updateField('country', e.target.value)}
                          placeholder="Country"
                          className={inputClass}
                        />
                        <input
                          type="text"
                          value={form.postalCode}
                          onChange={(e) => updateField('postalCode', e.target.value)}
                          placeholder="Postal code"
                          className={inputClass}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Social media */}
                  <div className="mt-4 border-t border-border pt-4">
                    <p className="text-sm font-medium text-foreground">Social media</p>
                    <div className="mt-3 space-y-3">
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">
                          Instagram
                        </label>
                        <div className="mt-1.5 flex">
                          <span className="flex items-center rounded-l-lg border border-r-0 border-border bg-muted/50 px-2.5 text-sm text-muted-foreground">
                            @
                          </span>
                          <input
                            type="text"
                            value={form.instagramHandle}
                            onChange={(e) => updateField('instagramHandle', e.target.value)}
                            placeholder="username"
                            className="w-full rounded-r-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">
                          Twitter / X
                        </label>
                        <div className="mt-1.5 flex">
                          <span className="flex items-center rounded-l-lg border border-r-0 border-border bg-muted/50 px-2.5 text-sm text-muted-foreground">
                            @
                          </span>
                          <input
                            type="text"
                            value={form.twitterHandle}
                            onChange={(e) => updateField('twitterHandle', e.target.value)}
                            placeholder="username"
                            className="w-full rounded-r-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">
                          TikTok
                        </label>
                        <div className="mt-1.5 flex">
                          <span className="flex items-center rounded-l-lg border border-r-0 border-border bg-muted/50 px-2.5 text-sm text-muted-foreground">
                            @
                          </span>
                          <input
                            type="text"
                            value={form.tiktokHandle}
                            onChange={(e) => updateField('tiktokHandle', e.target.value)}
                            placeholder="username"
                            className="w-full rounded-r-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="mt-5 flex items-center gap-3">
                  <Button
                    variant="brand"
                    onClick={handleSave}
                    disabled={saving || !form.name.trim()}
                    className="h-10 gap-2 rounded-full px-5 text-sm font-medium"
                  >
                    {saving && <Spinner size="sm" />}
                    {editingId ? 'Save changes' : 'Add contact'}
                  </Button>
                  <Button variant="outline" onClick={handleCancel} className="h-10 rounded-full px-5 text-sm font-medium">
                    Cancel
                  </Button>
                  {editingId && (
                    <Button
                      variant="outline"
                      className="ml-auto h-10 rounded-full px-4 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => handleDelete(editingId)}
                      disabled={deletingId === editingId}
                    >
                      {deletingId === editingId ? (
                        <Spinner size="sm" />
                      ) : (
                        <Trash2 className="size-4" />
                      )}
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground">
                <BookUser className="size-12 opacity-30" />
                <p className="text-sm">Select a contact or add a new one</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  )
}
