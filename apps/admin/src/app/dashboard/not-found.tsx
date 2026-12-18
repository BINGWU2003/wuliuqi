import PageContainer from "@/components/layout/page-container";
import { NotFoundState } from "@/components/status-states";

export default function DashboardNotFound() {
  return (
    <PageContainer>
      <NotFoundState className="py-16" />
    </PageContainer>
  );
}
