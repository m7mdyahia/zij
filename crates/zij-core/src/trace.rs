use serde::{Deserialize, Serialize};

/// Identifies the physical models and data artifacts used in a calculation.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct ModelProvenance {
    pub ephemeris: String,
    pub delta_t: String,
    pub frame: String,
    pub refraction: String,
}

/// A single auditable intermediate physical quantity in an explainable calculation trace.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TraceStep {
    /// Machine-readable identifier (e.g. `delta_t_sec`, `solar_ecliptic_lon_deg`).
    pub key: String,
    /// Human-readable description of the quantity.
    pub label: String,
    /// Numeric value in `unit`.
    pub value: f64,
    /// Physical unit (e.g. `deg`, `s`, `km`, `au`, `arcmin`, `mbar`).
    pub unit: String,
    /// Optional scholarly / standard reference tag (e.g. `IERS-Bulletin-A`, `IAU-2006`, `Odeh-2004`).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub citation: Option<String>,
}

impl TraceStep {
    pub fn new(
        key: impl Into<String>,
        label: impl Into<String>,
        value: f64,
        unit: impl Into<String>,
    ) -> Self {
        Self {
            key: key.into(),
            label: label.into(),
            value,
            unit: unit.into(),
            citation: None,
        }
    }

    pub fn with_citation(mut self, citation: impl Into<String>) -> Self {
        self.citation = Some(citation.into());
        self
    }
}

/// Wraps any solver output with its model provenance and intermediate physical trace.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ExplainableResult<T> {
    pub value: T,
    pub provenance: ModelProvenance,
    pub trace: Vec<TraceStep>,
}

impl<T> ExplainableResult<T> {
    pub fn new(value: T, provenance: ModelProvenance) -> Self {
        Self {
            value,
            provenance,
            trace: Vec::new(),
        }
    }

    pub fn with_trace(mut self, trace: Vec<TraceStep>) -> Self {
        self.trace = trace;
        self
    }

    pub fn push_step(&mut self, step: TraceStep) {
        self.trace.push(step);
    }
}
