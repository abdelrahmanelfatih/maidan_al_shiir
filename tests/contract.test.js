const test = require('node:test');
const assert = require('node:assert/strict');
const { createContract, validateContractIntegrity } = require('../server/lib/contract');

test('createContract creates valid immutable contract in casual mode', () => {
  const sourceVerse = {
    bahr: 'بحر الطويل',
    bahrStatus: 'verified'
  };
  const contract = createContract(sourceVerse, 'casual', 'beginner', true);

  assert.equal(contract.requiredBahr, 'بحر الطويل');
  assert.equal(contract.meterEnforced, false);
  assert.equal(contract.meterSourceStatus, 'verified');
  assert.equal(contract.rhymePolicy, 'player_establishes');
  assert.equal(contract.hintsEnabled, true);
  assert.equal(contract.rubricVersion, '1.0');
  assert.equal(contract.analyzerVersion, 'heuristic-0.1');
  assert.equal(contract.validationPolicyVersion, '1.0');
  assert.equal(Object.isFrozen(contract), true);
});

test('createContract enforces meter in ranked mode with verified bahr', () => {
  const sourceVerse = {
    bahr: 'بحر البسيط',
    bahrStatus: 'verified'
  };
  const contract = createContract(sourceVerse, 'ranked', 'intermediate', true);

  assert.equal(contract.meterEnforced, true);
  assert.equal(contract.hintsEnabled, false); // disabled in ranked
  assert.equal(contract.meterSourceStatus, 'verified');
});

test('createContract does not enforce meter in ranked mode if bahrStatus unknown', () => {
  const sourceVerse = {
    bahr: null,
    bahrStatus: 'unknown'
  };
  const contract = createContract(sourceVerse, 'ranked', 'advanced', false);

  assert.equal(contract.meterEnforced, false);
});

test('validateContractIntegrity validates matching contracts and detects discrepancies', () => {
  const sourceVerse = { bahr: 'بحر الكامل', bahrStatus: 'verified' };
  const contractA = createContract(sourceVerse, 'casual', 'beginner', true);
  const contractB = { ...contractA };

  assert.equal(validateContractIntegrity(contractA, contractB), true);

  const contractModified = { ...contractA, hintsEnabled: false };
  assert.equal(validateContractIntegrity(contractA, contractModified), false);

  assert.equal(validateContractIntegrity(contractA, null), false);
});
