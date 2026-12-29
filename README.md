# EU E-Invoice Validator — GitHub Action & CLI

Pre-flight validate **XRechnung 3.0**, **Peppol BIS Billing 3.0**, **Factur-X / ZUGFeRD 2.3** (CII XML & hybrid PDF/A-3), and **EN 16931** electronic invoices directly in GitHub Actions or your terminal.

- **124 Executable Rules**: EN 16931 (`BR-01`..`BR-61`, `BR-CO-10`..`BR-CO-26`, VAT categories `S/Z/E/AE/K/G/O`), Germany XRechnung 3.0.2 (`BR-DE-1`..`BR-DE-28`), Peppol BIS 3.0 (`PEPPOL-EN16931-R001`..`R130`), and France Factur-X (`BR-FR-01`..`BR-FR-10`, `FX-01`..`FX-06`).
- **Zero Data Retention**: Stateless edge validation — invoice payloads are never stored on disk or logged.
- **Actionable CI Output**: Every error prints the exact XPath, Business Term (`BT-*`), fix hint, and a direct link to the bilingual (EN/DE) Broken vs. Fixed XML guide.

Try the free online validator & browse all 124 error code fix guides at **[einvoice.secretpiiguard.com](https://einvoice.secretpiiguard.com)**.

---

## Quick Start (GitHub Actions)

```yaml
name: Validate E-Invoice Fixtures
on: [push, pull_request]

jobs:
  einvoice-check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Validate XRechnung / Peppol / Factur-X Invoices
        uses: saxon17/eu-einvoice-validator-action@v1
        with:
          files: 'examples/sample-xrechnung.xml'
          profile: 'auto' # auto | en16931 | xrechnung | peppol | factur-x
          # Optional for unlimited CI runs (free tier: 15 validations/day/IP):
          api-key: ${{ secrets.EU_EINVOICE_API_KEY }}
```

## Quick Start (Local CLI)

```bash
node index.mjs examples/sample-xrechnung.xml
```

## Inputs

| Input | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `files` | Yes | — | Comma-separated file paths or directories containing `.xml` or Factur-X `.pdf` invoices |
| `profile` | No | `auto` | `auto`, `en16931`, `xrechnung`, `peppol`, or `factur-x` |
| `api-key` | No | `""` | Optional paid API key ([Pricing & Prepaid Packs](https://einvoice.secretpiiguard.com/pricing)) |
| `fail-on-error` | No | `true` | Fail the workflow when any `FATAL` error is found |

## Resources

- **Live Online Validator**: https://einvoice.secretpiiguard.com
- **API Documentation**: https://einvoice.secretpiiguard.com/docs
- **124 Bilingual Error Guides (EN / DE)**: https://einvoice.secretpiiguard.com/en/errors
- **Plans & Prepaid CI Packs**: https://einvoice.secretpiiguard.com/pricing
