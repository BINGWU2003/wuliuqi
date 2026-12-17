import { RootProvider } from "fumadocs-ui/provider/next";
import { LocalSearch } from "@/components/search";
import "./global.css";
export const metadata = { title: "五六七手游店帮助中心" };

export default function Layout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="flex flex-col min-h-screen">
        <RootProvider
          search={{ SearchDialog: LocalSearch }}
          i18n={{
            translations: {
              "Skip to Content(skip link)": "跳至正文",
              "Search(search trigger)": "搜索文档",
              "Search(search dialog)": "搜索文档",
              "Open Search(search trigger)(aria-label)": "打开搜索",
              "Close Search(search dialog)(aria-label)": "关闭搜索",
              "No results found(search dialog)": "没有找到相关内容",
              "On this page(table of contents)": "本页目录",
              "Next Page(pagination)": "下一篇",
              "Previous Page(pagination)": "上一篇",
              "Toggle Theme(theme switcher)(aria-label)": "切换主题",
              "Open Sidebar(sidebar)(aria-label)": "打开侧栏",
              "Close Sidebar(sidebar)(aria-label)": "关闭侧栏",
              "Collapse Sidebar(sidebar)(aria-label)": "收起侧栏",
              "Copy Anchor Link(heading anchor)(aria-label)": "复制标题链接",
              "Copied Anchor Link(heading anchor)(aria-label)":
                "已复制标题链接",
            },
          }}
        >
          {children}
        </RootProvider>
      </body>
    </html>
  );
}
