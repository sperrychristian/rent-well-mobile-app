// profit and the Schedule E tax summary on rent-well-api (API.md, Reports), owner only
import { api } from '../api';

// the server's profit report for a year, for every property or just one
export async function getProfitReport(year, property_id) {
  const data = await api.get('/reports/profit', {
    query: { year: year, propertyId: property_id },
  });
  return data.report;
}

// the Schedule E summary as JSON, for the text share
export async function getTaxSummary(year) {
  const data = await api.get('/reports/tax-summary', { query: { year: year, format: 'json' } });
  return data.summary;
}

// the Schedule E summary as CSV text, ready to save and share
export function getTaxSummaryCsv(year) {
  return api.get('/reports/tax-summary', {
    query: { year: year, format: 'csv' },
    as_text: true,
  });
}
