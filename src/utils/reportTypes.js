// The three reports CRS can send. Used by the customer's request form, the admin
// panel and the PDF template, so all three always offer the same choices.
export const REPORT_TYPES = [
    { id: 'full', label: 'Technical + financial report', title: 'Technical and financial', hint: 'System design plus price, savings and payback', file: 'Report', pages: 2 },
    { id: 'technical', label: 'Technical report only', title: 'Technical only', hint: 'System design and sizing, without prices', file: 'Technical_Report', pages: 2 },
    { id: 'financial', label: 'Financial report only', title: 'Financial only', hint: 'Price, savings and payback, without the design details', file: 'Financial_Report', pages: 1 }
];

export const getReportType = (id) => REPORT_TYPES.find((t) => t.id === id) || REPORT_TYPES[0];
