// Translate only the complete known baseline, never guess from its version or headings.
const normalize = text => text.replace(/\r\n/g, '\n').trim()
export function localizedTerms(terms, i18n) {
  const baseline = i18n.getResource('vi', 'translation', 'customer.policyBaseline')
  if (terms.title === baseline.title && normalize(terms.content) === normalize(baseline.content)) {
    return { ...terms, title: i18n.t('customer.policyBaseline.title'), content: i18n.t('customer.policyBaseline.content') }
  }
  return terms
}
