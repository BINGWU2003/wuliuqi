import { source } from "@/lib/source";
import { flexsearchFromSource } from "fumadocs-core/search/flexsearch";

export const dynamic = "force-static";
export const { staticGET: GET } = flexsearchFromSource(source);
