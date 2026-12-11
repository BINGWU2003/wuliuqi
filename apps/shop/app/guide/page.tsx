import { GameMarketHeader } from "@/components/game-market-header";
import { ContactOptionsButton } from "@/components/contact-options-button";
import { SHOP_WECHAT_ID } from "@/lib/contact";
import { GAME_KEY } from "@wuliuqi/types";
import { Card, CardContent } from "@wuliuqi/ui/components/card";
import { Coins, Download, ShieldCheck, UserPlus } from "lucide-react";

export default function GuidePage() {
  return (
    <div className="flex flex-col">
      <GameMarketHeader activeTab="guide" gameKey={GAME_KEY.codm} />

      <main className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-7">
        <Card className="mx-auto w-full max-w-4xl rounded-2xl border-border bg-card shadow-xs">
          <CardContent className="space-y-7 p-5 sm:p-7">
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-base font-extrabold sm:text-lg">
                <Coins className="text-primary" size={18} />
                转盘 CP 消耗参考
              </h2>
              <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-7 text-foreground/90">
                <li>通行证：220 CP</li>
                <li>高级版通行证：520 CP</li>
                <li>单副近战武器传说：4550 CP</li>
                <li>神话枪皮保底：5810 CP</li>
                <li>传说角色转盘保底：5810 CP</li>
                <li>神话角色转盘：7220 CP</li>
                <li>传说转盘：4950 CP</li>
                <li>神话枪皮只升满级：6300 CP</li>
                <li>神话角色只升满级：12000 CP 左右</li>
              </ol>
              <p className="rounded-xl border border-primary/35 bg-primary/10 px-4 py-3 text-sm font-semibold leading-6 text-foreground">
                需要充值 CP 可以联系微信：
                <span className="font-mono font-extrabold text-primary">
                  {SHOP_WECHAT_ID}
                </span>
              </p>
            </section>

            <section className="space-y-3 border-t border-border/80 pt-6">
              <h2 className="flex items-center gap-2 text-base font-extrabold sm:text-lg">
                <UserPlus className="text-primary" size={18} />
                注册账号需要准备的信息
              </h2>
              <p className="text-sm leading-7 text-muted-foreground">
                为确保注册顺利进行，请准备以下信息：
              </p>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-7 text-foreground/90">
                <li>
                  注册需要的邮箱、密码、游戏昵称分开发我；邮箱不能注册过国际服。
                </li>
                <li>密码不能连续数字或者字母。</li>
                <li>昵称重复时一般会加一些特殊字符。</li>
              </ul>
              <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-7 text-foreground/90">
                <li>进入登录页后点击「注册新账号」。</li>
                <li>按照提示填写手机号或邮箱并获取验证码。</li>
                <li>设置密码，完善实名资料后提交。</li>
                <li>完成注册后，可立即使用新账号登录。</li>
              </ol>
            </section>

            <section className="space-y-3 border-t border-border/80 pt-6">
              <h2 className="flex items-center gap-2 text-base font-extrabold sm:text-lg">
                <Download className="text-primary" size={18} />
                如何下载 CODM
              </h2>
              <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-7 text-foreground/90">
                <li>
                  安卓：下个光环助手，搜使命召唤，找到欧美服就是国际服，OPPO
                  不兼容。
                </li>
                <li>国际服苹果：需要美区或者日区 Apple ID。</li>
                <li>东南亚：虫虫助手，安卓找到后缀有「台服」的版本。</li>
                <li>东南亚苹果：港台 Apple ID。</li>
              </ol>
              <p className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm font-medium leading-6 text-foreground/90">
                若所在地区暂未开放，通常是未使用加速器或加速器网络出错；账号登录点击第二个按钮。
              </p>
            </section>

            <section className="flex flex-col gap-3 border-t border-border/80 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-base font-extrabold">
                  <ShieldCheck
                    className="text-emerald-600 dark:text-emerald-400"
                    size={18}
                  />
                  联系官方客服
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  官方微信号：
                  <span className="font-mono font-bold text-foreground">
                    {SHOP_WECHAT_ID}
                  </span>
                </p>
              </div>
              <ContactOptionsButton className="sm:w-auto sm:px-6" />
            </section>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
