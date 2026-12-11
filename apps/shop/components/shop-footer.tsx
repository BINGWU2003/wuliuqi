"use client";

import { toast } from "@wuliuqi/ui/components/sonner";
import {
  Check,
  Copy,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { copyText } from "@/lib/clipboard";
import { SHOP_WECHAT_ID, SHOP_XIANYU_URL } from "@/lib/contact";
import { ShopLogo } from "@/components/shop-logo";

export function ShopFooter() {
  const [copied, setCopied] = useState(false);

  async function handleCopyWechat() {
    const ok = await copyText(SHOP_WECHAT_ID);
    if (ok) {
      setCopied(true);
      toast.success(`已复制官方微信号：${SHOP_WECHAT_ID}`);
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      toast.error("复制失败，请手动复制微信号");
    }
  }

  return (
    <footer className="mt-12 border-t border-border bg-header text-foreground">
      <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:py-12">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.45fr_1fr_1fr_1.15fr]">
          {/* Brand & TradeShield */}
          <div className="space-y-4">
            <Link className="inline-flex items-center" href="/">
              <ShopLogo showSubtitle size="lg" />
            </Link>

            <p className="max-w-xs text-xs leading-6 text-muted-foreground">
              专注 CODM 国际服与三国杀高配账号交易，全店实拍截图、公开编号标价，全程支持闲鱼平台担保交易与售前验号。
            </p>

            <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
              <ShieldCheck size={15} />
              <span>TradeShield · 闲鱼平台担保交易</span>
            </div>
          </div>

          {/* Game Markets */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-foreground">
              游戏账号市场
            </h3>
            <ul className="space-y-2 text-xs text-muted-foreground">
              <li>
                <Link
                  className="transition-colors hover:text-primary"
                  href="/codm-account-page"
                >
                  CODM 国际服账号
                </Link>
              </li>
              <li>
                <Link
                  className="transition-colors hover:text-primary"
                  href="/codm-account-page?mythic=5-9"
                >
                  CODM 5+ 神话精选号
                </Link>
              </li>
              <li>
                <Link
                  className="transition-colors hover:text-primary"
                  href="/sanguosha-account-page"
                >
                  三国杀账号市场
                </Link>
              </li>
              <li>
                <Link
                  className="transition-colors hover:text-primary"
                  href="/account-section"
                >
                  全部游戏大厅
                </Link>
              </li>
            </ul>
          </div>

          {/* Services & Guides */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-foreground">
              服务与指南
            </h3>
            <ul className="space-y-2 text-xs text-muted-foreground">
              <li>
                <Link
                  className="transition-colors hover:text-primary"
                  href="/recharge-section"
                >
                  CODM CP 充值计算器
                </Link>
              </li>
              <li>
                <Link
                  className="transition-colors hover:text-primary"
                  href="/guide"
                >
                  转盘 CP 消耗与下载指南
                </Link>
              </li>
              <li>
                <Link
                  className="transition-colors hover:text-primary"
                  href="/codm-account-page#market-faq"
                >
                  购号流程与常见问题 FAQ
                </Link>
              </li>
            </ul>
          </div>

          {/* Official Contact */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-foreground">
              官方渠道核验
            </h3>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-muted-foreground">
                    唯一官方微信号
                  </div>
                  <div className="truncate font-mono text-xs font-bold text-foreground">
                    {SHOP_WECHAT_ID}
                  </div>
                </div>
                <button
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-bold text-foreground transition-colors hover:border-primary/60 hover:text-primary"
                  type="button"
                  onClick={handleCopyWechat}
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  {copied ? "已复制" : "复制"}
                </button>
              </div>

              <a
                className="flex items-center justify-between rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-xs font-bold text-amber-800 transition-colors hover:bg-primary/20 dark:text-primary"
                href={SHOP_XIANYU_URL}
                rel="noreferrer"
                target="_blank"
              >
                <span>前往闲鱼官方店「567手游店」</span>
                <ExternalLink size={13} />
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Legal Bar */}
        <div className="mt-10 flex flex-col gap-2 border-t border-border/80 pt-5 text-[11px] leading-5 text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <div>© {new Date().getFullYear()} 五六七手游店 · 官方自营账号交易站</div>
          <div>
            未成年人禁止参与虚拟物品交易 · 数字化商品性质特殊，售出后不支持七天无理由退货
          </div>
        </div>
      </div>
    </footer>
  );
}
