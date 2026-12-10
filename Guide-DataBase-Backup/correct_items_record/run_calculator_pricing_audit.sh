#!/usr/bin/env bash
# Register SO lines only — BOM/routing vs stored price (see CALCULATOR_PRICING_REPORT.md)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT/backend"
export INVOICE_REGISTER_CSV="${INVOICE_REGISTER_CSV:-/Users/prom2/Downloads/SI_Invoice_Register_clean.csv}"
ARGS=()
[[ "${1:-}" == "--apply" ]] && ARGS+=(--apply)
npx ts-node --transpile-only src/scripts/auditRegisterSoCalculatorPricing.ts "${ARGS[@]}"
