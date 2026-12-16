import { useState, type FormEvent } from "react";
import { Package, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { admin } from "@/lib/api";
import type { Category, Faq, FaqInput, Product, ProductInput } from "@/lib/models";
import { AdminDialog, AdminState, adminMoney, type AdminAction } from "./AdminUI";
import { ProductImages, type ProductImage } from "./ProductImages";

type CatalogActions = { pending: boolean; run: AdminAction };
type ProductDraft = Omit<ProductInput, "price" | "stock" | "images"> & {
  id?: string;
  price: number | string;
  stock: number | string;
  originalStock?: number;
  images: ProductImage[];
  imagesChanged: boolean;
};
type FaqDraft = FaqInput & { id?: string };

export function AdminProducts({ products, categories, pending, run }: CatalogActions & {
  products: Product[];
  categories: Category[];
}) {
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<ProductDraft | null>(null);
  const [savePhase, setSavePhase] = useState<"uploading" | "saving" | null>(null);
  const [saveError, setSaveError] = useState("");
  const search = query.trim().toLowerCase();
  const results = products.filter((product) =>
    product.name.toLowerCase().includes(search) || product.category.toLowerCase().includes(search),
  );

  function edit(product: Product) {
    const { id, name, description, price, stock, category, featured, sold_out, images } = product;
    setSaveError("");
    setDraft({
      id, name, description, price, stock, originalStock: stock, category, featured, sold_out,
      images: (images ?? []).filter(Boolean).map((url) => ({ id: crypto.randomUUID(), url })),
      imagesChanged: false,
    });
  }

  function add() {
    setSaveError("");
    setDraft({
      name: "", description: "", price: "", stock: 10, category: categories[0]?.slug ?? "",
      featured: false, sold_out: false, images: [], imagesChanged: false,
    });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || pending || savePhase) return;
    const { id, originalStock, images, imagesChanged, price, stock, ...fields } = draft;
    const quantity = Number(stock);
    const payload: Partial<ProductInput> = {
      ...fields, name: fields.name.trim(), price: Number(price),
      ...(id && quantity === originalStock ? {} : { stock: quantity }),
    };
    setSaveError("");
    setSavePhase(images.some((image) => "file" in image) ? "uploading" : "saving");
    try {
      const saved = await run(async () => {
        try {
          if (!id || imagesChanged) {
            const urls: string[] = [];
            for (const image of images) {
              urls.push("url" in image ? image.url : await admin.uploadProductImage(image.file, image.id));
            }
            payload.images = urls;
          }
          setSavePhase("saving");
          await admin.saveProduct(payload, id);
        } catch (error) {
          setSaveError(error instanceof Error ? error.message : "Could not save the product.");
          throw error;
        }
      }, "Product saved");
      if (saved) setDraft(null);
    } finally {
      setSavePhase(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="admin-search flex-1 basis-48 sm:max-w-sm">
          <Search aria-hidden="true" /><input className="admin-field" type="search" aria-label="Search products" placeholder="Search products or categories" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <button className="admin-button" data-testid="add-product-btn" disabled={pending} onClick={add}><Plus className="size-4" /> New product</button>
      </div>
      {results.length === 0 ? <AdminState title={search ? "No matching products" : "No products yet"} /> : (
        <ul className="admin-card divide-y divide-[#F0E6E4]">
          {results.map((product) => (
            <li key={product.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 p-3 sm:p-4 lg:grid-cols-[auto_minmax(0,1fr)_7rem_8rem_auto]">
              <div className="row-span-2 grid h-14 w-12 place-items-center overflow-hidden rounded-lg bg-[#F7ECEB] text-[#91666A] lg:row-span-1">
                {product.images?.[0] ? <img src={product.images[0]} alt="" loading="lazy" className="size-full object-cover" /> : <Package className="size-4" />}
              </div>
              <div className="min-w-0">
                <p className="break-words text-sm font-bold text-[#2E1C1E]">{product.name}</p>
                <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs capitalize text-[#70575B]">
                  <span>{categories.find((category) => category.slug === product.category)?.name ?? product.category}</span>
                  {product.featured && <span className="font-semibold text-wine">Featured</span>}
                </div>
              </div>
              <div className="col-start-2 row-start-2 text-sm font-semibold lg:col-start-auto lg:row-start-auto">{adminMoney(product.price)}</div>
              <div className="col-start-3 row-start-2 justify-self-end lg:col-start-auto lg:row-start-auto lg:justify-self-start">
                <span className={`admin-chip ${product.sold_out || product.stock <= 3 ? "bg-[#FFF3D9] text-[#75480B]" : "bg-[#E6F3EB] text-[#235943]"}`}>
                  {product.sold_out || product.stock <= 0 ? "Sold out" : `${product.stock} in stock`}
                </span>
              </div>
              <div className="col-start-3 row-start-1 flex justify-end gap-1 lg:col-start-auto lg:row-start-auto">
                <button className="admin-icon" disabled={pending} aria-label={`Edit ${product.name}`} onClick={() => edit(product)}><Pencil className="size-4" /></button>
                <button className="admin-icon text-[#9D353E]" aria-label={`Delete ${product.name}`} disabled={pending}
                  onClick={() => { if (window.confirm(`Delete ${product.name}?`)) void run(() => admin.deleteProduct(product.id), "Product deleted"); }}><Trash2 className="size-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {draft && (
        <AdminDialog title={draft.id ? "Edit product" : "New product"} busy={!!savePhase} onClose={() => setDraft(null)}>
          <form className="space-y-5 p-5 sm:p-7" onSubmit={save}>
            <fieldset disabled={pending || !!savePhase} className="grid min-w-0 gap-4 sm:grid-cols-2">
              <label className="admin-label sm:col-span-2">Name<input required className="admin-field" data-testid="pf-name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
              <label className="admin-label">Price (R)<input required type="number" min="0" step="0.01" className="admin-field" data-testid="pf-price" value={draft.price} onChange={(event) => setDraft({ ...draft, price: event.target.value })} /></label>
              <label className="admin-label">Stock<input required type="number" min="0" step="1" className="admin-field" data-testid="pf-stock" value={draft.stock} onChange={(event) => setDraft({ ...draft, stock: event.target.value })} /></label>
              <label className="admin-label sm:col-span-2">Category
                <select required className="admin-field capitalize" value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })}>
                  {!categories.some((category) => category.slug === draft.category) && <option value={draft.category}>{draft.category || "Choose a category"}</option>}
                  {categories.map((category) => <option key={category.id} value={category.slug}>{category.name}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" className="size-4 accent-wine" checked={draft.featured} onChange={(event) => setDraft({ ...draft, featured: event.target.checked })} /> Featured</label>
              <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" className="size-4 accent-wine" checked={draft.sold_out} onChange={(event) => setDraft({ ...draft, sold_out: event.target.checked })} /> Sold out</label>
              <label className="admin-label sm:col-span-2">Description<textarea rows={3} className="admin-field" data-testid="pf-desc" value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
              <ProductImages images={draft.images} onChange={(images) => setDraft({ ...draft, images, imagesChanged: true })} />
            </fieldset>
            {saveError && <p role="alert" className="break-words rounded-lg bg-[#FBE9E7] p-3 text-sm text-[#8C3135]">{saveError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className="admin-secondary" disabled={!!savePhase} onClick={() => setDraft(null)}>Cancel</button>
              <button type="submit" className="admin-button" data-testid="pf-save" disabled={pending || !!savePhase}>
                {savePhase === "uploading" ? "Uploading photos…" : savePhase ? "Saving…" : "Save product"}
              </button>
            </div>
          </form>
        </AdminDialog>
      )}
    </div>
  );
}

export function AdminFaqs({ faqs, pending, run }: CatalogActions & { faqs: Faq[] }) {
  const [draft, setDraft] = useState<FaqDraft | null>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || pending) return;
    const { id, ...fields } = draft;
    const payload = { ...fields, question: fields.question.trim(), answer: fields.answer.trim() };
    if (await run(() => admin.saveFaq(payload, id), "FAQ saved")) setDraft(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end"><button className="admin-button" disabled={pending} onClick={() => setDraft({ question: "", answer: "", order: Math.max(-1, ...faqs.map((faq) => faq.order)) + 1 })}><Plus className="size-4" /> New FAQ</button></div>
      {!faqs.length && <AdminState title="No FAQs yet" />}
      <ul className="space-y-3">
        {faqs.map((faq) => (
          <li key={faq.id} className="admin-card flex items-start gap-3 p-4 sm:p-5">
            <div className="min-w-0 flex-1">
              <h2 className="break-words font-serif text-xl font-semibold text-wine">{faq.question}</h2>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#70575B]">{faq.answer}</p>
            </div>
            <div className="flex shrink-0 gap-1">
              <button className="admin-icon" disabled={pending} onClick={() => setDraft(faq)} aria-label={`Edit FAQ: ${faq.question}`}><Pencil className="size-4" /></button>
              <button className="admin-icon text-[#9D353E]" disabled={pending} aria-label={`Delete FAQ: ${faq.question}`}
                onClick={() => { if (window.confirm("Delete this FAQ?")) void run(() => admin.deleteFaq(faq.id), "FAQ deleted"); }}><Trash2 className="size-4" /></button>
            </div>
          </li>
        ))}
      </ul>
      {draft && (
        <AdminDialog title={draft.id ? "Edit FAQ" : "New FAQ"} onClose={() => setDraft(null)}>
          <form className="space-y-4 p-5 sm:p-7" onSubmit={save}>
            <label className="admin-label">Question<input required className="admin-field" value={draft.question} onChange={(event) => setDraft({ ...draft, question: event.target.value })} /></label>
            <label className="admin-label">Answer<textarea required rows={4} className="admin-field" value={draft.answer} onChange={(event) => setDraft({ ...draft, answer: event.target.value })} /></label>
            <label className="admin-label">Display order<input required type="number" step="1" className="admin-field" value={draft.order} onChange={(event) => setDraft({ ...draft, order: Number(event.target.value) })} /></label>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className="admin-secondary" onClick={() => setDraft(null)}>Cancel</button>
              <button type="submit" className="admin-button" disabled={pending}>{pending ? "Saving…" : "Save FAQ"}</button>
            </div>
          </form>
        </AdminDialog>
      )}
    </div>
  );
}
