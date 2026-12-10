//! Python bindings: `pitchquake_sim.simulate(json) -> json` and
//! `pitchquake_sim.table(json) -> json`. The GIL is released while the
//! simulator runs, so the API stays responsive.

use pyo3::exceptions::PyValueError;
use pyo3::prelude::*;

#[pyfunction]
fn simulate(py: Python<'_>, input: String) -> PyResult<String> {
    py.detach(|| pitchquake_core::simulate_json(&input))
        .map_err(PyValueError::new_err)
}

#[pyfunction]
fn table(py: Python<'_>, input: String) -> PyResult<String> {
    py.detach(|| pitchquake_core::table_json(&input))
        .map_err(PyValueError::new_err)
}

#[pyfunction]
fn thread_count() -> usize {
    pitchquake_core::sim::thread_count()
}

#[pymodule]
fn pitchquake_sim(m: &Bound<'_, PyModule>) -> PyResult<()> {
    m.add_function(wrap_pyfunction!(simulate, m)?)?;
    m.add_function(wrap_pyfunction!(table, m)?)?;
    m.add_function(wrap_pyfunction!(thread_count, m)?)?;
    Ok(())
}
