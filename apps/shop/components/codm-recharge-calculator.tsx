"use client";

import { Button } from "@wuliuqi/ui/components/button";
import { Input } from "@wuliuqi/ui/components/input";
import { toast } from "@wuliuqi/ui/components/sonner";
import { cn } from "@wuliuqi/ui/lib/utils";
import {
  Check,
  Copy,
  Gift,
  Minus,
  PackageCheck,
  Plus,
  Sparkles,
} from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { ContactOptionsButton } from "@/components/contact-options-button";
import { copyText as copyToClipboard } from "@/lib/clipboard";
import {
  CODM_DOUBLE_PACKAGES,
  CODM_NORMAL_PACKAGES,
  CODM_RECHARGE_TARGETS,
  buildRechargePlanText,
  calculateRechargePlans,
  formatPackageUses,
  type RechargeMode,
  type RechargePlan,
  type RechargeTarget,
  type RechargeTargetItem,
} from "@/lib/recharge";

const doubleStorageKey = "wuliuqi-shop-codm-available-double-packages";
const maxInputCp = 200000;
const maxTargetQuantity = 99;

export function CodmRechargeCalculator() {
  const [currentCpText, setCurrentCpText] = useState("800");
  const [customTargetText, setCustomTargetText] = useState("");
  const [customQuantityText, setCustomQuantityText] = useState("0");
  const [targetQuantities, setTargetQuantities] = useState<
    Record<string, number>
  >({
    "mythic-gun-guarantee": 1,
  });
  const [mode, setMode] = useState<RechargeMode>("normal");
  const [availableDoubleIds, setAvailableDoubleIds] = useState<string[]>(
    CODM_DOUBLE_PACKAGES.map((pack) => pack.id),
  );

  useEffect(() => {
    const storedValue = window.localStorage.getItem(doubleStorageKey);

    if (!storedValue) {
      return;
    }

    try {
      const parsedValue: unknown = JSON.parse(storedValue);
      if (Array.isArray(parsedValue)) {
        const knownIds = CODM_DOUBLE_PACKAGES.map((pack) => pack.id);
        setAvailableDoubleIds(
          parsedValue.filter(
            (id): id is string =>
              typeof id === "string" && knownIds.includes(id),
          ),
        );
      }
    } catch {
      window.localStorage.removeItem(doubleStorageKey);
    }
  }, []);

  useEffect(() => {
    window.localStorage.setItem(
      doubleStorageKey,
      JSON.stringify(availableDoubleIds),
    );
  }, [availableDoubleIds]);

  const currentCp = parseCp(currentCpText);
  const customTargetCp = parseCp(customTargetText);
  const customQuantity = parseQuantity(customQuantityText);
  const targetItems = useMemo(() => {
    const commonItems = CODM_RECHARGE_TARGETS.map((target) => {
      const quantity = targetQuantities[target.id] ?? 0;
      return createTargetItem(target, quantity);
    }).filter((item) => item.quantity > 0);

    if (customTargetCp > 0 && customQuantity > 0) {
      commonItems.push({
        id: "custom",
        label: "自定义目标",
        cp: customTargetCp,
        quantity: customQuantity,
        totalCp: Math.min(maxInputCp, customTargetCp * customQuantity),
      });
    }

    return commonItems;
  }, [customQuantity, customTargetCp, targetQuantities]);

  const targetCp = Math.min(
    maxInputCp,
    targetItems.reduce((total, item) => total + item.totalCp, 0),
  );
  const totalTargetQuantity = targetItems.reduce(
    (total, item) => total + item.quantity,
    0,
  );
  const hasValidTarget = targetItems.length > 0 && targetCp > 0;

  const result = useMemo(() => {
    if (!hasValidTarget) {
      return null;
    }

    return calculateRechargePlans({
      availableDoublePackageIds: availableDoubleIds,
      currentCp,
      mode,
      targetItems,
    });
  }, [availableDoubleIds, currentCp, hasValidTarget, mode, targetItems]);

  function updateTargetQuantity(id: string, nextQuantity: number) {
    setTargetQuantities((current) => ({
      ...current,
      [id]: clampQuantity(nextQuantity),
    }));
  }

  function toggleDoublePackage(id: string) {
    setAvailableDoubleIds((current) =>
      current.includes(id)
        ? current.filter((currentId) => currentId !== id)
        : [...current, id],
    );
  }

  async function handleCopyText(text: string) {
    const copied = await copyToClipboard(text);

    if (copied) {
      toast.success("充值方案已复制，可直接发给卖家");
    } else {
      toast.error("复制失败，可以手动截图或选择文字复制");
    }
  }

  async function copySatisfiedResult() {
    await handleCopyText(
      [
        "CODM 充值方案",
        `当前已有：${currentCp} CP`,
        "目标项目：",
        ...formatTargetItemLines(targetItems),
        `目标合计：${targetCp} CP`,
        "当前 CP 已满足目标，暂不需要充值。",
      ].join("\n"),
    );
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 border-b border-border/70 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            CP Calculator
          </p>
          <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">
            CODM 充值计算
          </h1>
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
            输入当前已有 CP
            与目标数量，自动计算常规档位与首充双倍活动下的最优充值方案。
          </p>
        </div>
        <ContactOptionsButton className="h-10 sm:w-auto sm:px-5" />
      </header>

      <div className="grid min-w-0 grid-cols-1 gap-8 lg:grid-cols-10 lg:items-start lg:gap-10">
        <section className="min-w-0 space-y-7 lg:col-span-5">
          <div className="space-y-2">
            <label
              className="text-sm font-medium text-foreground"
              htmlFor="current-cp"
            >
              当前已有 CP
            </label>
            <Input
              className="h-11 rounded-lg font-mono text-base"
              id="current-cp"
              inputMode="numeric"
              min={0}
              type="number"
              value={currentCpText}
              max={maxInputCp}
              onBlur={() => {
                if (currentCpText)
                  setCurrentCpText(String(parseCp(currentCpText)));
              }}
              onChange={(event) => setCurrentCpText(event.target.value)}
            />
          </div>

          <div className="space-y-3">
            <div>
              <h2 className="text-sm font-medium text-foreground">目标清单</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                按需要增减数量，例如神话枪皮 × 2、传说转盘 × 3
              </p>
            </div>
            <div className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border/80">
              {CODM_RECHARGE_TARGETS.map((target) => (
                <TargetQuantityRow
                  key={target.id}
                  quantity={targetQuantities[target.id] ?? 0}
                  target={target}
                  onChange={(quantity) =>
                    updateTargetQuantity(target.id, quantity)
                  }
                />
              ))}
            </div>

            <div className="space-y-3 rounded-xl bg-muted/50 p-4">
              <div className="grid gap-3 sm:grid-cols-[1fr_132px]">
                <div className="space-y-1.5">
                  <label
                    className="text-xs font-medium text-muted-foreground"
                    htmlFor="custom-target"
                  >
                    自定义目标 CP
                  </label>
                  <Input
                    className="h-10 rounded-lg bg-background font-mono"
                    id="custom-target"
                    inputMode="numeric"
                    min={0}
                    placeholder="例如 3000"
                    type="number"
                    value={customTargetText}
                    max={maxInputCp}
                    onBlur={() => {
                      if (customTargetText)
                        setCustomTargetText(String(parseCp(customTargetText)));
                    }}
                    onChange={(event) =>
                      setCustomTargetText(event.target.value)
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    className="text-xs font-medium text-muted-foreground"
                    htmlFor="custom-quantity"
                  >
                    数量
                  </label>
                  <QuantityStepper
                    ariaLabel="自定义目标数量"
                    id="custom-quantity"
                    quantity={customQuantity}
                    onChange={(quantity) =>
                      setCustomQuantityText(String(quantity))
                    }
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                用于临时活动或多个小目标合并计算。
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-medium text-foreground">充值模式</h2>
            <div className="grid grid-cols-2 gap-2.5">
              <ModeButton
                active={mode === "normal"}
                description="仅使用常规 CP 套餐"
                icon={<PackageCheck className="size-4" />}
                title="普通充值"
                onClick={() => setMode("normal")}
              />
              <ModeButton
                active={mode === "double"}
                description="可选首充双倍档位"
                icon={<Gift className="size-4" />}
                title="有双倍活动"
                onClick={() => setMode("double")}
              />
            </div>
          </div>

          {mode === "double" ? (
            <div className="space-y-3 rounded-xl bg-muted/50 p-4">
              <div>
                <div className="text-sm font-medium text-foreground">
                  可用双倍档位
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  已经用过的双倍档位请取消勾选，每个档位最多计入一次。
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {CODM_DOUBLE_PACKAGES.map((pack) => {
                  const checked = availableDoubleIds.includes(pack.id);

                  return (
                    <button
                      key={pack.id}
                      className={cn(
                        "flex h-10 items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition-colors",
                        checked
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-muted-foreground hover:bg-accent",
                      )}
                      type="button"
                      onClick={() => toggleDoublePackage(pack.id)}
                    >
                      {checked ? <Check className="size-3.5" /> : null}
                      <span>{pack.label}</span>
                      <span
                        className={cn(
                          "font-mono",
                          checked
                            ? "text-primary-foreground/75"
                            : "text-muted-foreground",
                        )}
                      >
                        ¥{pack.priceRmb}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="space-y-2.5 border-t border-border/70 pt-5">
            <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              常规参考档位
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CODM_NORMAL_PACKAGES.map((pack) => (
                <span
                  key={pack.id}
                  className="rounded-md bg-secondary px-2.5 py-1 font-mono text-xs text-secondary-foreground"
                >
                  {pack.label} / ¥{pack.priceRmb}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="min-w-0 space-y-5 lg:sticky lg:top-24 lg:col-span-5">
          <SummaryPanel
            currentCp={currentCp}
            needCp={result?.needCp ?? 0}
            targetCp={targetCp}
            targetItems={targetItems}
            totalTargetQuantity={totalTargetQuantity}
            valid={hasValidTarget}
          />

          {!hasValidTarget ? (
            <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              请至少选择一个目标数量，或填写自定义目标 CP 和数量。
            </div>
          ) : result?.satisfied ? (
            <div className="space-y-4 rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-5">
              <div>
                <div className="text-base font-medium text-emerald-700 dark:text-emerald-300">
                  当前 CP 已满足目标
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  现在已有 {currentCp} CP，目标需要 {targetCp}{" "}
                  CP，暂不需要继续充值。
                </p>
              </div>
              <Button
                className="h-10 rounded-lg"
                type="button"
                onClick={() => void copySatisfiedResult()}
              >
                <Copy className="size-4" />
                复制结果
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {result?.plans.map((plan) => (
                <PlanCard key={plan.id} plan={plan} onCopy={handleCopyText} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function ModeButton({
  active,
  description,
  icon,
  onClick,
  title,
}: {
  active: boolean;
  description: string;
  icon: ReactNode;
  onClick: () => void;
  title: string;
}) {
  return (
    <button
      className={cn(
        "rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-background hover:bg-accent",
      )}
      type="button"
      onClick={onClick}
    >
      <span className="flex items-center gap-2 text-sm font-medium">
        {icon}
        {title}
      </span>
      <span
        className={cn(
          "mt-1 block text-xs",
          active ? "text-primary-foreground/75" : "text-muted-foreground",
        )}
      >
        {description}
      </span>
    </button>
  );
}

function TargetQuantityRow({
  onChange,
  quantity,
  target,
}: {
  onChange: (quantity: number) => void;
  quantity: number;
  target: RechargeTarget;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 bg-background px-4 py-3 sm:flex-row sm:items-center sm:justify-between",
        quantity > 0 && "bg-muted/45",
      )}
    >
      <div className="min-w-0">
        <div className="truncate text-sm font-medium text-foreground">
          {target.label}
        </div>
        <div className="mt-0.5 font-mono text-xs text-muted-foreground">
          {target.cp} CP / 个
          {quantity > 0 ? ` · 小计 ${target.cp * quantity} CP` : ""}
        </div>
      </div>
      <div className="w-full sm:w-[132px]">
        <QuantityStepper
          ariaLabel={`${target.label} 数量`}
          quantity={quantity}
          onChange={onChange}
        />
      </div>
    </div>
  );
}

function QuantityStepper({
  ariaLabel,
  id,
  onChange,
  quantity,
}: {
  ariaLabel: string;
  id?: string;
  onChange: (quantity: number) => void;
  quantity: number;
}) {
  return (
    <div className="grid h-11 grid-cols-[minmax(32px,1fr)_minmax(36px,1fr)_minmax(32px,1fr)] focus-within:ring-2 focus-within:ring-ring/60 items-center rounded-lg border border-border bg-background">
      <button
        aria-label={`${ariaLabel}减少`}
        className="flex h-full items-center justify-center text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-35"
        disabled={quantity <= 0}
        type="button"
        onClick={() => onChange(quantity - 1)}
      >
        <Minus className="size-3.5" />
      </button>
      <input
        aria-label={ariaLabel}
        className="h-full min-w-0 border-x border-border bg-transparent text-center font-mono text-base font-medium outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        id={id}
        inputMode="numeric"
        max={maxTargetQuantity}
        min={0}
        type="number"
        value={quantity}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => onChange(parseQuantity(event.target.value))}
      />
      <button
        aria-label={`${ariaLabel}增加`}
        className="flex h-full items-center justify-center text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-35"
        disabled={quantity >= maxTargetQuantity}
        type="button"
        onClick={() => onChange(quantity + 1)}
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}

function SummaryPanel({
  currentCp,
  needCp,
  targetCp,
  targetItems,
  totalTargetQuantity,
  valid,
}: {
  currentCp: number;
  needCp: number;
  targetCp: number;
  targetItems: RechargeTargetItem[];
  totalTargetQuantity: number;
  valid: boolean;
}) {
  return (
    <div className="space-y-4 rounded-xl bg-muted/50 p-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric label="当前已有" value={`${currentCp} CP`} />
        <Metric
          label="已选目标"
          value={
            valid ? `${targetItems.length} 项 / ${totalTargetQuantity}` : "-"
          }
        />
        <Metric label="目标合计" value={valid ? `${targetCp} CP` : "-"} />
        <Metric label="还差" value={valid ? `${needCp} CP` : "-"} />
      </div>

      {valid ? (
        <div className="space-y-1.5 border-t border-border/70 pt-3">
          {targetItems.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 text-xs sm:text-sm"
            >
              <span className="min-w-0 truncate text-muted-foreground">
                {item.label} × {item.quantity}
              </span>
              <span className="shrink-0 font-mono font-medium text-foreground">
                {item.totalCp} CP
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function PlanCard({
  onCopy,
  plan,
}: {
  onCopy: (text: string) => Promise<void>;
  plan: RechargePlan;
}) {
  const doubleUses = formatPackageUses(plan.uses, "double");

  return (
    <div className="space-y-4 rounded-xl border border-border/80 bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-medium text-foreground">
            <Sparkles className="size-4 text-muted-foreground" />
            {plan.title}
          </h3>
          <p className="mt-1 text-xs leading-5 text-muted-foreground sm:text-sm">
            {plan.description}
          </p>
        </div>
        <Button
          className="h-9 shrink-0 rounded-lg"
          size="sm"
          type="button"
          variant="outline"
          onClick={() => void onCopy(buildRechargePlanText(plan))}
        >
          <Copy className="size-3.5" />
          复制方案
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Metric label="预计金额" value={`¥${plan.priceRmb}`} />
        <Metric label="共获得" value={`${plan.gainedCp} CP`} />
        <Metric label="充值后" value={`${plan.finalCp} CP`} />
        <Metric label="预计剩余" value={`${plan.overflowCp} CP`} />
      </div>

      <div className="space-y-2 rounded-lg bg-muted/50 p-3.5 text-sm">
        {doubleUses !== "无" || plan.kind !== "normal" ? (
          <PlanLine label="双倍套餐" value={doubleUses} />
        ) : null}
        <PlanLine
          label="普通套餐"
          value={formatPackageUses(plan.uses, "normal")}
        />
      </div>

      {plan.excludedDoubleLabels.length > 0 ? (
        <div className="text-xs text-muted-foreground">
          已排除双倍档位：{plan.excludedDoubleLabels.join("，")}
        </div>
      ) : null}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-background px-3 py-2.5">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="mt-0.5 truncate font-mono text-sm font-semibold tabular-nums text-foreground">
        {value}
      </div>
    </div>
  );
}

function PlanLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[76px_1fr]">
      <div className="text-xs font-medium text-muted-foreground sm:text-sm">
        {label}
      </div>
      <div className="font-medium text-foreground">{value}</div>
    </div>
  );
}

function parseCp(value: string) {
  const parsedValue = Number.parseInt(value, 10);

  if (!Number.isFinite(parsedValue)) {
    return 0;
  }

  return Math.min(maxInputCp, Math.max(0, parsedValue));
}

function parseQuantity(value: string) {
  const parsedValue = Number.parseInt(value, 10);

  if (!Number.isFinite(parsedValue)) {
    return 0;
  }

  return clampQuantity(parsedValue);
}

function clampQuantity(value: number) {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.min(maxTargetQuantity, Math.max(0, Math.floor(value)));
}

function createTargetItem(
  target: RechargeTarget,
  quantity: number,
): RechargeTargetItem {
  const safeQuantity = clampQuantity(quantity);

  return {
    id: target.id,
    label: target.label,
    cp: target.cp,
    quantity: safeQuantity,
    totalCp: Math.min(maxInputCp, target.cp * safeQuantity),
  };
}

function formatTargetItemLines(items: RechargeTargetItem[]) {
  if (items.length === 0) {
    return ["未选择目标"];
  }

  return items.map((item) => {
    if (item.quantity === 1) {
      return `${item.label}：${item.cp} CP`;
    }

    return `${item.label}：${item.cp} CP × ${item.quantity} = ${item.totalCp} CP`;
  });
}
