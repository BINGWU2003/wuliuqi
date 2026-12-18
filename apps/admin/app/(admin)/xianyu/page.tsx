import { XianyuPage } from "@/components/xianyu-page";
import { mockEnabled } from "@wuliuqi/xianyu";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const { view } = await searchParams;
  const mock = mockEnabled();
  return (
    <>
      {mock && (
        <p className="mb-4 rounded-lg border bg-muted p-3 text-sm">
          本地模拟模式 · 闲鱼和 AI 属性提取均使用本机模拟，模拟店铺商品仅保存在当前服务进程中。
        </p>
      )}
      <XianyuPage
        mock={mock}
        initialView={
          view === "publications" || view === "local" ? view : "catalog"
        }
      />
    </>
  );
}
