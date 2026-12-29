import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { canRoleAccessRoute } from "../../types/index.ts";

describe("Frontend RBAC route access matrix (canRoleAccessRoute)", () => {
  it("allows manager access to all protected and public screens", () => {
    const allRoutes = [
      "/role-select",
      "/display",
      "/dashboard",
      "/pos",
      "/kds",
      "/orders",
      "/recipes",
      "/recipes/builder",
      "/ingredients",
      "/stock-movements",
      "/forecast",
      "/simulation",
    ];
    for (const route of allRoutes) {
      assert.equal(canRoleAccessRoute("manager", route), true, route);
    }
  });

  it("restricts cashier strictly to POS, Orders, Display, and Role Select", () => {
    assert.equal(canRoleAccessRoute("cashier", "/pos"), true);
    assert.equal(canRoleAccessRoute("cashier", "/orders"), true);
    assert.equal(canRoleAccessRoute("cashier", "/display"), true);
    assert.equal(canRoleAccessRoute("cashier", "/role-select"), true);

    assert.equal(canRoleAccessRoute("cashier", "/dashboard"), false);
    assert.equal(canRoleAccessRoute("cashier", "/kds"), false);
    assert.equal(canRoleAccessRoute("cashier", "/ingredients"), false);
    assert.equal(canRoleAccessRoute("cashier", "/recipes"), false);
    assert.equal(canRoleAccessRoute("cashier", "/forecast"), false);
    assert.equal(canRoleAccessRoute("cashier", "/simulation"), false);
    assert.equal(canRoleAccessRoute("cashier", "/stock-movements"), false);
  });

  it("restricts kitchen strictly to KDS, Display, and Role Select", () => {
    assert.equal(canRoleAccessRoute("kitchen", "/kds"), true);
    assert.equal(canRoleAccessRoute("kitchen", "/display"), true);
    assert.equal(canRoleAccessRoute("kitchen", "/role-select"), true);

    assert.equal(canRoleAccessRoute("kitchen", "/pos"), false);
    assert.equal(canRoleAccessRoute("kitchen", "/orders"), false);
    assert.equal(canRoleAccessRoute("kitchen", "/dashboard"), false);
    assert.equal(canRoleAccessRoute("kitchen", "/ingredients"), false);
    assert.equal(canRoleAccessRoute("kitchen", "/forecast"), false);
  });
});
