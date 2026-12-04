// The normal public build never includes the connected owner dashboard.
export const ownerDashboardAvailable =
  import.meta.env.DEV ||
  (import.meta.env.MODE === "owner-preview" &&
    Boolean(import.meta.env.VITE_OWNER_TEST_SUPABASE_URL) &&
    Boolean(import.meta.env.VITE_OWNER_TEST_SUPABASE_PUBLISHABLE_KEY));
