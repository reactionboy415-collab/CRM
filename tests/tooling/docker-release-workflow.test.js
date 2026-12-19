const fs = require('fs');
const yaml = require('js-yaml');

const dockerWorkflow = yaml.load(fs.readFileSync('.github/workflows/docker-release.yml', 'utf8'));

describe('Docker Release Workflow', () => {
  it('uses a directory path for sparse-checkout in the publish-readme job', () => {
    const publishReadmeJob = dockerWorkflow.jobs['publish-readme'];
    const checkoutStep = publishReadmeJob.steps.find(step => step.uses && step.uses.includes('actions/checkout'));
    // sparse-checkout in cone mode (default) must be a directory path, not a file path.
    expect(checkoutStep.with['sparse-checkout']).toBe('docker');
  });

  it('does not use file paths for sparse-checkout in cone mode across any job', () => {
    Object.values(dockerWorkflow.jobs).forEach(job => {
      job.steps.forEach(step => {
        if (step.uses && step.uses.includes('actions/checkout') && step.with && step.with['sparse-checkout']) {
          const isConeMode = step.with['sparse-checkout-cone-mode'] !== 'false';
          if (isConeMode) {
            const patterns = step.with['sparse-checkout'].split('\n').map(p => p.trim()).filter(Boolean);
            patterns.forEach(pattern => {
              // Git cone mode sparse-checkout rejects individual file paths.
              // As a heuristic, we ensure the pattern does not look like a file (no extension).
              expect(pattern).not.toMatch(/\.[a-z0-9]+$/);
            });
          }
        }
      });
    });
  });
});
