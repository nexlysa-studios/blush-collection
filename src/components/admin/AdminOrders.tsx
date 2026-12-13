import { useState } from "react";
import { ArrowUpRight, ClipboardList, Mail, MapPin, Package, Phone, Search, Wallet } from "lucide-react";
import type { Order } from "@/lib/models";
import { AdminDialog, AdminState, adminDate, adminMoney } from "./AdminUI";

const orderStatuses = ["pending", "paid", "processing", "out for delivery", "completed", "cancelled"];
const paymentStatuses = ["pending", "paid", "refunded"];
const paymentMethods: Record<string, string> = { whatsapp: "WhatsApp", eft: "EFT / bank transfer", cod: "Cash on delivery" };
const statusColors: Record<string, string> = {
  pending: "bg-[#FFF3D9] text-[#75480B]",
  paid: "bg-[#E6F3EB] text-[#235943]",
  processing: "bg-[#ECEAF8] text-[#4F4077]",
  "out for delivery": "bg-[#E5EFF8] text-[#2C526E]",
  completed: "bg-[#E6F3EB] text-[#235943]",
  cancelled: "bg-[#FBE9E7] text-[#8C3135]",
  refunded: "bg-[#F3ECF3] text-[#73516E]",
};

export type OrderChanges = Partial<Pick<Order, "order_status" | "payment_status">>;

function Status({ value, payment = false }: { value: string; payment?: boolean }) {
  return <span className={`admin-chip ${statusColors[value] ?? "bg-[#F5EEEC] text-[#5E4346]"}`}>{value || "Unknown"}{payment && value === "pending" ? " payment" : ""}</span>;
}

export function OrderRows({ orders, onSelect }: { orders: Order[]; onSelect: (order: Order) => void }) {
  return (
    <ul className="admin-card divide-y divide-[#F0E6E4]">
      {orders.map((order) => (
        <li key={order.id}>
          <button type="button" onClick={() => onSelect(order)} data-testid={`order-${order.order_number}`}
            aria-label={`View order ${order.order_number}`}
            className="group grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-xl px-4 py-4 text-left transition-colors hover:bg-[#FDF7F6] focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-wine sm:px-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto]">
            <div className="min-w-0">
              <span className="block break-words text-sm font-bold text-wine">{order.order_number}</span>
              <span className="mt-1 block break-words text-sm text-[#4D3438]">{order.customer_name}</span>
              <time className="mt-1 block text-xs text-[#70575B]" dateTime={order.created_at}>{adminDate(order.created_at)}</time>
            </div>
            <div className="col-span-2 row-start-2 flex flex-wrap items-center gap-2 lg:col-span-1 lg:row-start-auto">
              <Status value={order.order_status} />
              <Status value={order.payment_status} payment />
            </div>
            <div className="col-start-2 row-start-1 flex items-center gap-2 lg:col-start-auto sm:gap-4">
              <span className="font-serif text-xl font-semibold text-[#2E1C1E]">{adminMoney(order.total)}</span>
              <ArrowUpRight className="size-4 shrink-0 text-wine transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function AdminOrders({ orders, onSelect }: { orders: Order[]; onSelect: (order: Order) => void }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [payment, setPayment] = useState("");
  const search = query.trim().toLowerCase();
  const results = orders.filter((order) =>
    (!status || order.order_status === status) &&
    (!payment || order.payment_status === payment) &&
    (!search || [order.order_number, order.customer_name, order.email, order.phone]
      .some((value) => value?.toLowerCase().includes(search))),
  );

  if (!orders.length) return <AdminState title="No orders yet" description="New checkout orders will appear here." />;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto]">
        <label className="admin-search col-span-2 md:col-span-1">
          <Search aria-hidden="true" />
          <input type="search" className="admin-field" aria-label="Search orders" placeholder="Search by order number, name or contact" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <select className="admin-field mt-0 capitalize" aria-label="Filter by order status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All order statuses</option>
          {orderStatuses.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
        <select className="admin-field mt-0 capitalize" aria-label="Filter by payment status" value={payment} onChange={(event) => setPayment(event.target.value)}>
          <option value="">All payment statuses</option>
          {paymentStatuses.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      </div>
      <p className="text-sm text-[#70575B]" aria-live="polite">{results.length} of {orders.length} {orders.length === 1 ? "order" : "orders"}</p>
      {results.length ? <OrderRows orders={results} onSelect={onSelect} /> : (
        <AdminState title="No matching orders" action={<button className="admin-secondary" onClick={() => { setQuery(""); setStatus(""); setPayment(""); }}>Clear filters</button>} />
      )}
    </div>
  );
}

export function OrderDetails({ order, onClose, pending, onSave }: {
  order: Order;
  onClose: () => void;
  pending: boolean;
  onSave: (id: string, changes: OrderChanges) => Promise<boolean>;
}) {
  const [status, setStatus] = useState(order.order_status);
  const [payment, setPayment] = useState(order.payment_status);
  const [saveFailed, setSaveFailed] = useState(false);
  const hasChanges = status !== order.order_status || payment !== order.payment_status;
  const items = order.items ?? [];
  const unitCount = items.reduce((total, item) => total + item.quantity, 0);

  return (
    <AdminDialog wide title={order.order_number} subtitle={`Placed ${adminDate(order.created_at)}`} onClose={onClose}>
      <div className="grid gap-5 p-5 sm:p-7 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]" data-testid="admin-order-detail">
        <div className="space-y-5">
          <section className="admin-card overflow-hidden">
            <h3 className="flex items-center gap-2 border-b border-[#F0E6E4] px-4 py-3 text-sm font-semibold text-wine">
              <Package className="size-4" aria-hidden="true" /> Items <span className="ml-auto text-xs text-[#70575B]">{unitCount} {unitCount === 1 ? "piece" : "pieces"}</span>
            </h3>
            {items.length ? (
              <ul className="divide-y divide-[#F0E6E4]">
                {items.map((item, index) => (
                  <li key={`${item.product_id}-${index}`} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
                    <div className="grid size-11 place-items-center overflow-hidden rounded-lg bg-[#F8EEED] text-[#91666A]">
                      {item.image ? <img src={item.image} alt="" className="size-full object-cover" loading="lazy" /> : <Package className="size-4" aria-hidden="true" />}
                    </div>
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold">{item.name}</p>
                      <p className="mt-0.5 text-xs text-[#70575B]">{item.quantity} × {adminMoney(item.price)}</p>
                    </div>
                    <span className="text-sm font-semibold">{adminMoney(item.price * item.quantity)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="p-4 text-sm text-[#70575B]">No line items were recorded.</p>}
            <dl className="space-y-2 border-t border-[#F0E6E4] bg-[#FCF7F6] p-4 text-sm">
              <div className="flex justify-between gap-3"><dt>Subtotal</dt><dd>{adminMoney(order.subtotal)}</dd></div>
              <div className="flex justify-between gap-3"><dt>Delivery fee</dt><dd>{adminMoney(order.delivery_fee)}</dd></div>
              <div className="flex justify-between gap-3 border-t border-[#EBDEDC] pt-2 text-base font-bold text-wine"><dt>Total</dt><dd>{adminMoney(order.total)}</dd></div>
            </dl>
          </section>
          <section className="admin-card p-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-wine"><ClipboardList className="size-4" aria-hidden="true" /> Delivery notes</h3>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#70575B]">{order.notes?.trim() || "No delivery notes were added."}</p>
          </section>
        </div>
        <div className="space-y-5">
          <section className="admin-card space-y-3 p-4 text-sm">
            <h3 className="flex items-center gap-2 font-semibold text-wine"><MapPin className="size-4" aria-hidden="true" /> Customer & delivery</h3>
            <p className="break-words font-semibold">{order.customer_name}</p>
            <div className="space-y-2 text-[#70575B]">
              {order.email && <a href={`mailto:${order.email}`} className="flex items-start gap-2 hover:text-wine hover:underline"><Mail className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span className="break-all">{order.email}</span></a>}
              {order.phone && <a href={`tel:${order.phone}`} className="flex items-start gap-2 hover:text-wine hover:underline"><Phone className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span className="break-words">{order.phone}</span></a>}
            </div>
            <address className="whitespace-pre-wrap break-words border-t border-[#F0E6E4] pt-3 not-italic leading-relaxed">
              {[order.address, [order.suburb, order.city].filter(Boolean).join(", ")].filter(Boolean).join("\n") || "No delivery address recorded."}
            </address>
          </section>
          <form className="admin-card space-y-4 p-4" onSubmit={async (event) => {
            event.preventDefault();
            if (!hasChanges || pending) return;
            const changes: OrderChanges = {};
            if (status !== order.order_status) changes.order_status = status;
            if (payment !== order.payment_status) changes.payment_status = payment;
            setSaveFailed(false);
            setSaveFailed(!(await onSave(order.id, changes)));
          }}>
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-wine"><Wallet className="size-4" aria-hidden="true" /> Payment & fulfilment</h3>
              <p className="mt-2 break-words text-sm text-[#70575B]">{paymentMethods[order.payment_method] ?? (order.payment_method || "Method not recorded")}</p>
            </div>
            <div>
              <label className="admin-label" htmlFor="admin-order-status">Order status</label>
              <select id="admin-order-status" className="admin-field capitalize" disabled={pending} value={status} onChange={(event) => setStatus(event.target.value)}>
                {!orderStatuses.includes(order.order_status) && <option value={order.order_status} disabled>{order.order_status || "Unknown"}</option>}
                {orderStatuses.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </div>
            <div>
              <label className="admin-label" htmlFor="admin-payment-status">Payment status</label>
              <select id="admin-payment-status" className="admin-field capitalize" disabled={pending} value={payment} onChange={(event) => setPayment(event.target.value)}>
                {!paymentStatuses.includes(order.payment_status) && <option value={order.payment_status} disabled>{order.payment_status || "Unknown"}</option>}
                {paymentStatuses.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </div>
            {saveFailed && <p role="alert" className="text-sm text-[#8C3135]">Could not save these statuses. Try again.</p>}
            <button type="submit" className="admin-button w-full" disabled={!hasChanges || pending}>{pending ? "Saving…" : "Save statuses"}</button>
          </form>
        </div>
      </div>
    </AdminDialog>
  );
}
