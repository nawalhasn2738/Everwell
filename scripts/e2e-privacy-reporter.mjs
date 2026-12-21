import { sanitizeRun } from './lib/e2e-report-privacy.mjs';

export default class PrivacyReporter {
  constructor(options) { this.directory = options.artifactRoot; }
  async onExit() { await sanitizeRun(this.directory); }
}
