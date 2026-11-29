/**
 * PROPOSED module. None of these tables exist yet; the shapes here are a
 * starting point for your finance design (see Backend Map for the endpoints).
 *
 *   funding_sources (id, name, kind)                       -> Cash, Bank account 1, Bank account 2
 *   expenses        (id, figure_id, accessory_id?, kind, amount, source_id, date, note)
 *   savings         (id, figure_id, amount, source_id, date, note)
 *   settings        (monthly_budget)
 */

import type { Expense, ExpenseInput, ExpenseRow, FundingSource, ID, SavingsEntry, SavingsInput } from "../types/domain";
import { EXPENSE_KIND } from "../lib/enums";
import { cop } from "../lib/format";
import { http, query } from "./http";
import { cleanText, clone, commit, conflict, db, latency, nextId, notFound, type Settings, Validator } from "./mock/db";
import { empty, notBuilt } from "./pending";
import { bySource } from "./source";

export interface ExpenseFilters {
  year?: number;
  figure_id?: ID;
  source_id?: ID;
}

export interface FinancesApi {
  sources(): Promise<FundingSource[]>;
  renameSource(id: ID, name: string): Promise<FundingSource>;
  expenses(filters?: ExpenseFilters): Promise<ExpenseRow[]>;
  addExpense(input: ExpenseInput): Promise<Expense>;
  removeExpense(id: ID): Promise<Expense>;
  savings(figureId?: ID): Promise<SavingsEntry[]>;
  addSavings(input: SavingsInput): Promise<SavingsEntry>;
  removeSavings(id: ID): Promise<SavingsEntry>;
  settings(): Promise<Settings>;
  updateSettings(patch: Partial<Settings>): Promise<Settings>;
}

const live: FinancesApi = {
  sources: () => http("/api/funding-sources"),
  renameSource: (id, name) => http(`/api/funding-sources/${id}`, { method: "PATCH", body: { name } }),
  expenses: (filters = {}) => http(`/api/expenses${query({ ...filters })}`),
  addExpense: (input) => http("/api/expenses", { method: "POST", body: input }),
  removeExpense: (id) => http(`/api/expenses/${id}`, { method: "DELETE" }),
  savings: (figureId) => http(`/api/savings${query({ figure_id: figureId })}`),
  addSavings: (input) => http("/api/savings", { method: "POST", body: input }),
  removeSavings: (id) => http(`/api/savings/${id}`, { method: "DELETE" }),
  settings: () => http("/api/settings"),
  updateSettings: (patch) => http("/api/settings", { method: "PATCH", body: patch }),
};

function validateMoney(input: { figure_id: ID; amount: number; source_id: ID; date: string }, allowNegative: boolean) {
  new Validator()
    .require("figure_id", input.figure_id || null, "Pick a figure")
    .require("source_id", input.source_id || null, "Pick where the money came from")
    .require("date", cleanText(input.date), "Pick a date")
    .check("amount", Number.isInteger(input.amount) && input.amount !== 0, "Amount must be a whole number of pesos")
    .check("amount", allowNegative || input.amount > 0, "Amount must be greater than 0")
    .done();
  const t = db();
  if (!t.figures.some((f) => f.id === input.figure_id)) conflict("The figure does not exist.");
  if (!t.funding_sources.some((s) => s.id === input.source_id)) conflict("The money source does not exist.");
}

const mock: FinancesApi = {
  async sources() {
    await latency();
    return clone(db().funding_sources);
  },

  async renameSource(id, name) {
    await latency();
    const row = db().funding_sources.find((s) => s.id === id) ?? notFound("The money source does not exist");
    new Validator().require("name", cleanText(name), "Name cannot be empty").done();
    row.name = name.trim();
    commit();
    return clone(row);
  },

  async expenses(filters = {}) {
    await latency();
    const t = db();
    const rows: ExpenseRow[] = t.expenses
      .filter((e) => filters.year === undefined || e.date.startsWith(String(filters.year)))
      .filter((e) => filters.figure_id === undefined || e.figure_id === filters.figure_id)
      .filter((e) => filters.source_id === undefined || e.source_id === filters.source_id)
      .map((e) => ({
        ...e,
        figure_name: t.figures.find((f) => f.id === e.figure_id)?.name ?? `Figure #${e.figure_id}`,
        accessory_name: t.figure_accessories.find((a) => a.id === e.accessory_id)?.name ?? null,
        source_name: t.funding_sources.find((s) => s.id === e.source_id)?.name ?? "Unknown",
      }))
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    return clone(rows);
  },

  async addExpense(input) {
    await latency();
    validateMoney(input, false);
    if (!EXPENSE_KIND.some((k) => k.value === input.kind)) {
      new Validator().check("kind", false, "Pick what this payment was for").done();
    }
    const t = db();
    if (input.accessory_id !== null) {
      const acc = t.figure_accessories.find((a) => a.id === input.accessory_id) ?? conflict("The accessory does not exist.");
      if (acc.figure_id !== input.figure_id) conflict("That accessory belongs to another figure.");
    }
    const row: Expense = { ...input, note: cleanText(input.note), id: nextId(t.expenses) };
    t.expenses.push(row);
    commit();
    return clone(row);
  },

  async removeExpense(id) {
    await latency();
    const t = db();
    const row = t.expenses.find((e) => e.id === id) ?? notFound("The expense does not exist");
    t.expenses = t.expenses.filter((e) => e.id !== id);
    commit();
    return clone(row);
  },

  async savings(figureId) {
    await latency();
    return clone(
      db()
        .savings.filter((s) => figureId === undefined || s.figure_id === figureId)
        .sort((a, b) => b.date.localeCompare(a.date)),
    );
  },

  async addSavings(input) {
    await latency();
    validateMoney(input, true);
    const t = db();
    const balance = t.savings.filter((s) => s.figure_id === input.figure_id).reduce((sum, s) => sum + s.amount, 0);
    if (balance + input.amount < 0) {
      new Validator().check("amount", false, `You can withdraw at most ${cop(balance)}`).done();
    }
    const row: SavingsEntry = { ...input, note: cleanText(input.note), id: nextId(t.savings) };
    t.savings.push(row);
    commit();
    return clone(row);
  },

  async removeSavings(id) {
    await latency();
    const t = db();
    const row = t.savings.find((s) => s.id === id) ?? notFound("The savings entry does not exist");
    t.savings = t.savings.filter((s) => s.id !== id);
    commit();
    return clone(row);
  },

  async settings() {
    await latency();
    return clone(db().settings);
  },

  async updateSettings(patch) {
    await latency();
    if (patch.monthly_budget !== undefined) {
      new Validator()
        .check("monthly_budget", Number.isInteger(patch.monthly_budget) && patch.monthly_budget >= 0, "Budget must be a whole number, 0 or more")
        .done();
    }
    Object.assign(db().settings, patch);
    commit();
    return clone(db().settings);
  },
};

/** Live, but the finance tables and endpoints don't exist yet. */
const pending: FinancesApi = {
  sources: empty([]),
  renameSource: notBuilt("finances"),
  expenses: empty([]),
  addExpense: notBuilt("finances"),
  removeExpense: notBuilt("finances"),
  savings: empty([]),
  addSavings: notBuilt("finances"),
  removeSavings: notBuilt("finances"),
  settings: empty({ monthly_budget: 0 }),
  updateSettings: notBuilt("finances"),
};

export const financesApi = bySource("finances", live, mock, pending);
