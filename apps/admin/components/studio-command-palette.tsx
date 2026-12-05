"use client";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@wuliuqi/ui/components/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@wuliuqi/ui/components/dialog";
import {
  Gamepad2,
  Laptop,
  LogOut,
  MailPlus,
  Moon,
  PanelLeft,
  Sun,
  Swords,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  STUDIO_NAV_GROUPS,
  STUDIO_SYSTEM_NAV_ITEM,
} from "@/components/studio-nav";
import { updateAdminThemePreference } from "@/components/studio-theme-switcher";

type StudioCommandPaletteProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToggleSidebar: () => void;
  onLogout: () => void;
};

export function StudioCommandPalette({
  open,
  onOpenChange,
  onToggleSidebar,
  onLogout,
}: StudioCommandPaletteProps) {
  const router = useRouter();

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.isComposing) {
        return;
      }

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!open);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onOpenChange]);

  function runCommand(action: () => void) {
    onOpenChange(false);
    action();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden border-border bg-popover p-0 shadow-2xl sm:max-w-[560px]">
        <DialogTitle className="sr-only">全局命令面板</DialogTitle>
        <DialogDescription className="sr-only">
          快速跳转到任意管理模块或执行快捷操作
        </DialogDescription>
        <Command className="bg-popover">
          <CommandInput
            className="h-11 text-sm"
            placeholder="搜索页面模块或快捷命令..."
          />
          <CommandList className="studio-scrollbar max-h-[360px] p-1">
            <CommandEmpty className="py-10 text-center text-xs text-muted-foreground">
              未找到匹配的模块或命令
            </CommandEmpty>

            <CommandGroup heading="快捷新建">
              <CommandItem
                keywords={["new", "create", "codm", "新建", "账号"]}
                onSelect={() => runCommand(() => router.push("/accounts/codm/new"))}
              >
                <Gamepad2 className="mr-2.5 size-4 text-brand-accent" />
                <span className="flex-1 text-xs font-medium">新建 CODM 账号</span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  /accounts/codm/new
                </span>
              </CommandItem>
              <CommandItem
                keywords={["new", "create", "sanguosha", "新建", "三国杀", "账号"]}
                onSelect={() =>
                  runCommand(() => router.push("/accounts/sanguosha/new"))
                }
              >
                <Swords className="mr-2.5 size-4 text-brand-accent" />
                <span className="flex-1 text-xs font-medium">新建三国杀账号</span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  /accounts/sanguosha/new
                </span>
              </CommandItem>
              <CommandItem
                keywords={["new", "create", "email", "新建", "邮箱"]}
                onSelect={() => runCommand(() => router.push("/emails/new"))}
              >
                <MailPlus className="mr-2.5 size-4 text-brand-accent" />
                <span className="flex-1 text-xs font-medium">新建邮箱</span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  /emails/new
                </span>
              </CommandItem>
            </CommandGroup>

            {STUDIO_NAV_GROUPS.map((group) => (
              <CommandGroup heading={group.label} key={group.id}>
                {group.items.map((item) => {
                  const Icon = item.icon;

                  return (
                    <CommandItem
                      key={item.href}
                      keywords={item.keywords}
                      onSelect={() => runCommand(() => router.push(item.href))}
                    >
                      <Icon className="mr-2.5 size-4 text-muted-foreground" />
                      <span className="flex-1 text-xs font-medium">
                        {item.label}
                      </span>
                      <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
                        {item.href}
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ))}

            <CommandGroup heading="工作台与主题">
              <CommandItem
                keywords={STUDIO_SYSTEM_NAV_ITEM.keywords}
                onSelect={() =>
                  runCommand(() => router.push(STUDIO_SYSTEM_NAV_ITEM.href))
                }
              >
                <STUDIO_SYSTEM_NAV_ITEM.icon className="mr-2.5 size-4 text-muted-foreground" />
                <span className="flex-1 text-xs font-medium">
                  {STUDIO_SYSTEM_NAV_ITEM.label}
                </span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  /system
                </span>
              </CommandItem>
              <CommandItem
                keywords={["sidebar", "collapse", "折叠", "展开", "侧边栏"]}
                onSelect={() => runCommand(onToggleSidebar)}
              >
                <PanelLeft className="mr-2.5 size-4 text-muted-foreground" />
                <span className="flex-1 text-xs font-medium">
                  折叠 / 展开左侧导航栏
                </span>
                <kbd className="rounded border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  ⌘B
                </kbd>
              </CommandItem>
              <CommandItem
                keywords={["theme", "dark", "深色", "夜间", "暗黑"]}
                onSelect={() =>
                  runCommand(() => updateAdminThemePreference("dark"))
                }
              >
                <Moon className="mr-2.5 size-4 text-muted-foreground" />
                <span className="text-xs font-medium">切换为深色模式</span>
              </CommandItem>
              <CommandItem
                keywords={["theme", "light", "浅色", "白天", "明亮"]}
                onSelect={() =>
                  runCommand(() => updateAdminThemePreference("light"))
                }
              >
                <Sun className="mr-2.5 size-4 text-muted-foreground" />
                <span className="text-xs font-medium">切换为浅色模式</span>
              </CommandItem>
              <CommandItem
                keywords={["theme", "system", "auto", "跟随系统", "自动"]}
                onSelect={() =>
                  runCommand(() => updateAdminThemePreference("system"))
                }
              >
                <Laptop className="mr-2.5 size-4 text-muted-foreground" />
                <span className="text-xs font-medium">主题跟随系统设置</span>
              </CommandItem>
              <CommandItem
                keywords={["logout", "signout", "退出", "登出"]}
                onSelect={() => runCommand(onLogout)}
              >
                <LogOut className="mr-2.5 size-4 text-destructive" />
                <span className="text-xs font-medium text-destructive">
                  退出当前账号
                </span>
              </CommandItem>
            </CommandGroup>
          </CommandList>
          <div className="flex items-center justify-between border-t border-border bg-surface-subtle/60 px-3 py-2 text-[11px] text-muted-foreground">
            <span>使用 ↑↓ 选择，Enter 执行</span>
            <span>ESC 关闭</span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
