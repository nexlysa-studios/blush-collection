import { createClient } from "@supabase/supabase-js";
import { queryOptions } from "@tanstack/react-query";
import demo from "@/data/demoData.json";
import { productImageExtension, productImageMaxBytes } from "@/lib/productImages";
import type {
  AdminStats, Category, CheckoutInput, ContactInput, ContactMessage, Customer,
  Faq, FaqInput, Order, Product, ProductInput, Settings,
} from "@/lib/models";

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
const supabase = url && key ? createClient(url, key) : null;

function database() {
  if (!supabase) throw new Error("The store is offline. Please check back shortly or contact us on WhatsApp.");
  return supabase;
}

function unwrap<T>({ data, error }: { data: unknown; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

type CatalogTable = "products" | "categories" | "faqs";

async function catalogRows<T>(table: CatalogTable, columns: string, sort: string, ascending = true): Promise<T[]> {
  if (!supabase) return demo[table] as T[];
  return unwrap<T[]>(await supabase.from(table).select(columns).order(sort, { ascending }).order("id").limit(500));
}

const productColumns = "id, slug, name, description, price, category, images, stock, featured, sold_out, created_at, updated_at";
const settingsColumns = "delivery_fee, min_order, whatsapp_number, instagram_handle, tiktok_handle, announcement, about_headline, about_text, delivery_info, returns_info, care_info";

export const defaults: Settings = {
  delivery_fee: 50,
  min_order: 100,
  whatsapp_number: "27614045481",
  instagram_handle: "julesforher_",
  tiktok_handle: "julesforher_",
  announcement: "Cape Town deliveries available  •  Minimum order R100",
  about_headline: "Made For Her, Chosen By Her.",
  about_text: "",
  delivery_info: "",
  returns_info: "",
  care_info: "",
};

export const catalog = {
  products: queryOptions({
    queryKey: ["catalog", "products"],
    queryFn: () => catalogRows<Product>("products", productColumns, "created_at", false),
  }),
  categories: queryOptions({
    queryKey: ["catalog", "categories"],
    queryFn: () => catalogRows<Category>("categories", "id, slug, name, starting_price, image_url, description, order:display_order", "display_order"),
  }),
  faqs: queryOptions({
    queryKey: ["catalog", "faqs"],
    queryFn: () => catalogRows<Faq>("faqs", "id, question, answer, order:display_order", "display_order"),
  }),
  settings: queryOptions({
    queryKey: ["catalog", "settings"],
    queryFn: async () => {
      if (!supabase) return { ...defaults, ...demo.settings };
      const settings = unwrap<Partial<Settings> | null>(
        await supabase.from("settings").select(settingsColumns).eq("key", "site").maybeSingle(),
      );
      return { ...defaults, ...settings };
    },
  }),
  product: (slug: string) => queryOptions({
    queryKey: ["catalog", "product", slug],
    queryFn: async () => {
      if (!supabase) return demo.products.find((product) => product.slug === slug) ?? null;
      return unwrap<Product | null>(await supabase.from("products").select(productColumns).eq("slug", slug).maybeSingle());
    },
  }),
};

export const receiptKey = (orderNumber: string) => ["receipt", orderNumber] as const;
const receiptStorageKey = (orderNumber: string) => `jfh_receipt_${orderNumber}`;

export async function createOrder(input: CheckoutInput) {
  const order = unwrap<Order>(await database().rpc("jules_place_order", { payload: input }));
  try { sessionStorage.setItem(receiptStorageKey(order.order_number), input.request_id); } catch { /* The current page can still display the confirmation. */ }
  return order;
}

export async function getReceipt(orderNumber: string) {
  let token: string | null = null;
  try { token = sessionStorage.getItem(receiptStorageKey(orderNumber)); } catch { return null; }
  if (!token || !supabase) return null;
  return unwrap<Order | null>(await supabase.rpc("jules_order_receipt", { order_number: orderNumber, receipt_token: token }));
}

export async function sendContact(input: ContactInput) {
  unwrap(await database().rpc("jules_submit_contact", { payload: input }));
}

export interface AdminProfile {
  id: string;
  name: string;
}

export async function getAdmin() {
  if (!supabase) return null;
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  return unwrap<AdminProfile | null>(await supabase.rpc("jules_admin_profile"));
}

export async function signIn(email: string, password: string) {
  const client = database();
  const { error } = await client.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error) throw new Error(error.message);
  const profile = await getAdmin();
  if (profile) return profile;
  await client.auth.signOut({ scope: "local" });
  throw new Error("This account does not have boutique admin access.");
}

export async function signOut() {
  const { error } = await database().auth.signOut({ scope: "local" });
  if (error) throw new Error(error.message);
}

export interface AdminDashboardData {
  stats: AdminStats;
  orders: Order[];
  customers: Customer[];
  messages: ContactMessage[];
}

export async function getDashboard() {
  return unwrap<AdminDashboardData>(await database().rpc("jules_admin_dashboard"));
}

type OrderUpdate = Partial<Pick<Order, "payment_status" | "order_status">>;

async function saveAdmin(table: string, id: string | undefined, payload: object) {
  return unwrap(await database().rpc("jules_admin_save", { collection: table, record_id: id ?? null, payload }));
}

async function deleteAdmin(table: string, id: string) {
  unwrap(await database().rpc("jules_admin_delete", { collection: table, record_id: id }));
}

async function uploadProductImage(file: File, imageId: string) {
  const extension = productImageExtension(file);
  if (!extension || file.size === 0 || file.size > productImageMaxBytes) {
    throw new Error(`“${file.name}” must be a JPG, PNG, WebP or AVIF photo up to 6 MB.`);
  }
  const bucket = database().storage.from("product-images");
  const path = `${imageId}.${extension}`;
  const { error } = await bucket.upload(path, file, {
    cacheControl: "31536000",
    contentType: file.type,
    upsert: false,
  });
  // Each draft photo keeps the same object name when retrying a save.
  if (error && error.status !== 409 && error.statusCode !== "409" && error.statusCode !== "Duplicate") {
    throw new Error(`Could not upload “${file.name}”. ${error.message}`);
  }
  return bucket.getPublicUrl(path).data.publicUrl;
}

export const admin = {
  uploadProductImage,
  saveProduct: (payload: Partial<ProductInput>, id?: string) => saveAdmin("products", id, payload),
  deleteProduct: (id: string) => deleteAdmin("products", id),
  saveFaq: (payload: FaqInput, id?: string) => saveAdmin("faqs", id, payload),
  deleteFaq: (id: string) => deleteAdmin("faqs", id),
  updateOrder: (id: string, payload: OrderUpdate) => saveAdmin("orders", id, payload),
  saveSettings: (payload: Partial<Settings>) => saveAdmin("settings", undefined, payload),
};

export function waLink(number: string, message: string) {
  return `https://wa.me/${number.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
}

export function formatZAR(amount: number) {
  return `R${Number(amount || 0).toFixed(0)}`;
}
