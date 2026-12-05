import {
  AlertTriangle,
  BookOpen,
  Calculator,
  Download,
  Hash,
  Info,
  MessageSquare,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { ContactOptionsButton } from "@/components/contact-options-button";
import {
  ScrapsBadge,
  scrapsButtonClassName,
  ScrapsCallout,
} from "@/components/scraps-ui";
import { SHOP_WECHAT_ID } from "@/lib/contact";

const tocItems = [
  { href: "#cp-reference", label: "转盘 CP 速查" },
  { href: "#register", label: "注册账号准备" },
  { href: "#download", label: "下载与加速器" },
  { href: "#contact", label: "联系卖家" },
] as const;

const cpReferenceRows = [
  { category: "通行证", item: "普通通行证", cp: "220 CP" },
  { category: "通行证", item: "高级版通行证", cp: "520 CP" },
  { category: "转盘", item: "单副近战武器传说", cp: "4,550 CP" },
  { category: "转盘", item: "传说转盘", cp: "4,950 CP" },
  { category: "转盘", item: "神话枪皮保底", cp: "5,810 CP" },
  { category: "转盘", item: "传说角色转盘保底", cp: "5,810 CP" },
  { category: "转盘", item: "神话角色转盘", cp: "7,220 CP" },
  { category: "升级", item: "神话枪皮只升满级", cp: "6,300 CP" },
  { category: "升级", item: "神话角色只升满级", cp: "约 12,000 CP" },
] as const;

export default function GuidePage() {
  return (
    <main className="flex flex-col gap-4">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <BookOpen className="text-primary" size={13} />
            DOCUMENTATION · CODM
          </div>
          <h1 className="mt-0.5 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            CODM 购买与使用指南
          </h1>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            常用转盘 CP 消耗标准、新号注册准备事项以及各地区客户端下载指引。
          </p>
        </div>

        <Link
          className={scrapsButtonClassName({
            size: "sm",
            variant: "primary",
          })}
          href="/recharge-section"
        >
          <Calculator size={14} />
          打开充值计算器
        </Link>
      </div>

      {/* Mobile Quick Anchor Nav */}
      <nav
        aria-label="指南目录"
        className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden"
      >
        {tocItems.map((item) => (
          <a
            className="scraps-chonk-secondary shrink-0 rounded-md px-2.5 py-1 text-xs font-medium"
            href={item.href}
            key={item.href}
          >
            {item.label}
          </a>
        ))}
      </nav>

      {/* Docs 2-Column Layout */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
        <div className="min-w-0 space-y-4">
          {/* Section 1: CP Reference Table */}
          <section
            className="scraps-panel scroll-mt-16 overflow-hidden rounded-md"
            id="cp-reference"
          >
            <div className="flex items-center justify-between border-b border-border bg-secondary/40 px-4 py-2.5">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                <Hash className="text-primary" size={14} />
                转盘 CP 速查表
              </h2>
              <ScrapsBadge mono tone="accent">
                {cpReferenceRows.length} 项标准
              </ScrapsBadge>
            </div>

            <div className="divide-y divide-border">
              <div className="grid grid-cols-[68px_1fr_auto] gap-3 bg-background/60 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <span>分类</span>
                <span>项目</span>
                <span className="text-right">所需 CP</span>
              </div>
              {cpReferenceRows.map((row) => (
                <div
                  className="grid grid-cols-[68px_1fr_auto] items-center gap-3 px-4 py-2.5 text-xs transition-colors hover:bg-accent/50 sm:text-sm"
                  key={row.item}
                >
                  <div>
                    <ScrapsBadge
                      tone={
                        row.category === "转盘"
                          ? "accent"
                          : row.category === "升级"
                            ? "promotion"
                            : "neutral"
                      }
                    >
                      {row.category}
                    </ScrapsBadge>
                  </div>
                  <div className="font-medium text-foreground">{row.item}</div>
                  <div className="text-right font-mono font-semibold text-price tabular-nums">
                    {row.cp}
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-border p-4">
              <ScrapsCallout icon={<Info size={13} />} title="代充提示" tone="info">
                需要充值可以联系官方微信号：
                <code className="mx-1 rounded-[4px] border border-border bg-surface px-1.5 py-0.5 font-mono text-xs font-semibold text-foreground">
                  {SHOP_WECHAT_ID}
                </code>
                ，也可先用{" "}
                <Link
                  className="font-semibold text-accent-content underline underline-offset-4"
                  href="/recharge-section"
                >
                  充值计算器
                </Link>{" "}
                估算最优套餐组合。
              </ScrapsCallout>
            </div>
          </section>

          {/* Section 2: Registration */}
          <section
            className="scraps-panel scroll-mt-16 overflow-hidden rounded-md"
            id="register"
          >
            <div className="flex items-center justify-between border-b border-border bg-secondary/40 px-4 py-2.5">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                <UserPlus className="text-primary" size={14} />
                注册账号需要准备的信息
              </h2>
              <span className="font-mono text-[11px] text-muted-foreground">
                SETUP
              </span>
            </div>

            <div className="space-y-4 p-4 text-sm">
              <p className="text-xs leading-6 text-muted-foreground sm:text-sm">
                为确保注册顺利进行，请提前准备以下信息：
              </p>

              <div className="rounded-[5px] border border-border bg-background/70 p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  准备清单
                </div>
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-6 text-foreground/90 sm:text-sm">
                  <li>
                    注册需要的邮箱、密码、游戏昵称分开发我；邮箱不能注册过国际服。
                  </li>
                  <li>密码不能为连续数字或者连续字母。</li>
                  <li>昵称重复时一般会加一些特殊字符。</li>
                </ul>
              </div>

              <div className="rounded-[5px] border border-border bg-background/70 p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  注册流程
                </div>
                <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs leading-6 text-foreground/90 sm:text-sm">
                  <li>进入登录页后点击「注册新账号」。</li>
                  <li>按照提示填写手机号或邮箱并获取验证码。</li>
                  <li>设置密码，完善实名资料后提交。</li>
                  <li>完成注册后，可立即使用新账号登录。</li>
                </ol>
              </div>
            </div>
          </section>

          {/* Section 3: Download */}
          <section
            className="scraps-panel scroll-mt-16 overflow-hidden rounded-md"
            id="download"
          >
            <div className="flex items-center justify-between border-b border-border bg-secondary/40 px-4 py-2.5">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                <Download className="text-primary" size={14} />
                如何下载 CODM
              </h2>
              <span className="font-mono text-[11px] text-muted-foreground">
                CLIENTS
              </span>
            </div>

            <div className="space-y-4 p-4">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <DownloadTile
                  badge="Android · 国际服"
                  content="下载光环助手，搜索「使命召唤」，找到欧美服即为国际服（注：OPPO 机型不兼容）。"
                />
                <DownloadTile
                  badge="iOS · 国际服"
                  content="需要切换美区或日区 Apple ID 后在 App Store 搜索下载。"
                />
                <DownloadTile
                  badge="Android · 东南亚服"
                  content="下载虫虫助手，找到后缀带有「台服」字样的版本安装。"
                />
                <DownloadTile
                  badge="iOS · 东南亚服"
                  content="需要切换港台地区 Apple ID 后在 App Store 下载。"
                />
              </div>

              <ScrapsCallout
                icon={<AlertTriangle size={13} />}
                title="登录与网络排查"
                tone="warning"
              >
                若提示所在地区暂未开放，通常是未使用加速器或加速器节点异常；使用账号登录时请点击界面中的
                <strong className="mx-1 font-semibold text-foreground">
                  第二个按钮
                </strong>
                。
              </ScrapsCallout>
            </div>
          </section>

          {/* Section 4: Contact */}
          <section
            className="scraps-panel scroll-mt-16 overflow-hidden rounded-md"
            id="contact"
          >
            <div className="flex items-center justify-between border-b border-border bg-secondary/40 px-4 py-2.5">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                <MessageSquare className="text-primary" size={14} />
                联系我
              </h2>
              <code className="rounded-[4px] border border-border bg-surface px-2 py-0.5 font-mono text-xs text-foreground">
                {SHOP_WECHAT_ID}
              </code>
            </div>

            <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs leading-6 text-muted-foreground sm:text-sm">
                账号核验、代充咨询或下载问题，均可通过微信或闲鱼店铺联系。
              </div>
              <ContactOptionsButton className="sm:w-44" />
            </div>
          </section>
        </div>

        {/* Sticky Desktop TOC */}
        <aside className="hidden lg:block">
          <div className="scraps-panel sticky top-16 space-y-2 rounded-md p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              本页目录
            </div>
            <nav aria-label="本页目录" className="space-y-1">
              {tocItems.map((item) => (
                <a
                  className="block rounded-[5px] px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  href={item.href}
                  key={item.href}
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>
        </aside>
      </div>
    </main>
  );
}

function DownloadTile({ badge, content }: { badge: string; content: string }) {
  return (
    <div className="rounded-[5px] border border-border bg-background/70 p-3">
      <ScrapsBadge tone="neutral">{badge}</ScrapsBadge>
      <p className="mt-2 text-xs leading-6 text-foreground/90">{content}</p>
    </div>
  );
}
