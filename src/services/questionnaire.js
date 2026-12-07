import { analysisError } from '../analysis/util.js';
export const QUESTION_FIELDS = ['company_profile', 'goals', 'competitors', 'pain_points'];
export function contextDraft(context = {}) {
  if (!context || typeof context !== 'object' || Array.isArray(context)) context = {};
  return { ...Object.fromEntries(QUESTION_FIELDS.map(key => [key, typeof context[key] === 'string' ? context[key] : key === 'goals' && typeof context.goal === 'string' ? context.goal : ''])), areas: context.areas && typeof context.areas === 'object' && !Array.isArray(context.areas) ? structuredClone(context.areas) : {} };
}
export function createQuestionnaireService(repository, playbook) {
  return {
    async save(user, body) {
      if (user.role !== 'admin') throw analysisError('Only Admin can edit company context', { status: 403 });
      if (typeof body.base_version !== 'string' || !/^\d{1,9}$/.test(body.base_version)) throw analysisError('Reload the questionnaire before saving.');
      const fields = {};
      for (const key of QUESTION_FIELDS) {
        if (typeof body[key] !== 'string' || body[key].length > 4000) throw analysisError('Each questionnaire field must be text of at most 4,000 characters.');
        fields[key] = body[key].trim();
      }
      if (!fields.company_profile || !fields.goals) throw analysisError('Company profile and goals are required.');
      const areas = {};
      for (const rule of playbook.rules) {
        const expectation = body[`area_${rule.id}_expectation`] ?? '';
        const statement = body[`area_${rule.id}_statement`] ?? '';
        const target = body[`area_${rule.id}_target`] ?? '';
        if (!['', 'strong', 'improve', 'not_offered'].includes(expectation) || typeof statement !== 'string' || statement.length > 500 || typeof target !== 'string') throw analysisError('Choose a valid area expectation and keep each statement within 500 characters.');
        const area = {};
        if (expectation) area.expectation = expectation;
        if (statement.trim()) area.statement = statement.trim();
        if (target !== '') {
          if (rule.kind !== 'complaint' || !/^\d+(?:\.\d{1,4})?$/.test(target) || Number(target) > 100) throw analysisError('Complaint targets must be percentages between 0 and 100.');
          area.targetComplaintShare = Number(target) / 100;
        }
        if (Object.keys(area).length) areas[rule.id] = area;
      }
      return repository.save(user, Number(body.base_version), current => {
        if (!current || typeof current !== 'object' || Array.isArray(current)) current = {};
        const context = { ...current, ...fields, areas: { ...contextDraft(current).areas, ...areas } };
        delete context.goal; // Legacy singular field becomes editable goals in the new version only.
        for (const rule of playbook.rules) if (!areas[rule.id]) delete context.areas[rule.id];
        if (JSON.stringify(context).length > 20000) throw analysisError('Company context exceeds the 20,000-character analysis limit. Shorten the fields before saving.');
        return context;
      });
    },
  };
}
