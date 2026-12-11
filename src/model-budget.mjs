const count = value => Number.isSafeInteger(value) && value >= 0;

export function reserveModelCall({ budgetTokens, maxInputTokens, maxOutputTokens, maxMicroUsd, inputMicroUsdPerMillion, outputMicroUsdPerMillion }) {
  const fields = [budgetTokens, maxInputTokens, maxOutputTokens, maxMicroUsd, inputMicroUsdPerMillion, outputMicroUsdPerMillion];
  if (!fields.every(count) || !maxOutputTokens || !maxInputTokens) return null;
  if (BigInt(maxInputTokens) + BigInt(maxOutputTokens) > BigInt(budgetTokens)) return null;
  const numerator = BigInt(maxInputTokens) * BigInt(inputMicroUsdPerMillion) + BigInt(maxOutputTokens) * BigInt(outputMicroUsdPerMillion);
  const reserved = (numerator + 999999n) / 1000000n;
  if (reserved > BigInt(maxMicroUsd)) return null;
  return { maxInputTokens, maxOutputTokens, reservedMicroUsd: Number(reserved) };
}

export function accountModelResponse(reservation, usage) {
  const inputTokens = usage?.inputTokens;
  const outputTokens = usage?.outputTokens;
  if (!count(inputTokens) || !count(outputTokens)) return { status: 'unknown-usage', inputTokens: count(inputTokens) ? inputTokens : null, outputTokens: count(outputTokens) ? outputTokens : null };
  const exceeded = inputTokens > reservation.maxInputTokens || outputTokens > reservation.maxOutputTokens;
  return { status: exceeded ? 'over-budget' : 'within-budget', inputTokens, outputTokens };
}
