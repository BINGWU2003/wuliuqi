import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { STUDIO_NAV_GROUPS } from "@/components/studio-nav";
import { StudioPageHeader } from "@/components/studio-primitives";

export default function SystemPage() {
  return (
    <div className="space-y-6">
      <StudioPageHeader
        description="快速访问所有核心运营、数据分析与基础配置模块（也可随时按 ⌘K 唤起命令面板跳转）"
        title="系统总览"
      />

      <div className="space-y-5">
        {STUDIO_NAV_GROUPS.map((group) => (
          <section className="space-y-2.5" key={group.id}>
            <h2 className="text-xs font-medium tracking-wide text-muted-foreground">
              {group.label}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {group.items.map((item) => {
                const Icon = item.icon;

                return (
                  <Link
                    className="group flex items-center gap-3.5 rounded-md border border-border bg-card p-3.5 transition-colors outline-none hover:border-brand-border hover:bg-surface-hover/50 focus-visible:ring-2 focus-visible:ring-ring"
                    href={item.href}
                    key={item.href}
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-md border border-border bg-surface-subtle text-muted-foreground transition-colors group-hover:border-brand-border group-hover:text-brand-accent">
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-foreground">
                        {item.label}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-muted-foreground">
                        {item.description}
                      </p>
                    </div>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground/70 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
