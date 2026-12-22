import test from 'node:test';
import assert from 'node:assert/strict';
import { extractFields, validAadhaar } from './ocr-extract.mjs';

const today = new Date(Date.UTC(2026, 0, 1));
const byId = fields => Object.fromEntries(fields.map(field => [field.id, field.value]));

test('validates Aadhaar numbers with the Verhoeff checksum', () => {
  assert.equal(validAadhaar('234123412346'), true);
  assert.equal(validAadhaar('234123412345'), false);
  assert.equal(validAadhaar('123412341234'), false);
});

test('extracts reviewable fields from Aadhaar-like text', () => {
  const text = 'Government of India\nPriya Sharma\nDOB: 31/02/1990 01/02/1990\nFEMALE\n2341 2341 2345\n2341 2341 2346\nVID: 9134 5678 1234 5678';
  assert.deepEqual(byId(extractFields(text, 'aadhaar', today)), { aadhaar: '234123412346', dob: '01/02/1990', gender: 'Female', 'full-name': 'Priya Sharma' });
});

test('extracts IFSC, bank and account number from cheque-like text', () => {
  const text = 'IFSC: HDFCO001234\nA/C No. 5010 0123 4567 89\n"123456789" 000123';
  assert.deepEqual(byId(extractFields(text, 'bank', today)), { ifsc: 'HDFC0001234', 'bank-name': 'HDFC Bank', account: '50100123456789' });
  assert.equal(byId(extractFields('AJC No. 123456789012', 'bank', today)).account, '123456789012');
  assert.deepEqual(extractFields('nothing useful 123456789', 'bank', today), []);
});
