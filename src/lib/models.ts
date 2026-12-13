export interface ProductInput {
  name: string;
  description: string;
  price: number;
  category: string;
  images: string[];
  stock: number;
  featured: boolean;
  sold_out: boolean;
}

export interface Product extends ProductInput {
  id: string;
  slug: string;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  image_url: string;
  description: string;
  starting_price: number;
  order: number;
}

export interface FaqInput {
  question: string;
  answer: string;
  order: number;
}

export interface Faq extends FaqInput {
  id: string;
}

export interface Settings {
  delivery_fee: number;
  min_order: number;
  whatsapp_number: string;
  instagram_handle: string;
  tiktok_handle: string;
  announcement: string;
  about_headline: string;
  about_text: string;
  delivery_info: string;
  returns_info: string;
  care_info: string;
}

export interface OrderItem {
  product_id: string;
  name: string;
  price: number;
  quantity: number;
  image: string;
}

export interface CartItem extends OrderItem {
  slug: string;
}

export interface OrderDetails {
  customer_name: string;
  email: string;
  phone: string;
  address: string;
  suburb: string;
  city: string;
  notes: string;
  payment_method: string;
}

export interface CheckoutInput extends OrderDetails {
  request_id: string;
  items: Pick<OrderItem, "product_id" | "quantity">[];
}

export interface Order extends OrderDetails {
  id: string;
  order_number: string;
  items: OrderItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  payment_status: string;
  order_status: string;
  created_at: string;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  order_count: number;
  last_order_at?: string;
}

export interface ContactInput {
  name: string;
  email: string;
  phone: string;
  message: string;
}

export interface ContactMessage extends ContactInput {
  id: string;
  created_at: string;
}

export interface AdminStats {
  total_sales: number;
  orders: number;
  customers: number;
  products: number;
  low_stock: number;
}
