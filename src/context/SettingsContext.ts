import { useQuery } from "@tanstack/react-query";
import { catalog, defaults } from "@/lib/api";

export function useSettings() {
  return useQuery(catalog.settings).data ?? defaults;
}
