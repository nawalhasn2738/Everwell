// Wording is deliberately separate from eligibility, statistics and priority.
// No free-form model output or company assertions are introduced in this phase.
export function templateWording(rule) {
  return { title: rule.title, text: rule.suggestion, status: 'hypothesis', label: 'Hypothesis for leadership to validate' };
}
