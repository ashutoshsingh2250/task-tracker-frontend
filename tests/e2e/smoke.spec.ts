import { expect, test } from "@playwright/test";

test("tenant login keeps a generic failure message", async ({ page }) => {
  await page.route("**/api/v1/auth/login", async (route) => {
    await route.fulfill({ status: 401, contentType: "application/problem+json", body: JSON.stringify({ title: "Unauthorized" }) });
  });
  await page.goto("/t/acme/login");
  await page.getByLabel("Email or phone").fill("staff@example.test");
  const password = page.locator('#password');
  await password.fill('not-a-real-password');
  const concealed = await password.boundingBox();
  await page.getByRole('button', { name: 'Show password', exact: true }).click();
  await expect(password).toHaveAttribute('type', 'text');
  expect(await password.boundingBox()).toEqual(concealed);
  const hide = page.getByRole('button', { name: 'Hide password', exact: true });
  const eye = await hide.boundingBox();
  expect(Math.abs(eye!.x + eye!.width - concealed!.x - concealed!.width)).toBeLessThanOrEqual(1);
  await hide.click();
  await expect(password).toHaveAttribute('type', 'password');
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator('p[role="alert"]')).toHaveText("Sign-in details were not accepted. Check them and try again.");
});

test("password reset request advances after the empty 202 success response", async ({ page }) => {
  await page.route("**/api/v1/auth/password-reset/request", async (route) => route.fulfill({ status: 202, body: "" }));
  await page.goto("/t/acme/login/reset");
  await page.getByLabel("Email or phone").fill("staff@example.test");
  await page.getByRole("button", { name: "Send reset code" }).click();
  await expect(page.getByRole("status")).toContainText("If an account matches, a reset code will be sent.");
  await expect(page.getByLabel("Reset code")).toBeVisible();
});

test("tenant admin invitation explains password setup for the invited workspace", async ({ page }) => {
  await page.goto("/t/north-shop/login/reset?invite=1");
  await expect(page.getByRole("heading", { name: "Set your tenant admin password" })).toBeVisible();
  await expect(page.getByText("You were invited to north-shop. Choose a password to finish setting up your account.")).toBeVisible();
});

test("protected route redirects to a tenant login with a safe return path", async ({ page }) => {
  await page.goto("/attendance?from=today");
  await expect(page).toHaveURL(/\/t\/default\/login\?returnTo=/);
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe("/attendance?from=today");
});

test("tenant login rejects external return destinations after sign-in", async ({ page, baseURL }) => {
  await page.route("**/api/v1/auth/login", async (route) => route.fulfill({ status: 200, contentType: "application/json", headers: { "set-cookie": "tt_session=test-session; Path=/; SameSite=Lax" }, body: JSON.stringify({ mfaRequired: false }) }));
  await page.route("**/api/v1/auth/session", async (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ userId: "user-1", tenantId: "tenant-1", sessionId: "session-1" }) }));
  await page.goto("/t/acme/login?returnTo=https%3A%2F%2Fevil.example%2Fsteal");
  await page.getByLabel("Email or phone").fill("staff@example.test");
  await page.getByRole("textbox", { name: "Password" }).fill("not-a-real-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(new URL('/today', baseURL!).toString());
});

async function openRoles(page: import('@playwright/test').Page, person = '', failFirst = false) {
  await page.route("**/api/v1/auth/session", async (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ userId: "user-1", tenantId: "tenant-1", sessionId: "session-1" }) }));
  await page.route("**/api/v1/auth/me", async (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ userId: "user-1", tenantId: "tenant-1", name: "Staff", email: "staff@example.test", mfaEnabled: true, permissions: ["roles:manage"], grants: [] }) }));
  await page.route("**/api/v1/admin/roles", async (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ id: "admin", name: "Tenant Admin", description: "Full access", isSystem: true, systemKey: "TENANT_ADMIN", permissions: ["roles:manage"] }]) }));
  if (failFirst) await page.route('**/api/v1/admin/roles', route => route.fulfill({ status: 408, json: {} }), { times: 1 });
  await page.route("**/api/v1/admin/permissions", async (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ permissions: ["roles:manage"] }) }));
  await page.route('**/api/v1/users/directory**', route => route.fulfill({ json: {
    items: person ? [{ id: 'person', name: person }] : [], nextCursor: null,
  } }));
  await page.route('**/api/v1/admin/users/person/role-assignments', route => route.fulfill({ json: [] }));
  await page.context().addCookies([{ name: "tt_session", value: "session", url: "http://localhost:3000" }]);
  await page.goto("/admin/roles");
}

for (const locale of ['en', 'hi']) for (const theme of ['light', 'dark']) {
  test(`assignment search fits and clears in ${locale} ${theme}`, async ({ page, baseURL }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile';
    await page.setViewportSize({ width: mobile ? 360 : 1440, height: 800 });
    await page.context().addCookies([{ name: 'task-tracker-locale', value: locale, url: baseURL! }]);
    if (theme === 'dark') await page.addInitScript(() => localStorage.setItem('task-tracker-theme', 'dark'));
    const person = 'Asha ' + 'अग्रवाल'.repeat(14);
    await openRoles(page, person);
    const input = page.getByRole('searchbox');
    await expect(input).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const field = page.locator('.search-field');
    const capture = (state: string) => field.screenshot({ path: testInfo.outputPath(state + '.png'), scale: 'css' });
    await capture('empty');
    const empty = await input.boundingBox();
    await expect(input).toHaveCSS('height', '44px');
    await input.fill((await input.getAttribute('placeholder'))!);
    await capture('filled');
    expect(await input.boundingBox()).toMatchObject({ width: empty!.width, height: empty!.height });
    const filtered = page.waitForRequest(request => new URL(request.url()).searchParams.get('q') === 'Asha');
    await input.fill('Asha');
    await filtered;
    await page.evaluate(() => document.fonts.ready);
    const section = page.locator('section[aria-labelledby="assignments-title"]');
    const typography = await page.evaluate(() => {
      function read(selector: string, pseudo?: string) {
        const style = getComputedStyle(document.querySelector(selector)!, pseudo);
        // Chromium reports normal for the native placeholder even when the field has a fixed line height.
        return pseudo ? [style.fontSize, style.fontWeight] : [style.fontSize, style.lineHeight, style.fontWeight];
      }
      const sample = document.createElement('div');
      sample.hidden = true;
      sample.innerHTML = '<table><thead><tr><th>Heading</th></tr></thead></table><button role="tab">Tab</button><p role="alert">Alert</p><span class="permission-badge">Badge</span><span class="action-hint">Hint</span>';
      sample.id = 'type-sample';
      document.body.append(sample);
      const styles = {
        column: read('#type-sample th'),
        tab: read('#type-sample button'),
        alert: read('#type-sample p'),
        badge: read('#type-sample .permission-badge'),
        hint: read('#type-sample .action-hint'),
        title: read('h1'),
        section: read('#assignments-title'),
        label: read('.search-field label'),
        input: read('.search-field input'),
        placeholder: read('.search-field input', '::placeholder'),
        clear: read('.search-field button'),
      };
      sample.remove();
      return styles;
    });
    expect(typography).toEqual({
      column: ['14px', '20px', '600'],
      tab: ['14px', '20px', '600'],
      alert: ['14px', '20px', '400'],
      badge: ['12px', '18px', '500'],
      hint: ['14px', '20px', '400'],
      title: ['28px', '36px', '700'],
      section: ['20px', '28px', '600'],
      label: ['14px', '20px', '600'],
      input: ['16px', '24px', '400'],
      placeholder: ['16px', '400'],
      clear: ['14px', '20px', '600'],
    });
    await section.screenshot({ path: testInfo.outputPath('assignment.png') });
    expect(await input.evaluate(el => el.clientWidth)).toBeLessThanOrEqual(384);
    await expect(input).toHaveAccessibleName(locale === 'en' ? 'Find a person' : 'व्यक्ति खोजें');
    if (!mobile) {
      await page.locator('aside button[aria-expanded][title]').first().click();
      await expect(input).toHaveCSS('width', '384px');
    }
    await section.getByRole('combobox').selectOption('person');
    const name = section.getByRole('heading', { name: person });
    await expect(name).toBeVisible();
    expect(await section.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    const clear = section.locator('.icon-button');
    await expect(clear).toHaveCSS('width', '44px');
    await expect(clear).toHaveCSS('height', '44px');
    if (!mobile) {
      await clear.hover();
      const hint = clear.locator('.action-hint');
      await expect(hint).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Escape');
      await expect(hint).toBeHidden();
      await expect(input).toHaveValue('Asha');
    }
    await input.press('Tab');
    await expect(section.getByRole('button', { name: locale === 'en' ? 'Clear search' : 'खोज साफ़ करें' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue('');
    await expect(name).toHaveCount(0);
    await expect(input).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  });
}

test('role register recovers without displaying an empty list on failure', async ({ page }) => {
  await openRoles(page, '', true);
  const register = page.locator('section[aria-labelledby="role-register-title"]');
  await expect(register.getByRole('alert')).toBeVisible();
  await expect(register.getByText(/No roles are available/)).toHaveCount(0);
  await register.getByRole('button', { name: 'Retry' }).click();
  await expect(register.getByRole('button', { name: /Tenant Admin/ })).toBeVisible();
  await expect(register.getByRole('alert')).toHaveCount(0);
});

test("roles admin loads system roles as read-only", async ({ page }) => {
  await openRoles(page);
  await expect(page.getByRole("heading", { name: "Roles and permissions" })).toBeVisible();
  const intro = page.getByText("Define the permissions a role carries, then assign it to a person at the scope where that access applies.");
  const createRole = page.getByRole("button", { name: "Create a role" });
  await expect(intro).toBeVisible();
  await expect(createRole).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Admin" })).toHaveAttribute("href", "/admin");
  await page.getByRole("button", { name: /Tenant Admin/ }).click();
  await expect(page.getByText("System roles are supplied by the workspace and cannot be edited.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit role" })).toHaveCount(0);
});

test("organization admin loads the tree and creates legal entities", async ({ page }) => {
  await page.route("**/api/v1/auth/session", async (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ userId: "user-1", tenantId: "tenant-1", sessionId: "session-1" }) }));
  await page.route("**/api/v1/auth/me", async (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ userId: "user-1", tenantId: "tenant-1", name: "Staff", email: "staff@example.test", mfaEnabled: true, permissions: ["org:read", "org:write"], grants: [] }) }));
  let created = false;
  await page.route("**/api/v1/org-tree", async (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ legalEntities: [{ id: "entity-1", name: "North Group", sites: [{ id: "site-1", name: "North Site", timezone: "Asia/Kolkata" }] }], sites: [], departments: [], teams: [] }) }));
  await page.route("**/api/v1/legal-entities**", async (route) => {
    if (route.request().method() === "POST") {
      created = true;
      await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ id: "entity-2", name: "South Group", createdAt: "", updatedAt: "" }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [{ id: "entity-1", name: "North Group", createdAt: "", updatedAt: "" }], nextCursor: null }) });
  });
  for (const unit of ["sites", "departments", "teams", "users/directory"]) {
    await page.route(`**/api/v1/${unit}**`, async (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [], nextCursor: null }) }));
  }
  await page.context().addCookies([{ name: "tt_session", value: "session", url: "http://localhost:3000" }]);
  await page.goto("/admin/org");
  await expect(page.getByRole("heading", { name: "Organization" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Admin" })).toHaveAttribute("href", "/admin");
  await expect(page.getByText("North Group")).toBeVisible();
  await page.getByRole("button", { name: "Add legal entity" }).click();
  await page.getByLabel("Name").fill("South Group");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status")).toContainText("Organization unit saved.");
  expect(created).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test("organization hierarchy expands from the keyboard and explains a blocked deactivation", async ({ page }) => {
  await page.route("**/api/v1/auth/session", async (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ userId: "user-1", tenantId: "tenant-1", sessionId: "session-1" }) }));
  await page.route("**/api/v1/auth/me", async (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ userId: "user-1", tenantId: "tenant-1", name: "Staff", email: "staff@example.test", mfaEnabled: true, permissions: ["org:read", "org:write"], grants: [] }) }));
  await page.route("**/api/v1/org-tree", async (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ legalEntities: [], sites: [], departments: [], teams: [] }) }));
  await page.route("**/api/v1/legal-entities**", async (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [{ id: "entity-1", name: "North Group", createdAt: "", updatedAt: "" }], nextCursor: null }) }));
  await page.route("**/api/v1/departments**", async (route) => {
    if (route.request().method() === "DELETE") {
      await route.fulfill({ status: 409, contentType: "application/problem+json", body: JSON.stringify({ type: "urn:task-tracker:problem:org-unit-in-use", title: "In use", blockers: [{ kind: "teams", count: 1 }] }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [{ id: "dept-1", name: "Operations", parentId: null, createdAt: "", updatedAt: "" }, { id: "dept-2", name: "Packing", parentId: "dept-1", createdAt: "", updatedAt: "" }], nextCursor: null }) });
  });
  for (const unit of ["sites", "teams", "users/directory"]) {
    await page.route(`**/api/v1/${unit}**`, async (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [], nextCursor: null }) }));
  }
  await page.context().addCookies([{ name: "tt_session", value: "session", url: "http://localhost:3000" }]);
  await page.goto("/admin/org");
  const operations = page.locator("summary").filter({ hasText: "Operations" });
  await expect(operations).toBeVisible();
  await expect(page.getByText("Packing")).toBeVisible();
  await operations.press("Enter");
  await expect(page.getByText("Packing")).toHaveCount(0);
  await operations.press("Enter");
  await expect(page.getByText("Packing")).toBeVisible();
  await page.getByRole("button", { name: "Edit Operations" }).click();
  await page.getByRole("button", { name: "Deactivate" }).click();
  await expect(page.getByRole("dialog")).toContainText("1 team");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test("MFA stays public while consent and account security routes are protected", async ({ page }) => {
  await page.goto("/t/acme/login/mfa");
  await expect(page.getByRole("heading", { name: "Verify it’s you" })).toBeVisible();
  await page.goto("/t/acme/consent");
  await expect(page).toHaveURL(/\/t\/acme\/login\?returnTo=/);
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe("/t/acme/consent");
  await page.goto("/t/acme/security/mfa");
  await expect(page).toHaveURL(/\/t\/acme\/login\?returnTo=/);
});

test("login, MFA, consent, and authenticated return work as one journey", async ({ page, baseURL }) => {
  let mfaVerified = false;
  let consentRecorded = false;
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/v1/auth/login") return route.fulfill({ status: 200, contentType: "application/json", headers: { "set-cookie": "tt_session=pending-session; Path=/; SameSite=Lax" }, body: JSON.stringify({ mfaRequired: true }) });
    if (path === "/api/v1/auth/mfa/verify") { expect(route.request().method()).toBe("POST"); expect(route.request().postDataJSON()).toEqual({ code: "123456" }); mfaVerified = true; return route.fulfill({ status: 204 }); }
    if (path === "/api/v1/auth/consent") { expect(route.request().method()).toBe("POST"); expect(route.request().postDataJSON()).toEqual({ consentVersion: "phase1-attendance-1" }); consentRecorded = true; return route.fulfill({ status: 204 }); }
    if (path === "/api/v1/auth/session") return route.fulfill({ status: mfaVerified ? 200 : 403, contentType: mfaVerified ? "application/json" : "application/problem+json", body: mfaVerified ? JSON.stringify({ userId: "user-1", tenantId: "tenant-1", sessionId: "session-1" }) : JSON.stringify({ title: "MFA required" }) });
    if (path === "/api/v1/auth/me") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ userId: "user-1", tenantId: "tenant-1", name: "Staff", email: "staff@example.test", mfaEnabled: true, permissions: [], grants: [] }) });
    if (path === "/api/v1/reports/today") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ asOf: "2026-12-16T08:00:00Z", date: "2026-12-16", accuracyThresholdM: 100, punchState: null, punchSession: { open: false, startedAt: null }, flaggedCount: 0, dueTasks: [], leave: [] }) });
    if (path === "/api/v1/attendance/me/schedule") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ workDate: "2026-12-16", timezone: "UTC", shift: null, day: null, punches: [] }) });
    if (path === "/api/v1/leave/balances/mine") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [], nextCursor: null }) });
    if (path === "/api/v1/users/me/context") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ site: null, team: null, managerName: null, geofences: [] }) });
    if (path === "/api/v1/auth/logout") return route.fulfill({ status: 204 });
    return route.fulfill({ status: consentRecorded ? 200 : 403, contentType: "application/json", body: "{}" });
  });
  await page.goto("/t/default/consent");
  await expect(page).toHaveURL(/\/t\/default\/login\?returnTo=/);
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe("/t/default/consent");
  await page.getByLabel("Email or phone").fill("staff@example.test");
  await page.getByRole("textbox", { name: "Password" }).fill("not-a-real-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/t\/default\/login\/mfa\?returnTo=/);
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe("/t/default/consent");
  await page.getByLabel("Verification code").fill("123456");
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page).toHaveURL(new URL('/t/default/consent', baseURL!).toString());
  await expect(page.getByRole("heading", { name: "How attendance data is used" })).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(new URL('/today', baseURL!).toString());
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Set up multi-factor authentication" })).toHaveCount(0);
  expect(mfaVerified).toBe(true);
  expect(consentRecorded).toBe(true);
});
