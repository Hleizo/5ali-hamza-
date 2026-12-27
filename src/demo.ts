import {
  empty,
  newWarehouse,
  newCompany,
  blank,
  blankLine,
  today,
  end,
  shift,
} from "./model";
import { postEntry } from "./accounting";
export function demo() {
  const b = empty();
  Object.assign(b.profile, {
    owner: "سامر",
    name: "مؤسسة الوادي للتجارة",
    next: 103,
  });
  b.warehouses = [
    {
      ...newWarehouse(),
      id: "s",
      name: "مستودع سحاب",
      activity: "مواد التعبئة والتغليف",
      location: "سحاب",
      units: "صندوق، قطعة",
      fields: "المقاس",
    },
    {
      ...newWarehouse(),
      id: "a",
      name: "مستودع عمّان",
      location: "عمّان",
      activity: "كوابل كهربائية",
      units: "متر، لفّة",
      fields: "القطر",
    },
  ];
  b.accounts = b.warehouses.map((w) => ({
    id: w.id + "cash",
    w: w.id,
    bank: false,
    name: "صندوق " + w.name,
  }));
  b.contacts = [
    { ...newCompany(), id: "c", name: "شركة النور" },
    { ...newCompany(), id: "v", name: "شركة الأفق" },
  ];
  b.products = [
    {
      id: "p",
      w: "s",
      name: "عبوات كرتونية",
      sku: "001",
      unit: "صندوق",
      price: "66.666667",
      cost: "30",
      low: "3",
      attrs: "المقاس: وسط",
    },
    {
      id: "q",
      w: "a",
      name: "كابل نحاسي",
      sku: "001",
      unit: "متر",
      price: "2",
      cost: "1",
      low: "20",
      attrs: "",
    },
  ];
  const common = {
    ...blankLine(),
    name: b.products[0]!.name,
    unit: "صندوق",
    product: "p",
  };
  b.entries.push({
    ...blank("open", "s", "OP-1"),
    amount: 1000000,
    account: "scash",
  });
  const purchase = postEntry(b, {
    ...blank("buy", "s", "PUR-103"),
    contact: "v",
    amount: 300000,
    due: end(),
    lines: [{ ...common, price: "30", qty: "10" }],
  });
  const sale = postEntry(b, {
    ...blank("sale", "s", "INV-104"),
    contact: "c",
    amount: 200000,
    account: "scash",
    initial: 80000,
    due: end(),
    lines: [{ ...common, price: "66.666667", qty: "3" }],
  });
  postEntry(b, {
    ...blank("out", "s", "PV-106"),
    contact: "v",
    amount: 100000,
    account: "scash",
    alloc: [{ id: purchase.id, amount: 100000 }],
  });
  postEntry(b, {
    ...blank("expense", "s", "J-107"),
    notes: "أجرة نقل",
    category: "نقل",
    amount: 20000,
    initial: 20000,
    account: "scash",
  });
  b.tasks = [
    {
      id: "follow",
      w: "s",
      title: "متابعة دفعة شركة النور",
      type: "تحصيل",
      date: today(),
      time: "16:00",
      notes: "",
      priority: "عادية",
      repeat: "",
      lead: "",
      contact: "c",
      invoice: sale.id,
      done: false,
      estimate: 0,
    },
    {
      id: "delivery",
      w: "a",
      title: "تسليم الكوابل",
      type: "تسليم",
      date: shift(today(), 1),
      time: "10:00",
      notes: "",
      priority: "عادية",
      repeat: "",
      lead: "",
      contact: "",
      invoice: "",
      done: false,
      estimate: 0,
    },
  ];
  return b;
}
