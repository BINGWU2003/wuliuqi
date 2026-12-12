import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { ContactOptionsButton } from "@/components/contact-options-button";
import { Container } from "@/components/ui/container";
import { SHOP_CONFIG } from "@/lib/config";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-border/70 bg-background">
      <Container className="py-12 lg:py-16">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3 sm:col-span-2 lg:col-span-2">
            <Link
              className="inline-block text-lg font-semibold tracking-tight text-foreground"
              href="/"
            >
              {SHOP_CONFIG.siteName}
            </Link>
            <p className="max-w-md text-sm leading-6 text-muted-foreground">
              严选 CODM
              国际服与三国杀实拍账号，全部支持购前核验与闲鱼平台担保交易，交易过程清晰透明。
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="size-4 text-positive" />
                闲鱼担保交易
              </span>
              <span>微信号：{SHOP_CONFIG.wechatId}</span>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-medium text-foreground">账号专区</h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <Link
                  className="inline-flex min-h-9 items-center transition-colors hover:text-foreground sm:min-h-0"
                  href="/collections/all"
                >
                  全部在售账号
                </Link>
              </li>
              <li>
                <Link
                  className="inline-flex min-h-9 items-center transition-colors hover:text-foreground sm:min-h-0"
                  href="/collections/codm"
                >
                  CODM 国际服专区
                </Link>
              </li>
              <li>
                <Link
                  className="inline-flex min-h-9 items-center transition-colors hover:text-foreground sm:min-h-0"
                  href="/collections/sanguosha"
                >
                  三国杀专区
                </Link>
              </li>
              <li>
                <Link
                  className="inline-flex min-h-9 items-center transition-colors hover:text-foreground sm:min-h-0"
                  href="/search"
                >
                  全站账号搜索
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-medium text-foreground">服务与支持</h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <Link
                  className="inline-flex min-h-9 items-center transition-colors hover:text-foreground sm:min-h-0"
                  href="/recharge"
                >
                  CODM CP 充值计算
                </Link>
              </li>
              <li>
                <Link
                  className="inline-flex min-h-9 items-center transition-colors hover:text-foreground sm:min-h-0"
                  href="/guide"
                >
                  CODM 新手与下载指南
                </Link>
              </li>
              <li>
                <a
                  className="inline-flex min-h-9 items-center transition-colors hover:text-foreground sm:min-h-0"
                  href={SHOP_CONFIG.xianyuUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  前往闲鱼官方店铺
                </a>
              </li>
              <li>
                <ContactOptionsButton label="联系卖家咨询" variant="inline" />
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-border/60 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <p>
            {SHOP_CONFIG.siteName} ·
            未成年人禁止参与虚拟物品交易，数字商品不支持七天无理由退货。
          </p>
          <p className="font-mono">{SHOP_CONFIG.watermarkText}</p>
        </div>
      </Container>
    </footer>
  );
}
