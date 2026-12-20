"use strict";

const fs = require('fs');
const path = require('path');

/**
 * checkout-retry.test.js
 * 
 * Validates the GitHub Action ./.github/actions/checkout-with-retry
 * and its application across the repository workflows as per requirements in #13905.
 */

const ROOT = path.resolve(__dirname, '../../');
const ACTION_FILE = path.join(ROOT, '.github/actions/checkout-with-retry/action.yml');
const WORKFLOWS_DIR = path.join(ROOT, '.github/workflows');

function validate() {
  console.log("Validating checkout-with-retry policy...");

  if (!fs.existsSync(ACTION_FILE)) {
    throw new Error(`Action definition not found at ${ACTION_FILE}`);
  }

  const actionYaml = fs.readFileSync(ACTION_FILE, 'utf8');

  // 1. Verify SHA pinning (all checkouts must pin the same full SHA)
  const shaRegex = /uses:\s*actions\/checkout@([a-f0-9]{40})/g;
  const shaMatches = [];
  let match;
  while ((match = shaRegex.exec(actionYaml)) !== null) {
    shaMatches.push(match);
  }

  if (shaMatches.length < 3) {
    throw new Error(`Expected at least 3 checkout attempts in action.yml, found ${shaMatches.length}`);
  }
  const sha = shaMatches[0][1];
  if (!shaMatches.every(m => m[1] === sha)) {
    throw new Error("Inconsistent SHA pinning across checkout attempts in action.yml");
  }
  console.log(`- All attempts pin consistent SHA: ${sha}`);

  // 2. Verify retry delays (exactly 20 and 40 seconds)
  // Using \b word boundary to avoid false positives (e.g. sleep 200)
  if (!/run:\s*sleep 20\b/.test(actionYaml)) {
    throw new Error("Missing exact 'sleep 20' retry delay in action.yml");
  }
  if (!/run:\s*sleep 40\b/.test(actionYaml)) {
    throw new Error("Missing exact 'sleep 40' retry delay in action.yml");
  }
  console.log("- Retry delays are correctly set (20s, 40s).");

  // 3. Verify failure handling (first two allow failure, final attempt propagates)
  const continueOnErrorCount = (actionYaml.match(/continue-on-error:\s*true/g) || []).length;
  if (continueOnErrorCount !== 2) {
    throw new Error(`Expected exactly 2 'continue-on-error: true' markers, found ${continueOnErrorCount}`);
  }

  // Verify that retry attempts/delays are conditional on previous failure
  if (!/if:.*(steps\..*\.outcome|failure\(\))/.test(actionYaml)) {
    throw new Error("Retry attempts and delays must be conditional on previous step failure.");
  }
  console.log("- Failure propagation logic verified (first 2 attempts allow failure).");

  // 4. Verify workflow call sites (all seven call sites must use the local action)
  const EXPECTED_COUNT = 7;
  let totalUsage = 0;
  if (fs.existsSync(WORKFLOWS_DIR)) {
    const files = fs.readdirSync(WORKFLOWS_DIR);
    for (const file of files) {
      if (file.endsWith('.yml') || file.endsWith('.yaml')) {
        const content = fs.readFileSync(path.join(WORKFLOWS_DIR, file), 'utf8');
        // Assert usage of same-repository action reference
        const matches = content.match(/uses:\s*\.\/\.github\/actions\/checkout-with-retry\b/g);
        if (matches) totalUsage += matches.length;
      }
    }
  }

  if (totalUsage !== EXPECTED_COUNT) {
    // Assert instead of warn as per requirements
    throw new Error(`Workflow call site assertion failed. Expected ${EXPECTED_COUNT} call sites using './.github/actions/checkout-with-retry', found ${totalUsage}.`);
  }
  console.log(`- Verified ${totalUsage} call sites across workflows.`);

  console.log("Checkout retry policy validation passed successfully.");
}

try {
  validate();
} catch (e) {
  console.error(`ERROR: ${e.message}`);
  process.exit(1);
}
