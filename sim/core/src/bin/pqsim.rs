//! Command line front end: `pqsim simulate < input.json` or `pqsim table < input.json`.
//! The API uses it when the Python extension is not built.

use std::io::Read;

fn main() {
    let op = std::env::args().nth(1).unwrap_or_default();
    let mut buf = String::new();
    if let Err(e) = std::io::stdin().read_to_string(&mut buf) {
        eprintln!("could not read stdin: {e}");
        std::process::exit(2);
    }
    let out = match op.as_str() {
        "simulate" => pitchquake_core::simulate_json(&buf),
        "table" => pitchquake_core::table_json(&buf),
        _ => Err("usage: pqsim simulate|table < input.json".to_string()),
    };
    match out {
        Ok(s) => println!("{s}"),
        Err(e) => {
            eprintln!("{e}");
            std::process::exit(1);
        }
    }
}
