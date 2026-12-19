import { Suspense } from "react";
import { TemplatesView } from "@/features/xianyu/components/templates-view";
export const metadata = { title: "商品模板" };
export default function TemplatesPage() {
  return (
    <Suspense>
      <TemplatesView />
    </Suspense>
  );
}
