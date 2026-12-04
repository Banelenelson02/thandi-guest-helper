import { createFileRoute, notFound } from "@tanstack/react-router";
import { ownerDashboardAvailable } from "@/features/owner-dashboard/access";
import { OwnerDashboardEntry } from "@/features/owner-dashboard/connected-dashboard";

export const Route = createFileRoute("/admin")({
  beforeLoad: () => {
    if (!ownerDashboardAvailable) throw notFound();
  },
  head: () => ({
    meta: [
      { title: "Owner Dashboard | Cosy Corner Guest House" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ownerDashboardAvailable ? OwnerDashboardEntry : undefined,
});
