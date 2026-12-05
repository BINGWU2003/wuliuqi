"use client";

import { toast } from "@wuliuqi/ui/components/sonner";
import { cn } from "@wuliuqi/ui/lib/utils";
import {
  Calculator,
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
import {
  ScrapsBadge,
  ScrapsButton,
  ScrapsCallout,
  ScrapsKpiCard,
} from "@/components/scraps-primitives";
import { copyTextToClipboard } from "@/lib/clipboard";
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
      const parsedValue = JSON.parse(storedValue);
      if (Array.isArray(parsedValue)) {
        const knownIds = CODM_DOUBLE_PACKAGES.map((pack) => pack.id);
        setAvailableDoubleIds(
          parsedValue.filter((id): id is string => knownIds.includes(id)),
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

  async function copyText(text: string) {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      toast.success("方案已复制，可以直接发给卖家");
    } else {
      toast.error("复制失败，可以手动截图或选择文字复制");
    }
  }

  async function copySatisfiedResult() {
    await copyText(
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
    <main className="flex w-full flex-col gap-4">
      {/* Header */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <Calculator className="text-primary" size={13} />
            RECHARGE PLANNER · CODM
          </div>
          <h1 className="mt-0.5 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            CODM 充值计算器
          </h1>
          <p className="mt-1 text-xs leading-5 text-muted-foreground sm:text-sm">
            输入当前 CP 与转盘/升级目标，自动求解普通套餐与首充双倍活动下的最优组合方案。
          </p>
        </div>
        <ContactOptionsButton className="sm:w-auto" />
      </section>

      {/* Two-Column Workbench */}
      <section className="grid gap-4 lg:grid-cols-[minmax(0,0.95fr)_minmax(380px,1.05fr)]">
        {/* Left: Parameters */}
        <div className="scraps-panel overflow-hidden rounded-md">
          <div className="flex items-center justify-between border-b border-border bg-secondary/40 px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground">
              <Calculator className="text-primary" size={14} />
              充值参数配置
            </div>
            <ScrapsBadge mono tone="neutral">
              MAX 200,000 CP
            </ScrapsBadge>
          </div>

          <div className="space-y-4 p-4">
            {/* Current CP */}
            <div className="space-y-1.5">
              <label
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                htmlFor="current-cp"
              >
                当前已有 CP
              </label>
              <div className="scraps-debossed flex h-10 items-center rounded-md px-3">
                <input
                  className="h-full min-w-0 flex-1 bg-transparent font-mono text-base font-semibold text-foreground tabular-nums outline-none"
                  id="current-cp"
                  inputMode="numeric"
                  min={0}
                  type="number"
                  value={currentCpText}
                  onChange={(event) => setCurrentCpText(event.target.value)}
                />
                <span className="ml-2 font-mono text-xs font-semibold text-muted-foreground">
                  CP
                </span>
              </div>
            </div>

            {/* Target List */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    目标清单
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    调整各项数量，例如神话枪皮 × 2、传说转盘 × 3
                  </p>
                </div>
                {totalTargetQuantity > 0 ? (
                  <ScrapsBadge mono tone="accent">
                    已选 {totalTargetQuantity} 项
                  </ScrapsBadge>
                ) : null}
              </div>

              <div className="space-y-1.5">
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

              {/* Custom Target */}
              <div className="space-y-2.5 rounded-md border border-border bg-background/70 p-3">
                <div className="grid gap-2.5 sm:grid-cols-[1fr_132px]">
                  <div className="space-y-1.5">
                    <label
                      className="text-xs font-semibold text-foreground"
                      htmlFor="custom-target"
                    >
                      自定义目标 CP
                    </label>
                    <input
                      className="scraps-debossed h-9 w-full rounded-md px-2.5 font-mono text-sm text-foreground tabular-nums outline-none placeholder:text-muted-foreground"
                      id="custom-target"
                      inputMode="numeric"
                      min={0}
                      placeholder="例如 3000"
                      type="number"
                      value={customTargetText}
                      onChange={(event) =>
                        setCustomTargetText(event.target.value)
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      className="text-xs font-semibold text-foreground"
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
                <div className="text-[11px] text-muted-foreground">
                  用于临时活动或多个小目标合并计算。
                </div>
              </div>
            </div>

            {/* Recharge Mode */}
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                充值模式
              </div>
              <div className="grid grid-cols-2 gap-2">
                <ModeButton
                  active={mode === "normal"}
                  description="只使用常规 CP 套餐"
                  icon={<PackageCheck size={16} />}
                  title="普通充值"
                  onClick={() => setMode("normal")}
                />
                <ModeButton
                  active={mode === "double"}
                  description="可选首充双倍档位"
                  icon={<Gift size={16} />}
                  title="有双倍活动"
                  onClick={() => setMode("double")}
                />
              </div>
            </div>

            {mode === "double" ? (
              <div className="space-y-2.5 rounded-md border border-info-border bg-info-muted/60 p-3">
                <div>
                  <div className="text-xs font-semibold text-foreground">
                    可用首充双倍档位
                  </div>
                  <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
                    已用过的首充双倍请取消勾选，每个双倍档位最多计入一次。
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {CODM_DOUBLE_PACKAGES.map((pack) => {
                    const checked = availableDoubleIds.includes(pack.id);

                    return (
                      <button
                        key={pack.id}
                        className={cn(
                          "flex h-9 cursor-pointer items-center justify-center gap-1 rounded-md text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          checked
                            ? "scraps-chonk-primary"
                            : "scraps-chonk-secondary text-muted-foreground",
                        )}
                        type="button"
                        onClick={() => toggleDoublePackage(pack.id)}
                      >
                        {checked ? <Check size={13} /> : null}
                        <span className="font-mono tabular-nums">
                          {pack.label}
                        </span>
                        <span
                          className={cn(
                            "font-mono text-[11px] tabular-nums",
                            checked
                              ? "text-primary-foreground/80"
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

            {/* Normal Packages Reference */}
            <div className="rounded-md border border-border bg-background/70 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                常规 CP 套餐价目
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CODM_NORMAL_PACKAGES.map((pack) => (
                  <ScrapsBadge key={pack.id} mono tone="neutral">
                    {pack.label} · ¥{pack.priceRmb}
                  </ScrapsBadge>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Metrics Summary & Recommended Plans */}
        <section className="space-y-3">
          <SummaryCard
            currentCp={currentCp}
            needCp={result?.needCp ?? 0}
            targetCp={targetCp}
            targetItems={targetItems}
            totalTargetQuantity={totalTargetQuantity}
            valid={hasValidTarget}
          />

          {!hasValidTarget ? (
            <div className="scraps-panel rounded-md p-6 text-center text-sm text-muted-foreground">
              请至少选择一个目标数量，或填写自定义目标 CP 和数量。
            </div>
          ) : result?.satisfied ? (
            <ScrapsCallout title="当前 CP 已满足目标" tone="success">
              <div className="space-y-3">
                <p className="text-xs leading-6 sm:text-sm">
                  现在已有{" "}
                  <strong className="font-mono font-semibold tabular-nums">
                    {currentCp} CP
                  </strong>
                  ，目标需要{" "}
                  <strong className="font-mono font-semibold tabular-nums">
                    {targetCp} CP
                  </strong>
                  ，暂不需要继续充值。
                </p>
                <ScrapsButton
                  size="sm"
                  variant="primary"
                  onClick={() => void copySatisfiedResult()}
                >
                  <Copy size={14} />
                  复制当前结果
                </ScrapsButton>
              </div>
            </ScrapsCallout>
          ) : (
            result?.plans.map((plan, index) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                recommended={index === 0}
                onCopy={copyText}
              />
            ))
          )}
        </section>
      </section>
    </main>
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
        "cursor-pointer rounded-md p-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        active ? "scraps-chonk-primary" : "scraps-chonk-secondary",
      )}
      type="button"
      onClick={onClick}
    >
      <span className="flex items-center gap-1.5 text-sm font-semibold">
        {icon}
        {title}
      </span>
      <span
        className={cn(
          "mt-1 block text-[11px] leading-4",
          active ? "text-primary-foreground/85" : "text-muted-foreground",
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
  const active = quantity > 0;

  return (
    <div
      className={cn(
        "grid items-center gap-2.5 rounded-md border px-3 py-2 transition-colors sm:grid-cols-[1fr_126px]",
        active
          ? "border-info-border bg-info-muted/50"
          : "border-border bg-background/60",
      )}
    >
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold text-foreground">
          {target.label}
        </div>
        <div className="mt-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
          {target.cp} CP / 个
          {active ? (
            <span className="ml-1.5 font-semibold text-accent-content">
              · 小计 {target.cp * quantity} CP
            </span>
          ) : null}
        </div>
      </div>
      <QuantityStepper
        ariaLabel={`${target.label} 数量`}
        quantity={quantity}
        onChange={onChange}
      />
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
    <div className="grid grid-cols-[32px_1fr_32px] items-center overflow-hidden rounded-md border border-border-strong bg-surface shadow-[0_1px_0_0_var(--chonk-neutral)]">
      <button
        aria-label={`${ariaLabel}减少`}
        className="grid h-8 cursor-pointer place-items-center text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-35"
        disabled={quantity <= 0}
        title="减少"
        type="button"
        onClick={() => onChange(quantity - 1)}
      >
        <Minus size={14} />
      </button>
      <input
        aria-label={ariaLabel}
        className="h-8 min-w-0 border-x border-border bg-background/70 text-center font-mono text-xs font-semibold text-foreground tabular-nums outline-none"
        id={id}
        inputMode="numeric"
        max={maxTargetQuantity}
        min={0}
        type="number"
        value={quantity}
        onChange={(event) => onChange(parseQuantity(event.target.value))}
      />
      <button
        aria-label={`${ariaLabel}增加`}
        className="grid h-8 cursor-pointer place-items-center text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-35"
        disabled={quantity >= maxTargetQuantity}
        title="增加"
        type="button"
        onClick={() => onChange(quantity + 1)}
      >
        <Plus size={14} />
      </button>
    </div>
  );
}

function SummaryCard({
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
    <div className="scraps-panel space-y-3 rounded-md p-3.5">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <ScrapsKpiCard label="当前已有" value={`${currentCp} CP`} />
        <ScrapsKpiCard
          label="已选目标"
          value={
            valid ? `${targetItems.length} 项 / ${totalTargetQuantity} 个` : "-"
          }
        />
        <ScrapsKpiCard
          label="目标合计"
          value={valid ? `${targetCp} CP` : "-"}
        />
        <ScrapsKpiCard
          accent={valid && needCp > 0}
          label="还差缺口"
          value={valid ? `${needCp} CP` : "-"}
        />
      </div>

      {valid ? (
        <div className="divide-y divide-border rounded-[5px] border border-border bg-background/70">
          {targetItems.map((item) => (
            <div
              className="flex items-center justify-between gap-3 px-3 py-1.5 text-xs"
              key={item.id}
            >
              <span className="min-w-0 truncate text-muted-foreground">
                {item.label} × {item.quantity}
              </span>
              <span className="shrink-0 font-mono font-semibold text-foreground tabular-nums">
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
  recommended = false,
}: {
  onCopy: (text: string) => Promise<void>;
  plan: RechargePlan;
  recommended?: boolean;
}) {
  const doubleUses = formatPackageUses(plan.uses, "double");

  return (
    <div
      className={cn(
        "scraps-panel overflow-hidden rounded-md",
        recommended && "border-primary/60",
      )}
    >
      <div className="flex items-start justify-between gap-3 border-b border-border bg-secondary/40 px-4 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-foreground">
              <Sparkles className="text-primary" size={15} />
              {plan.title}
            </h2>
            {recommended ? (
              <ScrapsBadge tone="accent">推荐方案</ScrapsBadge>
            ) : null}
          </div>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {plan.description}
          </p>
        </div>

        <ScrapsButton
          size="sm"
          variant={recommended ? "primary" : "secondary"}
          onClick={() => void onCopy(buildRechargePlanText(plan))}
        >
          <Copy size={13} />
          复制方案
        </ScrapsButton>
      </div>

      <div className="space-y-3 p-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <ScrapsKpiCard
            accent
            label="预计金额"
            value={`¥${plan.priceRmb}`}
          />
          <ScrapsKpiCard label="共获得" value={`${plan.gainedCp} CP`} />
          <ScrapsKpiCard label="充值后" value={`${plan.finalCp} CP`} />
          <ScrapsKpiCard label="预计剩余" value={`${plan.overflowCp} CP`} />
        </div>

        <div className="space-y-1.5 rounded-[5px] border border-border bg-background/70 p-3">
          {doubleUses !== "无" || plan.kind !== "normal" ? (
            <PlanLine label="双倍套餐" value={doubleUses} />
          ) : null}
          <PlanLine
            label="普通套餐"
            value={formatPackageUses(plan.uses, "normal")}
          />
        </div>

        {plan.excludedDoubleLabels.length > 0 ? (
          <div className="font-mono text-[11px] leading-5 text-muted-foreground">
            已排除双倍档位：{plan.excludedDoubleLabels.join("，")}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function PlanLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 text-xs sm:grid-cols-[76px_1fr] sm:text-sm">
      <div className="font-semibold text-muted-foreground">{label}</div>
      <div className="font-mono font-medium text-foreground tabular-nums">
        {value}
      </div>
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
