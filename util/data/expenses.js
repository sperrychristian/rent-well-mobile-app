// expenses on rent-well-api (API.md, Expenses), owner only
// these hand back the server's camelCase Expense, features/expenses/utils/expenseApi.js maps it
import { api } from '../api';

// the path for one expense
const path_for = (expense_id) => '/expenses/' + encodeURIComponent(expense_id);

// one page, filters is { propertyId, category, from, to, limit, cursor } and empty ones are skipped
// gives back { expenses, totals, nextCursor } as the server sends it
export async function getExpenses(filters) {
  const data = await api.get('/expenses', { query: filters || {} });
  return {
    expenses: data.expenses || [],
    totals: data.totals || null,
    nextCursor: data.nextCursor || null,
  };
}

// creates an expense and hands back the server's copy
export async function createExpense(body) {
  const data = await api.post('/expenses', body);
  return data.expense;
}

// edits an expense and hands back the server's copy
export async function updateExpense(expense_id, body) {
  const data = await api.patch(path_for(expense_id), body);
  return data.expense;
}

// a soft delete on the server, it stays there for tax history but leaves every list
export async function deleteExpense(expense_id) {
  await api.delete(path_for(expense_id));
}

// up to 500 old phone expenses at once, each with its clientId so a retry never makes doubles
// gives back { results: [{ index, status, id, error }] } as the server sends it
export function importExpenses(items) {
  return api.post('/expenses/import', { expenses: items });
}
