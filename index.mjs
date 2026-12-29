#!/usr/bin/env node
/**
 * EU E-Invoice Validator — GitHub Action & Zero-Dependency CLI
 * Validates UBL 2.1 XML, UN/CEFACT CII XML, and hybrid Factur-X / ZUGFeRD PDF/A-3
 * invoices against 124 EN 16931, XRechnung 3.0, Peppol BIS 3.0, and Factur-X rules.
 *
 * Docs & Web Validator: https://einvoice.secretpiiguard.com
 * API Pricing & Keys:   https://einvoice.secretpiiguard.com/pricing
 */

import fs from 'node:fs';
import path from 'node:path';

function getInput(name, fallback = '') {
  const envKey = `INPUT_${name.toUpperCase()}`;
  return (process.env[envKey] ?? fallback).trim();
}

function collectFiles(specs) {
  const results = [];
  for (const raw of specs) {
    const target = raw.trim();
    if (!target) continue;
    const abs = path.resolve(process.cwd(), target);
    if (!fs.existsSync(abs)) {
      throw new Error(`Path not found: ${target}`);
    }
    const stat = fs.statSync(abs);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(abs)) {
        const full = path.join(abs, entry);
        if (fs.statSync(full).isFile() && /\.(xml|pdf)$/i.test(entry)) {
          results.push(full);
        }
      }
    } else if (stat.isFile()) {
      results.push(abs);
    }
  }
  return Array.from(new Set(results));
}

function standardSlug(standard) {
  const s = String(standard || '').toLowerCase();
  if (s.includes('xrechnung')) return 'xrechnung';
  if (s.includes('peppol')) return 'peppol';
  if (s.includes('factur') || s.includes('zugferd')) return 'factur-x';
  return 'en16931';
}

function ruleDocUrl(apiUrl, issue) {
  const std = standardSlug(issue.standard);
  const slug = String(issue.ruleId || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${apiUrl}/en/errors/${std}/${slug}`;
}

async function validateFile(filePath, { apiUrl, profile, apiKey }) {
  const bytes = fs.readFileSync(filePath);
  const isPdf = filePath.toLowerCase().endsWith('.pdf');
  const endpoint = `${apiUrl.replace(/\/+$/, '')}/api/v1/validate${
    profile && profile !== 'auto' ? `?profile=${encodeURIComponent(profile)}` : ''
  }`;

  const headers = {
    'Content-Type': isPdf ? 'application/pdf' : 'application/xml',
    'X-Filename': path.basename(filePath),
  };
  if (apiKey) {
    headers['X-API-Key'] = apiKey;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: bytes,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = data.error || `API returned HTTP ${res.status}`;
    if (res.status === 429) {
      throw new Error(
        `${errMsg}\nUpgrade for unlimited CI runs: ${apiUrl}/pricing`,
      );
    }
    throw new Error(errMsg);
  }

  return {
    report: data,
    plan: res.headers.get('x-plan') || 'free',
    remaining: res.headers.get('x-ratelimit-remaining'),
  };
}

function appendOutput(key, value) {
  const outFile = process.env.GITHUB_OUTPUT;
  if (outFile) {
    fs.appendFileSync(outFile, `${key}=${value}\n`, 'utf8');
  }
}

function writeSummary(markdown) {
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (summaryFile) {
    fs.appendFileSync(summaryFile, `${markdown}\n`, 'utf8');
  }
}

async function main() {
  const cliArgs = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const filesInput = getInput('files') || cliArgs.join(',');
  const profile = getInput('profile', 'auto');
  const apiKey = getInput('api-key') || (process.env.EU_EINVOICE_API_KEY || '').trim();
  const apiUrl = getInput('api-url', 'https://einvoice.secretpiiguard.com').replace(/\/+$/, '');
  const failOnError = getInput('fail-on-error', 'true').toLowerCase() !== 'false';

  if (!filesInput) {
    console.error('Usage: npx eu-einvoice-validator-action <file-or-dir> [...]');
    console.error('   or set GitHub Action input `files: fixtures/invoices`');
    process.exit(1);
  }

  const files = collectFiles(filesInput.split(','));
  if (files.length === 0) {
    console.error('No .xml or .pdf invoice files found matching input.');
    process.exit(1);
  }

  let totalErrors = 0;
  let allValid = true;
  const rows = [];

  for (const file of files) {
    const rel = path.relative(process.cwd(), file);
    const { report, plan, remaining } = await validateFile(file, { apiUrl, profile, apiKey });
    const statusIcon = report.valid ? 'PASS' : 'FAIL';
    totalErrors += report.errorCount || 0;
    if (!report.valid) allValid = false;

    console.log(
      `[${statusIcon}] ${rel} | syntax=${report.syntax} profile=${report.evaluatedProfile} errors=${report.errorCount} warnings=${report.warningCount} (plan=${plan}${remaining !== null ? `, remaining=${remaining}` : ''})`,
    );

    if (Array.isArray(report.issues) && report.issues.length > 0) {
      for (const issue of report.issues) {
        const docLink = ruleDocUrl(apiUrl, issue);
        console.log(`  - [${issue.severity}] ${issue.ruleId} (${issue.btRef}): ${issue.message}`);
        console.log(`    XPath: ${issue.xpath}`);
        console.log(`    Fix:   ${issue.fixHint}`);
        console.log(`    Docs:  ${docLink}`);
      }
    }

    rows.push(
      `| \`${rel}\` | ${report.evaluatedProfile} | ${report.valid ? '✅ PASS' : '❌ FAIL'} | ${report.errorCount} | ${report.warningCount} |`,
    );
  }

  appendOutput('valid', String(allValid));
  appendOutput('files-checked', String(files.length));
  appendOutput('total-errors', String(totalErrors));

  writeSummary(
    [
      '### EU E-Invoice Validation Summary',
      '',
      '| File | Profile | Status | Errors | Warnings |',
      '| :--- | :--- | :---: | :---: | :---: |',
      ...rows,
      '',
      `Powered by [EU E-Invoice Validator & API](${apiUrl}) (124 EN 16931, XRechnung 3.0, Peppol BIS 3.0 & Factur-X rules).`,
    ].join('\n'),
  );

  if (!allValid && failOnError) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`[eu-einvoice-validator] Error: ${err.message}`);
  process.exit(1);
});
