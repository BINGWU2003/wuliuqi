import { FormApi } from "@tanstack/react-form";
import { expect, it, vi } from "vitest";
import { syncSettingsFormOptions } from "@/features/xianyu/sync-settings-form";

const initial = {
  enabled: false,
  push: false,
  incremental: false,
  full: false,
  ai: false,
  autoShowInShop: false,
  minutes: 5,
  retries: 3,
};

const changed = {
  enabled: true,
  push: true,
  incremental: true,
  full: true,
  ai: true,
  autoShowInShop: true,
  minutes: 17,
  retries: 0,
};

it("保存后重新渲染、刷新查询和重新打开均保留服务端设置", async () => {
  const save = vi.fn(async (options: typeof initial) => ({ options }));
  const form = new FormApi(syncSettingsFormOptions(initial, save));
  const unmount = form.mount();
  try {
    expect(form.state.values).toEqual(initial);
    form.setFieldValue("enabled", true);
    form.setFieldValue("push", true);
    form.setFieldValue("incremental", true);
    form.setFieldValue("full", true);
    form.setFieldValue("ai", true);
    form.setFieldValue("autoShowInShop", true);
    form.setFieldValue("minutes", 17);
    form.setFieldValue("retries", 0);
    await form.handleSubmit();
    expect(save).toHaveBeenCalledWith(changed);
    form.update(syncSettingsFormOptions(changed, save));
    form.update(syncSettingsFormOptions({ ...changed }, save));
    expect(form.state.values).toEqual(changed);
    expect(form.state.isDirty).toBe(false);
  } finally {
    unmount();
  }
  const reopened = new FormApi(syncSettingsFormOptions(changed, save));
  expect(reopened.state.values).toEqual(changed);
});

it("提交后使用接口实际返回的设置，关闭 AI 时不提交自动展示", async () => {
  const saved = { ...changed, ai: false, autoShowInShop: false, minutes: 30 };
  const save = vi.fn(async () => ({ options: saved }));
  const form = new FormApi(syncSettingsFormOptions(changed, save));
  const unmount = form.mount();
  try {
    form.setFieldValue("ai", false);
    await form.handleSubmit();
    expect(save).toHaveBeenCalledWith({
      ...changed,
      ai: false,
      autoShowInShop: false,
    });
    expect(form.state.values).toEqual(saved);
  } finally {
    unmount();
  }
});

it("刷新时保留正在编辑的值，保存失败也不丢失修改", async () => {
  const save = vi.fn(async () => {
    throw new Error("保存失败");
  });
  const form = new FormApi(syncSettingsFormOptions(changed, save));
  const unmount = form.mount();
  try {
    form.setFieldValue("minutes", 60);
    form.update(syncSettingsFormOptions(initial, save));
    await expect(form.handleSubmit()).rejects.toThrow("保存失败");
    expect(form.state.values).toEqual({ ...changed, minutes: 60 });
  } finally {
    unmount();
  }
});
