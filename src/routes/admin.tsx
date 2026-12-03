import { createFileRoute, notFound } from "@tanstack/react-router";
import { OwnerDashboardEntry } from "@/features/owner-dashboard/connected-dashboard";

export const Route = createFileRoute("/admin")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  head: () => ({
    meta: [
      { title: "Owner Dashboard | Cosy Corner Guest House" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: import.meta.env.DEV ? OwnerDashboardEntry : undefined,
});
