import { useState } from "react";
import { Link, Navigate, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CircleHelp, ExternalLink, LayoutDashboard, LogOut, MessageSquare, Package, Settings, ShoppingBag, TriangleAlert, Users, Wallet } from "lucide-react";
import { toast } from "sonner";
import { admin, catalog, getAdmin, getDashboard, signOut } from "@/lib/api";
import type { AdminStats, Order } from "@/lib/models";
import { AdminProducts, AdminFaqs } from "@/components/admin/AdminCatalog";
import { AdminCustomers, AdminMessages, AdminSettings } from "@/components/admin/AdminInfo";
import { AdminOrders, OrderDetails, OrderRows, type OrderChanges } from "@/components/admin/AdminOrders";
import { AdminState, adminMoney, type AdminAction } from "@/components/admin/AdminUI";

const tabs = {
  overview: { label: "Overview", icon: LayoutDashboard },
  orders: { label: "Orders", icon: ShoppingBag },
  products: { label: "Products", icon: Package },
  customers: { label: "Customers", icon: Users },
  messages: { label: "Messages", icon: MessageSquare },
  faqs: { label: "FAQs", icon: CircleHelp },
  settings: { label: "Settings", icon: Settings },
};
type Tab = keyof typeof tabs;

export default function AdminDashboard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("overview");
  const [selectedOrder, setSelectedOrder] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const profile = useQuery({ queryKey: ["admin", "profile"], queryFn: getAdmin, retry: false, staleTime: 0 });
  const enabled = !!profile.data;
  const dashboard = useQuery({ queryKey: ["admin", "dashboard"], queryFn: getDashboard, enabled });
  const products = useQuery({ ...catalog.products, enabled: enabled && tab === "products" });
  const categories = useQuery({ ...catalog.categories, enabled: enabled && tab === "products" });
  const faqs = useQuery({ ...catalog.faqs, enabled: enabled && tab === "faqs" });
  const settings = useQuery({ ...catalog.settings, enabled: enabled && tab === "settings" });

  const mutation = useMutation({
    mutationFn: (operation: () => Promise<unknown>) => operation(),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["catalog"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] }),
      ]);
    },
  });

  const run: AdminAction = async (operation, success) => {
    try {
      await mutation.mutateAsync(operation);
      toast.success(success);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The change could not be saved.");
      return false;
    }
  };

  function selectTab(next: Tab) {
    setTab(next);
    window.scrollTo({ top: 0 });
  }

  function saveOrder(id: string, changes: OrderChanges) {
    return run(async () => {
      await admin.updateOrder(id, changes);
      queryClient.setQueryData<Awaited<ReturnType<typeof getDashboard>>>(["admin", "dashboard"], (previous) => previous && ({
        ...previous,
        orders: previous.orders.map((order) => order.id === id ? { ...order, ...changes } : order),
      }));
    }, "Order updated");
  }

  async function logout() {
    setSigningOut(true);
    try {
      await signOut();
      await navigate({ to: "/admin/login", replace: true });
      queryClient.removeQueries({ queryKey: ["admin"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Sign out failed.");
      setSigningOut(false);
    }
  }

  if (profile.isPending || profile.isError) {
    return (
      <main className="grid min-h-dvh place-items-center bg-[#FBF8F6] px-5">
        <div className="w-full max-w-sm">
          <AdminState loading={profile.isPending} title={profile.isPending ? "Checking your session…" : "Could not check your session"}
            action={profile.isError && <Link to="/admin/login" className="admin-secondary">Back to sign in</Link>} />
        </div>
      </main>
    );
  }
  const me = profile.data;
  if (!me) return <Navigate to="/admin/login" replace />;

  const data = dashboard.data;
  const detail = data?.orders.find((order) => order.id === selectedOrder);
  const selectOrder = (order: Order) => setSelectedOrder(order.id);
  const queries = {
    overview: [dashboard], orders: [dashboard], customers: [dashboard], messages: [dashboard],
    products: [products, categories], faqs: [faqs], settings: [settings],
  }[tab];
  const isLoading = queries.some((query) => query.isPending);
  const failed = queries.some((query) => query.isError && !query.data);
  const Icon = tabs[tab].icon;

  return (
    <div className="min-h-dvh bg-[#FBF8F6] lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]" data-testid="admin-dashboard">
      <aside className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-3 bg-wine-dark px-4 py-4 text-white sm:px-6 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:items-stretch lg:gap-7 lg:overflow-y-auto lg:p-5">
        <div className="min-w-0 px-1 lg:pt-3">
          <div className="font-brittany text-[1.85rem] leading-none text-[#FADADD] sm:text-4xl">Jules For Her</div>
          <p className="mt-1 text-xs font-medium text-[#F1CFCB]">Boutique admin</p>
        </div>
        <nav aria-label="Admin sections" className="col-span-2 row-start-2 grid grid-cols-4 gap-1.5 sm:grid-cols-7 lg:flex lg:flex-1 lg:flex-col">
          {(Object.keys(tabs) as Tab[]).map((key) => {
            const entry = tabs[key];
            return (
              <button key={key} type="button" onClick={() => selectTab(key)} data-testid={`tab-${key}`}
                aria-current={tab === key ? "page" : undefined}
                className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FADADD] lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-sm ${tab === key ? "bg-[#F6DEDD] text-wine-dark" : "text-[#F5DFDF] hover:bg-white/10"}`}>
                <entry.icon className="size-4 shrink-0" aria-hidden="true" /> {entry.label}
              </button>
            );
          })}
        </nav>
        <div className="flex items-center gap-1 lg:flex-col lg:items-stretch lg:gap-1.5 lg:border-t lg:border-white/20 lg:pt-4">
          <p className="hidden break-words px-3 pb-1 text-sm font-semibold text-[#FADADD] lg:block">{me.name}</p>
          <Link to="/" aria-label="View storefront" title="View storefront" className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2.5 text-sm text-[#F5DFDF] hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FADADD]">
            <ExternalLink className="size-4" aria-hidden="true" /> <span className="hidden lg:inline">View storefront</span>
          </Link>
          <button type="button" aria-label="Sign out" title="Sign out" data-testid="admin-logout" disabled={signingOut} onClick={logout}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2.5 text-sm text-[#F5DFDF] hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FADADD] disabled:opacity-50">
            <LogOut className="size-4" aria-hidden="true" /> <span className="hidden lg:inline">Sign out</span>
          </button>
        </div>
      </aside>

      <main className="mx-auto w-full min-w-0 max-w-7xl px-4 py-6 sm:px-7 sm:py-8 xl:px-10">
        <header className="mb-6 flex items-center gap-3 border-b border-[#EADCD9] pb-5 sm:mb-8">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-[#EFD9D8] bg-[#F8E9E8] text-wine"><Icon className="size-5" aria-hidden="true" /></span>
          <div className="min-w-0">
            <h1 className="font-serif text-4xl font-semibold leading-none text-[#2E1C1E] sm:text-5xl">{tabs[tab].label}</h1>
            {tab === "overview" && <p className="mt-1 break-words text-sm text-[#70575B]">Welcome back, {me.name}.</p>}
          </div>
        </header>

        {failed && <AdminState title={`Could not load ${tabs[tab].label.toLowerCase()}`}
          action={<button className="admin-secondary" onClick={() => { void Promise.all(queries.map((query) => query.refetch())); }}>Try again</button>} />}
        {!failed && isLoading && <AdminState loading title={`Loading ${tabs[tab].label.toLowerCase()}…`} />}
        {!failed && !isLoading && (
          <>
            {tab === "overview" && data && <Overview stats={data.stats} orders={data.orders} onSelect={selectOrder} onViewOrders={() => selectTab("orders")} />}
            {tab === "orders" && data && <AdminOrders orders={data.orders} onSelect={selectOrder} />}
            {tab === "products" && products.data && categories.data && <AdminProducts products={products.data} categories={categories.data} pending={mutation.isPending} run={run} />}
            {tab === "customers" && data && <AdminCustomers customers={data.customers} />}
            {tab === "messages" && data && <AdminMessages messages={data.messages} />}
            {tab === "faqs" && faqs.data && <AdminFaqs faqs={faqs.data} pending={mutation.isPending} run={run} />}
            {tab === "settings" && settings.data && <AdminSettings settings={settings.data} pending={mutation.isPending} run={run} />}
          </>
        )}
      </main>
      {detail && <OrderDetails key={detail.id} order={detail} pending={mutation.isPending} onSave={saveOrder} onClose={() => setSelectedOrder(null)} />}
    </div>
  );
}

function Overview({ stats, orders, onSelect, onViewOrders }: {
  stats: AdminStats; orders: Order[]; onSelect: (order: Order) => void; onViewOrders: () => void;
}) {
  const metrics = [
    { label: "Paid sales", value: adminMoney(stats.total_sales), icon: Wallet },
    { label: "Orders", value: stats.orders, icon: ShoppingBag },
    { label: "Customers", value: stats.customers, icon: Users },
    { label: "Products", value: stats.products, icon: Package },
    { label: "Low stock", value: stats.low_stock, icon: TriangleAlert },
  ];

  return (
    <div className="space-y-8">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {metrics.map(({ label, value, icon: MetricIcon }, index) => (
          <div key={label} className={`admin-card p-4 sm:p-5 ${index === 0 ? "col-span-2 bg-[#FAEEED] sm:col-span-1" : ""}`}>
            <dt className="flex items-center gap-2 text-xs font-semibold text-[#70575B]"><MetricIcon className="size-4 shrink-0 text-wine" aria-hidden="true" /> {label}</dt>
            <dd className="mt-2 break-words font-serif text-3xl font-semibold leading-none text-wine">{value}</dd>
          </div>
        ))}
      </dl>
      <section aria-labelledby="admin-recent-orders">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="admin-recent-orders" className="font-serif text-3xl font-semibold text-[#2E1C1E]">Recent orders</h2>
          <button type="button" className="admin-secondary" onClick={onViewOrders}>View all orders <ArrowRight className="size-4" aria-hidden="true" /></button>
        </div>
        {orders.length ? <OrderRows orders={orders.slice(0, 5)} onSelect={onSelect} /> : <AdminState title="No orders yet" description="New checkout orders will appear here." />}
      </section>
    </div>
  );
}
