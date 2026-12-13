import type { RouteComponent } from "@tanstack/react-router";
import { createRootRoute, createRoute, createRouter, Link, Outlet } from "@tanstack/react-router";
import { Toaster } from "sonner";
import { CartProvider } from "@/context/CartContext";
import Layout from "@/components/layout/Layout";
import Home from "@/pages/Home";
import Shop from "@/pages/Shop";
import ProductDetail from "@/pages/ProductDetail";
import Cart from "@/pages/Cart";
import Checkout from "@/pages/Checkout";
import OrderSuccess from "@/pages/OrderSuccess";
import About from "@/pages/About";
import Contact from "@/pages/Contact";
import FAQ from "@/pages/FAQ";
import AdminLogin from "@/pages/AdminLogin";
import AdminDashboard from "@/pages/AdminDashboard";

function App() {
  return (
    <div className="App">
      <CartProvider>
        <Toaster position="top-center" richColors closeButton />
        <Outlet />
      </CartProvider>
    </div>
  );
}

const root = createRootRoute({
  component: App,
  notFoundComponent: () => (
    <div className="mx-auto max-w-3xl px-6 py-24 text-center">
      <h1 className="font-serif text-4xl text-wine">Page not found</h1>
      <Link to="/" className="mt-6 inline-block text-wine underline">Back to the store</Link>
    </div>
  ),
});

const store = createRoute({ getParentRoute: () => root, id: "_store", component: Layout });

function storePage<const Path extends string>(path: Path, component: RouteComponent) {
  return createRoute({ getParentRoute: () => store, path, component });
}

const shop = createRoute({
  getParentRoute: () => store,
  path: "/shop",
  component: Shop,
  validateSearch: (search: Record<string, unknown>): { category?: string; q?: string } => ({
    category: typeof search.category === "string" ? search.category : undefined,
    q: typeof search.q === "string" ? search.q : undefined,
  }),
});

const product = createRoute({
  getParentRoute: () => store,
  path: "/product/$slug",
  component: ProductDetail,
  remountDeps: ({ params }) => params.slug,
});

const routes = root.addChildren([
  store.addChildren([
    storePage("/", Home),
    shop,
    product,
    storePage("/cart", Cart),
    storePage("/checkout", Checkout),
    storePage("/order-success/$orderNumber", OrderSuccess),
    storePage("/about", About),
    storePage("/contact", Contact),
    storePage("/faq", FAQ),
  ]),
  createRoute({ getParentRoute: () => root, path: "/admin/login", component: AdminLogin }),
  createRoute({ getParentRoute: () => root, path: "/admin", component: AdminDashboard }),
]);

export const router = createRouter({ routeTree: routes, scrollRestoration: true });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
