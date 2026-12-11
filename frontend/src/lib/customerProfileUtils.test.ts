import { describe, expect, it } from "vitest";
import {
  formatCustomerAddress,
  hydrateCustomerAddresses,
  hydrateCustomerPhones,
  resolvePrimaryAddresses,
  resolvePrimaryPhone,
  setAddressPrimaryBilling,
  setAddressPrimaryShipping,
  setPrimaryPhone,
  type CustomerAddressRecord,
} from "./customerProfileUtils";

describe("customerProfileUtils", () => {
  it("hydrates legacy matching billing & shipping into 1 combined primary address", () => {
    const res = hydrateCustomerAddresses(
      null,
      "Unit 10 Wellheads Cres, Aberdeen",
      "Unit 10 Wellheads Cres, Aberdeen"
    );
    expect(res).toHaveLength(1);
    expect(res[0].primaryBilling).toBe(true);
    expect(res[0].primaryShipping).toBe(true);
    expect(res[0].addressName).toBe("Unit 10 Wellheads Cres");
    expect(res[0].address1).toBe("Aberdeen");
  });

  it("hydrates legacy distinct billing & shipping into 2 separate primary addresses", () => {
    const res = hydrateCustomerAddresses(
      null,
      "5 George Buckman Drive Dundee",
      "Unit 10 Wellheads Cres, Aberdeen"
    );
    expect(res).toHaveLength(2);
    expect(res[0].primaryBilling).toBe(true);
    expect(res[0].primaryShipping).toBe(false);
    expect(res[1].primaryBilling).toBe(false);
    expect(res[1].primaryShipping).toBe(true);
  });

  it("enforces mutually exclusive Primary Billing and Primary Shipping toggles", () => {
    const initial: CustomerAddressRecord[] = [
      {
        id: "a1",
        addressName: "HQ",
        address1: "Dundee",
        address2: "",
        primaryBilling: true,
        primaryShipping: false,
      },
      {
        id: "a2",
        addressName: "Warehouse",
        address1: "Aberdeen",
        address2: "",
        primaryBilling: false,
        primaryShipping: true,
      },
    ];

    const switchedBill = setAddressPrimaryBilling(initial, "a2", true);
    expect(switchedBill.find((a) => a.id === "a1")?.primaryBilling).toBe(false);
    expect(switchedBill.find((a) => a.id === "a2")?.primaryBilling).toBe(true);

    const switchedShip = setAddressPrimaryShipping(switchedBill, "a1", true);
    expect(switchedShip.find((a) => a.id === "a1")?.primaryShipping).toBe(true);
    expect(switchedShip.find((a) => a.id === "a2")?.primaryShipping).toBe(false);
  });

  it("resolves primary addresses for combined vs separate vs sameAsBilling", () => {
    const list: CustomerAddressRecord[] = [
      {
        id: "a1",
        addressName: "Unit 10 Wellheads Cres",
        address1: "Aberdeen",
        address2: "",
        primaryBilling: true,
        primaryShipping: false,
      },
      {
        id: "a2",
        addressName: "5 George Buckman Drive Dundee",
        address1: "",
        address2: "",
        primaryBilling: false,
        primaryShipping: true,
      },
    ];

    expect(formatCustomerAddress(list[0])).toBe("Unit 10 Wellheads Cres, Aberdeen");

    const separate = resolvePrimaryAddresses(list, "", "", false);
    expect(separate.billingAddress).toBe("Unit 10 Wellheads Cres, Aberdeen");
    expect(separate.shippingAddress).toBe("5 George Buckman Drive Dundee");

    const synced = resolvePrimaryAddresses(list, "", "", true);
    expect(synced.billingAddress).toBe("Unit 10 Wellheads Cres, Aberdeen");
    expect(synced.shippingAddress).toBe("Unit 10 Wellheads Cres, Aberdeen");
  });

  it("hydrates and switches Primary / Secondary phone numbers", () => {
    const seeded = hydrateCustomerPhones(null, "+44 12345 67890");
    expect(seeded).toHaveLength(1);
    expect(seeded[0].isPrimary).toBe(true);
    expect(resolvePrimaryPhone(seeded)).toBe("+44 12345 67890");

    const multi = hydrateCustomerPhones(
      JSON.stringify([
        { id: "p1", label: "Primary", number: "+44 11111111", isPrimary: true },
        { id: "p2", label: "Secondary", number: "+44 22222222", isPrimary: false },
      ]),
      null
    );
    expect(resolvePrimaryPhone(multi)).toBe("+44 11111111");

    const swapped = setPrimaryPhone(multi, "p2");
    expect(resolvePrimaryPhone(swapped)).toBe("+44 22222222");
    expect(swapped.find((p) => p.id === "p2")?.label).toBe("Primary");
    expect(swapped.find((p) => p.id === "p1")?.label).toBe("Secondary");
  });
});
