import type { Metadata } from "next";
import { CarouselView } from "@/features/settings/components/carousel-view";

export const metadata: Metadata = {
  title: "首页轮播",
};

export default async function CarouselPage({
  params,
}: {
  params: Promise<{ name: string }>;
}) {
  const { name } = await params;
  return <CarouselView name={name} />;
}
