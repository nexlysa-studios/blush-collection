import { useEffect, useId, useState, type ChangeEvent } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Trash2 } from "lucide-react";
import { productImageAccept, productImageExtension, productImageMaxBytes } from "@/lib/productImages";

export type ProductImage = { id: string } & ({ url: string } | { file: File });

function ImagePreview({ image }: { image: ProductImage }) {
  const [preview, setPreview] = useState("");
  const file = "file" in image ? image.file : undefined;
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const src = "url" in image ? image.url : preview;
  return src && <img src={src} alt="" className="size-full object-cover" />;
}

export function ProductImages({ images, onChange }: {
  images: ProductImage[];
  onChange: (images: ProductImage[]) => void;
}) {
  const hint = useId();
  const [invalidFiles, setInvalidFiles] = useState<string[]>([]);

  function chooseFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    const selected: ProductImage[] = [];
    const invalid: string[] = [];
    for (const file of files) {
      if (!productImageExtension(file) || file.size === 0 || file.size > productImageMaxBytes) {
        invalid.push(file.name);
      } else {
        selected.push({ id: crypto.randomUUID(), file });
      }
    }
    setInvalidFiles(invalid);
    if (selected.length) onChange([...images, ...selected]);
  }

  function move(from: number, to: number) {
    const next = [...images];
    [next[from], next[to]] = [next[to], next[from]];
    onChange(next);
  }

  return (
    <section className="space-y-3 sm:col-span-2" aria-label="Product photos">
      <div className="rounded-xl border border-dashed border-[#DCC5C3] bg-[#FCF7F6] p-4">
        <label className="inline-block">
          <input type="file" multiple accept={productImageAccept} className="peer sr-only" data-testid="pf-images"
            aria-describedby={hint} onChange={chooseFiles} />
          <span className="admin-secondary cursor-pointer peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-wine peer-disabled:cursor-not-allowed peer-disabled:opacity-50">
            <ImagePlus className="size-4" aria-hidden="true" /> Upload photos
          </span>
        </label>
        <p id={hint} className="mt-2 text-xs leading-relaxed text-[#70575B]">JPG, PNG, WebP or AVIF, up to 6 MB each. The first photo is the cover.</p>
        {invalidFiles.length > 0 && (
          <p role="alert" className="mt-2 break-words text-sm text-[#8C3135]">Check the file type or size for {invalidFiles.join(", ")}.</p>
        )}
      </div>
      {images.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Selected product photos">
          {images.map((image, index) => (
            <li key={image.id} className="overflow-hidden rounded-lg border border-[#EADCD9] bg-white">
              <div className="relative aspect-square bg-[#F7ECEB]">
                <ImagePreview image={image} />
                {index === 0 && <span className="absolute left-1.5 top-1.5 rounded bg-wine px-1.5 py-0.5 text-xs font-semibold text-white">Cover</span>}
              </div>
              <div className="flex justify-between px-1 py-1">
                <button type="button" className="admin-icon" aria-label={`Move photo ${index + 1} earlier`} disabled={index === 0} onClick={() => move(index, index - 1)}>
                  <ArrowLeft className="size-4" aria-hidden="true" />
                </button>
                <button type="button" className="admin-icon" aria-label={`Move photo ${index + 1} later`} disabled={index === images.length - 1} onClick={() => move(index, index + 1)}>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </button>
                <button type="button" className="admin-icon text-[#9D353E]" aria-label={`Remove photo ${index + 1}`} onClick={() => onChange(images.filter((entry) => entry.id !== image.id))}>
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
