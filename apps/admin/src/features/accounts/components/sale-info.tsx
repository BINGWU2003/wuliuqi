import { XIANYU_REMOTE_STATUS, type AdminAccount } from "@wuliuqi/types";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";

type SaleDetails = Pick<
  AdminAccount,
  | "saleId"
  | "saleSource"
  | "remoteStatus"
  | "review"
  | "protection"
  | "soldPrice"
  | "soldAt"
  | "profit"
>;

function pendingLabel(item: SaleDetails) {
  if (item.review === "history") return "历史待核实";
  if (item.review === "down") return "下架待判断";
  if (item.review === "stock") return "售罄待核实";
  return item.protection ? "暂停销售" : "未确认成交";
}

function channelLabel(source: SaleDetails["saleSource"]) {
  if (source === "xianyu") return "闲鱼成交";
  if (source === "wechat") return "微信成交";
  if (source === "other") return "其他渠道成交";
  return "已成交";
}

export function SaleInfo({
  item,
  onComplete,
}: {
  item: SaleDetails;
  onComplete: () => void;
}) {
  if (!item.saleId) {
    return (
      <span className="text-muted-foreground text-xs">
        {pendingLabel(item)}
      </span>
    );
  }
  return (
    <div className="space-y-0.5 text-xs">
      <div className="flex flex-wrap items-center gap-x-1.5">
        {item.soldPrice != null && (
          <span className="font-mono text-sm font-semibold tabular-nums">
            {formatPrice(item.soldPrice)}
          </span>
        )}
        {(item.soldPrice == null || !item.soldAt) && (
          <Button
            type="button"
            variant="link"
            className="text-destructive h-auto cursor-pointer p-0 text-xs underline underline-offset-2"
            onClick={onComplete}
          >
            {item.soldPrice == null ? "待补成交价" : "待补成交时间"}
          </Button>
        )}
        {item.remoteStatus === XIANYU_REMOTE_STATUS.listed && (
          <span className="text-destructive font-medium">仍在售</span>
        )}
      </div>
      <div className="text-muted-foreground text-[11px] tabular-nums">
        {channelLabel(item.saleSource)}
        {item.profit != null && ` · 毛利 ${formatPrice(item.profit)}`}
      </div>
    </div>
  );
}
