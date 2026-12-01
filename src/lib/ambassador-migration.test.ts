import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Behaviour is tested against the real migration in supabase/tests/ambassador-applications.pglite.test.mjs
// (npm run test:sql); this keeps the access rules visible to CI.
const migration = readFileSync(join(process.cwd(), "supabase/migrations/20261201000000_ambassador_applications.sql"), "utf8");

describe("ambassador applications migration contract", () => {
  it("takes the account from the JWT and stores one application per account", () => {
    expect(migration).toMatch(/user_id uuid primary key references auth\.users \(id\) on delete cascade/);
    expect(migration).toMatch(/v_user uuid := auth\.uid\(\)/);
    expect(migration).toMatch(/on conflict \(user_id\) do nothing/);
    expect(migration).not.toMatch(/p_user_id/);
  });

  it("keeps the table closed: RLS on, writes only through the function", () => {
    expect(migration).toMatch(/enable row level security/);
    expect(migration).toMatch(/revoke all on table public\.ambassador_applications from public, anon, authenticated, service_role/);
    expect(migration).toMatch(/grant update \(status, reviewed_at\) on table public\.ambassador_applications to service_role/);
    expect(migration).not.toMatch(/grant (insert|delete|all)[^;]*ambassador_applications/i);
  });

  it("lets only signed-in students call the functions", () => {
    for (const fn of ["submit_ambassador_application\\(text, text, text, text, text, integer, text, text, boolean\\)", "my_ambassador_application_status\\(\\)"]) {
      expect(migration).toMatch(new RegExp(`revoke all on function public\\.${fn} from public, anon, authenticated, service_role`));
      expect(migration).toMatch(new RegExp(`grant execute on function public\\.${fn} to authenticated;`));
    }
    expect(migration.match(/security definer\s+set search_path = ''/g)).toHaveLength(2);
  });
});
