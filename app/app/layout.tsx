import type { ReactNode } from "react";
import { AppSidebar, AppTopbar } from "@/components/app-shell";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="appshell">
      <AppSidebar />
      <div className="appmain">
        <AppTopbar />
        <div className="appbody">{children}</div>
      </div>
    </div>
  );
}
