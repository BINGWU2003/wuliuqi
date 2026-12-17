import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto my-auto w-full max-w-4xl px-6 py-20">
      <p className="mb-4 text-sm font-medium text-fd-muted-foreground">
        CODM 国际服 · 买家指南
      </p>
      <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
        选好账号，再安心交易
      </h1>
      <p className="my-6 text-lg text-fd-muted-foreground">
        从筛选皮肤到核对绑定信息，了解每一步该确认什么。
      </p>
      <Link
        className="inline-flex rounded-lg bg-fd-primary px-5 py-3 font-medium text-fd-primary-foreground"
        href="/docs"
      >
        阅读指南 →
      </Link>
      <div className="mt-12 grid gap-4 sm:grid-cols-2">
        {[
          ["start", "快速开始", "按预算和皮肤数量挑选账号"],
          ["faq", "常见问题", "了解库存、验号与交易安全"],
        ].map(([slug, title, description]) => (
          <Link
            key={slug}
            href={"/docs/" + slug}
            className="rounded-xl border bg-fd-card p-6 hover:bg-fd-accent"
          >
            <h2 className="font-semibold">{title} ↗</h2>
            <p className="mt-2 text-sm text-fd-muted-foreground">
              {description}
            </p>
          </Link>
        ))}
      </div>
    </main>
  );
}
