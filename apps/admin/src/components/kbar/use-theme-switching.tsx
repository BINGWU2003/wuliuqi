import { useRegisterActions } from "kbar";
import { useTheme } from "next-themes";
import { useThemeConfig } from "@/components/themes/active-theme";
import { THEMES } from "@/components/themes/theme.config";

const useThemeSwitching = () => {
  const { theme, setTheme } = useTheme();
  const { activeTheme, setActiveTheme } = useThemeConfig();

  const toggleDarkLight = () => {
    setTheme(theme === "light" ? "dark" : "light");
  };

  const cycleTheme = () => {
    const currentIndex = THEMES.findIndex((t) => t.value === activeTheme);
    const nextIndex = (currentIndex + 1) % THEMES.length;
    setActiveTheme(THEMES[nextIndex]?.value ?? THEMES[0]!.value);
  };

  const themeActions = [
    {
      id: "cycleTheme",
      name: "切换配色主题",
      keywords: "theme 配色 主题",
      shortcut: ["t", "t"],
      section: "外观主题",
      perform: cycleTheme,
    },
    {
      id: "toggleDarkLight",
      name: "切换深浅色模式",
      keywords: "dark light 深色 浅色 夜间",
      shortcut: ["d", "d"],
      section: "外观主题",
      perform: toggleDarkLight,
    },
    {
      id: "setLightTheme",
      name: "切换为浅色模式",
      keywords: "light 浅色 日间",
      section: "外观主题",
      perform: () => setTheme("light"),
    },
    {
      id: "setDarkTheme",
      name: "切换为深色模式",
      keywords: "dark 深色 夜间",
      section: "外观主题",
      perform: () => setTheme("dark"),
    },
  ];

  useRegisterActions(themeActions, [theme, activeTheme]);
};

export default useThemeSwitching;
