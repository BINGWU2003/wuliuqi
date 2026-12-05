import { Suspense } from "react";
import { LoginForm } from "@/components/login-form";
import { StudioThemeSwitcher } from "@/components/studio-theme-switcher";

export default function LoginPage() {
  return (
    <main className="studio-dot-grid relative grid min-h-screen place-items-center bg-background px-4 py-10">
      <div className="fixed right-4 top-4 z-20 flex items-center gap-2 rounded-md border border-border bg-card/90 p-1 backdrop-blur">
        <StudioThemeSwitcher mode="dropdown" />
      </div>
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
