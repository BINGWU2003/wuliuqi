import type { Metadata } from "next";
import Link from "next/link";
import { ContactOptionsButton } from "@/components/contact-options-button";
import { BreadcrumbSchema } from "@/components/schema/site-schema";
import { Container } from "@/components/ui/container";
import { Page } from "@/components/ui/page";
import { SHOP_CONFIG } from "@/lib/config";
import { SHOP_WECHAT_ID } from "@/lib/contact";

export const metadata: Metadata = {
  description:
    "CODM 国际服转盘保底 CP 一览、新号注册准备事项、安卓与苹果下载安装教程。",
  openGraph: {
    description:
      "CODM 国际服转盘保底 CP 一览、新号注册准备事项、安卓与苹果下载安装教程。",
    title: `CODM 新手指南 | ${SHOP_CONFIG.siteName}`,
    type: "website",
    url: "/guide",
  },
  title: "CODM 新手指南",
};

const WHEEL_CP_TABLE = [
  { cp: "220 CP", item: "普通通行证" },
  { cp: "520 CP", item: "高级版通行证" },
  { cp: "4,550 CP", item: "单副近战武器传说" },
  { cp: "4,950 CP", item: "传说转盘保底" },
  { cp: "5,810 CP", item: "神话枪皮转盘保底" },
  { cp: "5,810 CP", item: "传说角色转盘保底" },
  { cp: "7,220 CP", item: "神话角色转盘保底" },
  { cp: "6,300 CP", item: "神话枪皮升满级（仅升级）" },
  { cp: "约 12,000 CP", item: "神话角色升满级（仅升级）" },
] as const;

export default function GuidePage() {
  return (
    <Page>
      <BreadcrumbSchema
        items={[
          { name: SHOP_CONFIG.siteName, path: "/" },
          { name: "新手指南", path: "/guide" },
        ]}
      />
      <Container>
        <article className="mx-auto max-w-3xl space-y-10">
          <header className="space-y-2 border-b border-border/70 pb-6">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Guide &amp; FAQ
            </p>
            <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">
              CODM 新手指南
            </h1>
            <p className="text-sm leading-6 text-muted-foreground">
              汇总 CODM 国际服常见转盘保底 CP、注册准备清单与各平台下载方式。
            </p>
          </header>

          <section className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <h2 className="text-xl font-medium tracking-tight">
                转盘保底 CP 参考
              </h2>
              <Link
                className="inline-flex min-h-10 shrink-0 items-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
                href="/recharge"
              >
                去充值计算器估算
              </Link>
            </div>

            <div className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border/80">
              {WHEEL_CP_TABLE.map((row) => (
                <div
                  key={row.item}
                  className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
                >
                  <span className="text-foreground">{row.item}</span>
                  <span className="shrink-0 font-mono font-medium text-foreground">
                    {row.cp}
                  </span>
                </div>
              ))}
            </div>

            <p className="rounded-xl bg-muted/60 px-4 py-3 text-sm leading-6 text-foreground">
              需要代充或搭配首充双倍方案，可直接联系微信：
              <span className="font-mono font-medium">{SHOP_WECHAT_ID}</span>
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-medium tracking-tight">
              注册账号需要准备的信息
            </h2>
            <p className="text-sm leading-7 text-muted-foreground">
              为确保注册顺利进行，请提前准备好以下资料：
            </p>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-7 text-foreground/90">
              <li>
                注册需要的邮箱、密码、游戏昵称分开发给卖家；邮箱需未注册过国际服。
              </li>
              <li>密码不能使用连续数字或连续字母。</li>
              <li>昵称重复时通常会补充特殊字符以确保通过。</li>
            </ul>
            <ol className="list-decimal space-y-2 pl-5 text-sm leading-7 text-foreground/90">
              <li>进入登录页后点击「注册新账号」。</li>
              <li>按照提示填写手机号或邮箱并获取验证码。</li>
              <li>设置密码并完成基础资料后提交。</li>
              <li>完成注册后，即可使用新账号登录游戏。</li>
            </ol>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-medium tracking-tight">
              如何下载 CODM
            </h2>
            <ol className="list-decimal space-y-2 pl-5 text-sm leading-7 text-foreground/90">
              <li>
                安卓国际服：下载光环助手，搜索「使命召唤」，选择欧美服即为国际服（OPPO
                部分机型可能不兼容）。
              </li>
              <li>苹果国际服：需使用美区或日区 Apple ID 在 App Store 下载。</li>
              <li>
                安卓东南亚服：通过虫虫助手搜索，找到后缀标注「台服」的版本。
              </li>
              <li>苹果东南亚服：需使用港台区 Apple ID 下载。</li>
            </ol>
            <p className="rounded-xl bg-muted/60 px-4 py-3 text-sm leading-6 text-foreground">
              提示：若提示「所在地区暂未开放」，通常是未开启加速器或节点异常；账号登录时请点击第二个登录按钮。
            </p>
          </section>

          <section className="flex flex-col gap-4 border-t border-border/70 pt-8 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-medium tracking-tight">还有疑问？</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                微信号：<span className="font-mono">{SHOP_WECHAT_ID}</span> ·
                支持闲鱼担保沟通
              </p>
            </div>
            <ContactOptionsButton className="h-11 sm:w-auto sm:px-6" />
          </section>
        </article>
      </Container>
    </Page>
  );
}
