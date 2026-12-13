import { useState, type FormEvent } from "react";
import { Mail, Phone, UserRound } from "lucide-react";
import { admin } from "@/lib/api";
import type { ContactMessage, Customer, Settings } from "@/lib/models";
import { AdminState, adminDate, type AdminAction } from "./AdminUI";

export function AdminCustomers({ customers }: { customers: Customer[] }) {
  if (!customers.length) return <AdminState title="No customers yet" description="Customers appear here when they place their first order." />;

  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {customers.map((customer) => (
        <li key={customer.id} className="admin-card flex min-w-0 flex-col gap-4 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#F9ECEB] text-wine"><UserRound className="size-4" aria-hidden="true" /></div>
            <div className="min-w-0">
              <h2 className="break-words font-serif text-xl font-semibold leading-tight text-wine">{customer.name}</h2>
              <p className="mt-1 text-xs text-[#70575B]">{customer.order_count} {customer.order_count === 1 ? "order" : "orders"}</p>
            </div>
          </div>
          <ContactLinks email={customer.email} phone={customer.phone} />
          <p className="mt-auto border-t border-[#F0E6E4] pt-3 text-xs text-[#70575B]">Last order <span className="ml-1 font-semibold text-[#4D3438]">{adminDate(customer.last_order_at)}</span></p>
        </li>
      ))}
    </ul>
  );
}

export function AdminMessages({ messages }: { messages: ContactMessage[] }) {
  if (!messages.length) return <AdminState title="No messages yet" description="Messages sent through the storefront contact form will appear here." />;

  return (
    <ul className="space-y-4">
      {messages.map((message) => (
        <li key={message.id} className="admin-card p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 className="min-w-0 break-words font-serif text-xl font-semibold text-wine">{message.name}</h2>
            <time dateTime={message.created_at} className="text-xs text-[#70575B]">{adminDate(message.created_at)}</time>
          </div>
          <p className="my-3 whitespace-pre-wrap break-words text-sm leading-relaxed">{message.message}</p>
          <div className="border-t border-[#F0E6E4] pt-3"><ContactLinks email={message.email} phone={message.phone} /></div>
        </li>
      ))}
    </ul>
  );
}

function ContactLinks({ email, phone }: { email?: string; phone?: string }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-[#70575B]">
      {email && <a href={`mailto:${email}`} className="inline-flex min-w-0 items-start gap-2 hover:text-wine hover:underline"><Mail className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span className="break-all">{email}</span></a>}
      {phone && <a href={`tel:${phone}`} className="inline-flex min-w-0 items-start gap-2 hover:text-wine hover:underline"><Phone className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span className="break-words">{phone}</span></a>}
    </div>
  );
}

const settingsGroups = [
  {
    title: "Checkout & contact",
    fields: [
      { key: "delivery_fee", label: "Delivery fee (R)", type: "number" },
      { key: "min_order", label: "Minimum order (R)", type: "number" },
      { key: "whatsapp_number", label: "WhatsApp (with country code)", type: "tel" },
    ],
  },
  {
    title: "Social profiles",
    fields: [
      { key: "instagram_handle", label: "Instagram handle", type: "text" },
      { key: "tiktok_handle", label: "TikTok handle", type: "text" },
    ],
  },
  {
    title: "Storefront copy",
    fields: [
      { key: "announcement", label: "Announcement bar", type: "text" },
      { key: "about_headline", label: "About headline", type: "text" },
      { key: "about_text", label: "About text", type: "textarea" },
      { key: "delivery_info", label: "Delivery information", type: "textarea" },
      { key: "returns_info", label: "Returns information", type: "textarea" },
      { key: "care_info", label: "Care information", type: "textarea" },
    ],
  },
] as const satisfies ReadonlyArray<{
  title: string;
  fields: ReadonlyArray<{ key: keyof Settings; label: string; type: string }>;
}>;

export function AdminSettings({ settings, pending, run }: { settings: Settings; pending: boolean; run: AdminAction }) {
  const [draft, setDraft] = useState<Partial<Record<keyof Settings, string>>>({});
  const dirty = Object.keys(draft).length > 0;
  const update = (key: keyof Settings, value: string) => setDraft((previous) => ({ ...previous, [key]: value }));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty || pending) return;
    const { delivery_fee, min_order, ...text } = draft;
    const payload: Partial<Settings> = {
      ...text,
      ...(delivery_fee === undefined ? {} : { delivery_fee: Number(delivery_fee) }),
      ...(min_order === undefined ? {} : { min_order: Number(min_order) }),
    };
    if (await run(() => admin.saveSettings(payload), "Settings saved")) {
      setDraft({});
    }
  }

  return (
    <form className="max-w-4xl space-y-4" onSubmit={save}>
      {settingsGroups.map((group) => (
        <section key={group.title} className="admin-card p-4 sm:p-6">
          <h2 className="font-serif text-2xl font-semibold text-wine">{group.title}</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {group.fields.map(({ key, label, type }) => {
              const value = draft[key] ?? settings[key];
              return (
                <label key={key} className={`admin-label ${type === "textarea" ? "sm:col-span-2" : ""}`}>
                  {label}
                  {type === "textarea" ? (
                    <textarea className="admin-field" rows={3} value={value} disabled={pending} data-testid={`set-${key}`} onChange={(event) => update(key, event.target.value)} />
                  ) : (
                    <input className="admin-field" type={type} min={type === "number" ? 0 : undefined} step={type === "number" ? "0.01" : undefined}
                      required={type === "number"} value={value} disabled={pending} data-testid={`set-${key}`} onChange={(event) => update(key, event.target.value)} />
                  )}
                </label>
              );
            })}
          </div>
        </section>
      ))}
      <div className="flex items-center justify-end gap-3">
        {dirty && <button type="button" className="admin-secondary" disabled={pending} onClick={() => setDraft({})}>Discard</button>}
        <button className="admin-button" disabled={!dirty || pending}>{pending ? "Saving…" : "Save settings"}</button>
      </div>
    </form>
  );
}
