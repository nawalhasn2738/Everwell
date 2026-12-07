import { hash } from '../analysis/util.js';
export const sourceHash = analysis => hash({ id: analysis.id, result: analysis.result, questionnaire: analysis.questionnaire, questionnaireVersion: analysis.questionnaire_version, model: analysis.model, promptVersion: analysis.prompt_version, params: analysis.params });
