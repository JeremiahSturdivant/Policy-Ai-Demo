// Recompute annual means and totals from the frozen, public monthly cells at build
// time. Invalid or incomplete inputs should break a build, not silently become 0.
use std::{collections::BTreeMap, env, fmt::Write, fs, path::PathBuf};

fn main() {
    println!("cargo:rerun-if-changed=data/population.csv");
    println!("cargo:rerun-if-changed=data/snap.csv");
    let mut data = BTreeMap::new();
    let mut regions = vec![];
    for line in include_str!("data/population.csv").lines().skip(1) {
        let mut row = line.split(',');
        let name = row.next().unwrap();
        regions.push(name);
        for (i, pop) in row.enumerate() {
            assert!(i < 6);
            let key = (name, i + 2020);
            assert!(data
                .insert(key, (pop.parse::<u64>().unwrap(), 0u64, 0u64, 0i64, 0u16))
                .is_none());
        }
    }
    assert_eq!(regions.len(), 52);
    assert_eq!(regions[0], "United States");
    let months = [
        "Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep",
    ];
    for line in include_str!("data/snap.csv").lines().skip(1) {
        let cols: Vec<_> = line.split(',').collect();
        assert_eq!(cols.len(), 6);
        let fy = cols[1].parse::<usize>().unwrap();
        let (month, year) = cols[2].split_once(' ').unwrap();
        let pos = months.iter().position(|m| month == *m).unwrap();
        assert_eq!(year.parse::<usize>().unwrap() + usize::from(pos < 3), fy);
        let (_, households, persons, benefits, seen) = data.get_mut(&(cols[0], fy)).unwrap();
        assert_eq!(*seen & (1 << pos), 0, "duplicate: {line}");
        *seen |= 1 << pos;
        *households += cols[3].parse::<u64>().unwrap();
        *persons += cols[4].parse::<u64>().unwrap();
        *benefits += cols[5].parse::<i64>().unwrap();
    }
    let mut code = String::from("pub static REGIONS: [[[f64; 4]; 6]; 52] = [\n");
    for &region in &regions {
        code.push_str("[\n");
        for year in 2020..=2025 {
            let (pop, hh, people, dollars, seen) = data[&(region, year)];
            assert_eq!(seen, 0xfff);
            assert!(people >= hh && dollars > people as i64 && hh > 0 && pop > 0);
            writeln!(
                code,
                "[{pop}.0, {}f64, {}f64, {dollars}.0],",
                hh as f64 / 12.,
                people as f64 / 12.
            )
            .unwrap();
        }
        code.push_str("],\n");
    }
    code.push_str("];\n");
    println!("cargo:rerun-if-changed=data/participation.csv");
    code.push_str("pub static RATES: [[f64; 3]; 52] = [\n");
    for (i, line) in include_str!("data/participation.csv")
        .lines()
        .skip(1)
        .enumerate()
    {
        let row: Vec<_> = line.split(',').collect();
        assert_eq!(row[0], regions[i]);
        let v: Vec<_> = row[1..]
            .iter()
            .map(|s| s.parse::<f64>().unwrap() / 100.)
            .collect();
        assert!(0. < v[0] && v[0] <= v[1] && v[1] <= v[2] && v[2] <= 1.);
        writeln!(code, "{v:?},").unwrap();
    }
    code.push_str("];\n");
    println!("cargo:rerun-if-changed=data/response.csv");
    let mut response = [[0_f64; 2]; 52];
    for (i, line) in include_str!("data/response.csv")
        .lines()
        .skip(1)
        .enumerate()
    {
        let row: Vec<_> = line.split(',').collect();
        assert_eq!(row[0], regions[i]);
        assert_eq!(row.len(), 15);
        if i > 0 {
            let calls = if row[2].is_empty() {
                0.
            } else {
                row[2].parse().unwrap()
            };
            let answered = row[3..]
                .iter()
                .map(|v| v.parse::<u64>().unwrap())
                .sum::<u64>() as f64;
            assert!(answered > 0.);
            response[i] = [calls, answered];
            response[0][1] += answered;
        }
    }
    assert!(response[51][1] > 0.);
    writeln!(code, "pub static RESPONSE: [[f64; 2]; 52] = {response:?};").unwrap();
    fs::write(
        PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("regions.rs"),
        code,
    )
    .unwrap();
}
