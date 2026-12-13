import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { CartItem, Product } from "@/lib/models";

interface Cart {
  items: CartItem[];
  add: (product: Product, quantity?: number) => void;
  remove: (id: string) => void;
  updateQty: (id: string, quantity: number) => void;
  clear: () => void;
  subtotal: number;
  count: number;
}

const CartContext = createContext<Cart | null>(null);

function storedCart(): CartItem[] {
  try {
    const items: unknown = JSON.parse(localStorage.getItem("jfh_cart") || "[]");
    if (!Array.isArray(items)) return [];
    return items.filter((item): item is CartItem => item && typeof item.product_id === "string"
      && typeof item.slug === "string" && typeof item.name === "string"
      && Number.isFinite(item.price) && Number.isSafeInteger(item.quantity) && item.quantity > 0);
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState(storedCart);

  useEffect(() => {
    try { localStorage.setItem("jfh_cart", JSON.stringify(items)); } catch { /* The bag is still available in memory. */ }
  }, [items]);

  function add(product: Product, quantity = 1) {
    setItems((previous) => {
      const existing = previous.find((item) => item.product_id === product.id);
      if (existing) {
        return previous.map((item) => item === existing ? { ...item, quantity: item.quantity + quantity } : item);
      }
      return [...previous, {
        product_id: product.id, slug: product.slug, name: product.name,
        price: product.price, image: product.images?.[0] || "", quantity,
      }];
    });
    toast.success("Added to your bag", { description: product.name });
  }

  function updateQty(id: string, quantity: number) {
    setItems((previous) => previous.map((item) => item.product_id === id ? { ...item, quantity: Math.max(1, quantity) } : item));
  }

  const remove = (id: string) => setItems((previous) => previous.filter((item) => item.product_id !== id));
  const clear = () => setItems([]);
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const count = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <CartContext.Provider value={{ items, add, remove, updateQty, clear, subtotal, count }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const cart = useContext(CartContext);
  if (!cart) throw new Error("useCart requires CartProvider");
  return cart;
}
