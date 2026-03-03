/**
 * Unit tests for resume extractor (name, email, mobile, education).
 * Run: node --test tests/extractor.test.js
 */
const { describe, it } = require('node:test');
const assert = require('node:assert');
const {
  extractName,
  extractEmail,
  extractMobile,
  extractEducation,
} = require('../src/services/extractor');

describe('extractName', () => {
  it('extracts from "Name : John Doe"', () => {
    assert.strictEqual(extractName('Name : John Doe'), 'John Doe');
  });
  it('extracts from "Full Name: Jane Smith"', () => {
    assert.strictEqual(extractName('Full Name: Jane Smith'), 'Jane Smith');
  });
  it('extracts from "Candidate Name: Alice"', () => {
    assert.strictEqual(extractName('Candidate Name: Alice'), 'Alice');
  });
  it('returns empty for text with only email', () => {
    const text = 'john@example.com\nSome content';
    assert.ok(extractName(text) === '' || !extractName(text).includes('@'));
  });
  it('returns empty for empty or null input', () => {
    assert.strictEqual(extractName(''), '');
    assert.strictEqual(extractName(null), '');
  });
});

describe('extractEmail', () => {
  it('extracts first email', () => {
    assert.strictEqual(extractEmail('Contact: john.doe@example.com for more'), 'john.doe@example.com');
  });
  it('extracts email with plus and hyphen', () => {
    assert.strictEqual(extractEmail('Email: user+tag@company.co.in'), 'user+tag@company.co.in');
  });
  it('returns empty for no email', () => {
    assert.strictEqual(extractEmail('No email here'), '');
  });
  it('returns empty for null input', () => {
    assert.strictEqual(extractEmail(null), '');
  });
});

describe('extractMobile', () => {
  it('extracts Indian 10-digit number', () => {
    const n = extractMobile('Call me at 9876543210');
    assert.ok(n && n.replace(/\D/g, '').length >= 10);
  });
  it('returns empty for too few digits', () => {
    assert.strictEqual(extractMobile('12345'), '');
  });
  it('returns empty for null input', () => {
    assert.strictEqual(extractMobile(null), '');
  });
});

describe('extractEducation', () => {
  it('extracts degree and field', () => {
    const edu = extractEducation('B.Tech in Computer Science from ABC College');
    assert.ok(Array.isArray(edu));
    assert.ok(edu.length >= 1);
    assert.ok(edu[0].degree || edu[0].field);
  });
  it('returns empty array for no education', () => {
    const edu = extractEducation('No degree mentioned here');
    assert.strictEqual(edu.length, 0);
  });
  it('returns empty array for null input', () => {
    assert.deepStrictEqual(extractEducation(null), []);
  });
});
