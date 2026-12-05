import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";
import { clearMemberCaches } from "@/lib/member-session-cache";

afterEach(cleanup);
// findBy*/waitFor give up after 1 s by default, which loaded CI runners overshoot (PepperPanel failed main after #594).
// Waits still return as soon as the element shows up; this only lengthens the failure deadline.
configure({ asyncUtilTimeout: 5_000 });
// Per-tab member caches are module state; a request finishing after a test must not leak into the next.
beforeEach(() => clearMemberCaches());
afterEach(() => clearMemberCaches());

// Course-notes maths: browsers load KaTeX lazily (see MathHtml); tests render synchronously, so load it up front.
await import("@/components/course-notes/MathHtml").then(({ loadTexRenderer }) => loadTexRenderer());
