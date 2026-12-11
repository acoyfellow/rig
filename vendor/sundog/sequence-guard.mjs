// Vendored from acoyfellow/sundog edge/sequence-guard.mjs (trimmed to the
// warden-core re-exports the hybrid guard needs; residual-adapter exports
// omitted). See vendor/sundog/README.md for provenance and license.
export {
  GUARD_LABELS as ACTION_LABELS,
  ROUTE_LABELS,
  featurizeMask,
  parseWardenPack as parseSequencePack,
  packFloatWeights,
  dequantizePack,
  stepFixedPoint,
  stepMaskFixedPoint,
  trainBaseGen1 as trainBaseSequenceGuard,
  trainInIsolate as trainSequenceGuardInIsolate,
  evaluateRegressionGate,
  WardenEngine as SequenceGuard,
  WardenStore as SequenceGuardStore,
} from "./warden-core.mjs";
