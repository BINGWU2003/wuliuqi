import type { Metadata } from "next";
import { AttributeDefinitionsView } from "@/features/settings/components/attribute-definitions-view";

export const metadata: Metadata = {
  title: "属性定义",
};

export default function AttributeDefinitionsPage() {
  return <AttributeDefinitionsView />;
}
