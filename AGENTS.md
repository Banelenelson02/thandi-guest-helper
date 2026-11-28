# Project architecture rules

- Keep deterministic pool eligibility and fee calculations in `supabase/functions/thandi-chat/pool-policy.mjs`, and build Lindo's pool facts from those values so guest replies stay aligned with the rules.